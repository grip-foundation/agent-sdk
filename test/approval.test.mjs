import test from "node:test"
import assert from "node:assert/strict"

import {
  createApprovalCard,
  handleApprovalCallback,
  SupabaseApprovalStore,
} from "../lib/approval.mjs"

const TEST_NOW = "2026-04-25T20:15:00.000Z"
const TEST_APPROVER_ID = 12345

function fixedNow() {
  return new Date(TEST_NOW)
}

function buildApprovalInput(overrides = {}) {
  return {
    userId: "bia",
    approverId: TEST_APPROVER_ID,
    to: "0x000000000000000000000000000000000000dEaD",
    amountUsd: 25.75,
    memo: "demo dinner",
    reasons: ["exceeds per-tx cap ($20)"],
    policy: { perTxUsd: 20, dailyUsd: 100 },
    spentTodayUsd: 90,
    afterDailyUsd: 115.75,
    principalAddress: "0x1111111111111111111111111111111111111111",
    ...overrides,
  }
}

class MemoryApprovalStore {
  constructor() {
    this.records = new Map()
  }

  async createRequest(record) {
    this.records.set(record.id, structuredClone(record))
    return structuredClone(record)
  }

  async getRequest(id) {
    const row = this.records.get(id)
    return row ? structuredClone(row) : null
  }

  async resolveRequest({ id, decision, decidedAt, decidedBy, decidedByUsername }) {
    const current = this.records.get(id)
    if (!current || current.status !== "pending") return null

    const updated = {
      ...current,
      status: decision,
      decidedAt,
      decidedBy,
      decidedByUsername: decidedByUsername ?? null,
      updatedAt: decidedAt,
    }
    this.records.set(id, updated)
    return structuredClone(updated)
  }
}

class FakeSupabaseClient {
  constructor(rows = [], table = "grip_approval_requests") {
    this.table = table
    this.rows = new Map(rows.map((row) => [row.id, structuredClone(row)]))
    this.calls = []
  }

  from(table) {
    const client = this
    if (table !== this.table) {
      throw new Error(`unexpected table: ${table}`)
    }

    return {
      insert(value) {
        client.calls.push({ op: "insert", table, value })
        client.rows.set(value.id, structuredClone(value))
        return {
          select() {
            return {
              async single() {
                return { data: structuredClone(value), error: null }
              },
            }
          },
        }
      },

      select() {
        const filters = []
        return {
          eq(column, value) {
            filters.push([column, value])
            return this
          },
          async maybeSingle() {
            let row = null
            for (const candidate of client.rows.values()) {
              const matches = filters.every(([column, value]) => candidate[column] === value)
              if (matches) {
                row = candidate
                break
              }
            }
            return { data: row ? structuredClone(row) : null, error: null }
          },
        }
      },

      update(patch) {
        const filters = []
        client.calls.push({ op: "update", table, patch })
        return {
          eq(column, value) {
            filters.push([column, value])
            return this
          },
          select() {
            return {
              async single() {
                let match = null
                for (const candidate of client.rows.values()) {
                  const isMatch = filters.every(([column, value]) => candidate[column] === value)
                  if (isMatch) {
                    match = candidate
                    break
                  }
                }
                if (!match) {
                  return { data: null, error: { code: "PGRST116", message: "No rows" } }
                }

                const updated = { ...match, ...patch }
                client.rows.set(updated.id, updated)
                return { data: structuredClone(updated), error: null }
              },
            }
          },
        }
      },
    }
  }
}

test("createApprovalCard persists a pending approval and returns Telegram inline keyboard markup", async () => {
  const store = new MemoryApprovalStore()

  const result = await createApprovalCard(buildApprovalInput(), {
    store,
    now: fixedNow,
    idGenerator: () => "req_test_001",
  })

  assert.equal(result.request.id, "req_test_001")
  assert.equal(result.request.status, "pending")
  assert.equal(result.request.createdAt, TEST_NOW)
  assert.match(result.message.text, /Grip approval required/)
  assert.match(result.message.text, /25\.75 USDC/)
  assert.match(result.message.text, /demo dinner/)
  assert.deepEqual(result.message.reply_markup.inline_keyboard, [
    [
      { text: "Approve", callback_data: "grip:v1:a:req_test_001" },
      { text: "Deny", callback_data: "grip:v1:r:req_test_001" },
    ],
  ])
  assert.ok(result.message.reply_markup.inline_keyboard[0][0].callback_data.length <= 64)

  const stored = await store.getRequest("req_test_001")
  assert.equal(stored.status, "pending")
  assert.equal(stored.amountUsd, 25.75)
})

test("handleApprovalCallback ignores unrelated callback data", async () => {
  const store = new MemoryApprovalStore()

  const result = await handleApprovalCallback(
    {
      id: "cbq_1",
      data: "some:other:callback",
      from: { id: TEST_APPROVER_ID, username: "le" },
    },
    { store, now: fixedNow },
  )

  assert.deepEqual(result, { handled: false, code: "ignored" })
})

test("handleApprovalCallback rejects malformed Grip callback data", async () => {
  const store = new MemoryApprovalStore()

  const result = await handleApprovalCallback(
    {
      id: "cbq_bad",
      data: "grip:v1:approve-without-id",
      from: { id: TEST_APPROVER_ID, username: "le" },
    },
    { store, now: fixedNow },
  )

  assert.equal(result.handled, true)
  assert.equal(result.ok, false)
  assert.equal(result.code, "invalid_callback")
  assert.match(result.answer.text, /invalid/i)
})

test("handleApprovalCallback approves a pending request for the intended approver", async () => {
  const store = new MemoryApprovalStore()
  await createApprovalCard(buildApprovalInput(), {
    store,
    now: fixedNow,
    idGenerator: () => "req_test_approve",
  })

  const result = await handleApprovalCallback(
    {
      id: "cbq_approve",
      data: "grip:v1:a:req_test_approve",
      from: { id: TEST_APPROVER_ID, username: "le" },
    },
    { store, now: fixedNow },
  )

  assert.equal(result.handled, true)
  assert.equal(result.ok, true)
  assert.equal(result.code, "approved")
  assert.equal(result.request.status, "approved")
  assert.equal(result.request.decidedBy, String(TEST_APPROVER_ID))
  assert.equal(result.request.decidedByUsername, "le")
  assert.match(result.answer.text, /approved/i)
  assert.match(result.message.text, /Status: approved/)
})

test("handleApprovalCallback blocks a different approver from resolving the request", async () => {
  const store = new MemoryApprovalStore()
  await createApprovalCard(buildApprovalInput(), {
    store,
    now: fixedNow,
    idGenerator: () => "req_test_authz",
  })

  const result = await handleApprovalCallback(
    {
      id: "cbq_authz",
      data: "grip:v1:r:req_test_authz",
      from: { id: 99999, username: "intruder" },
    },
    { store, now: fixedNow },
  )

  assert.equal(result.handled, true)
  assert.equal(result.ok, false)
  assert.equal(result.code, "forbidden")
  assert.match(result.answer.text, /not authorized/i)

  const stored = await store.getRequest("req_test_authz")
  assert.equal(stored.status, "pending")
  assert.equal(stored.decidedAt, null)
})

test("handleApprovalCallback reports already resolved requests without mutating them again", async () => {
  const store = new MemoryApprovalStore()
  await createApprovalCard(buildApprovalInput(), {
    store,
    now: fixedNow,
    idGenerator: () => "req_test_done",
  })
  await handleApprovalCallback(
    {
      id: "cbq_first",
      data: "grip:v1:a:req_test_done",
      from: { id: TEST_APPROVER_ID, username: "le" },
    },
    { store, now: fixedNow },
  )

  const result = await handleApprovalCallback(
    {
      id: "cbq_second",
      data: "grip:v1:r:req_test_done",
      from: { id: TEST_APPROVER_ID, username: "le" },
    },
    { store, now: fixedNow },
  )

  assert.equal(result.handled, true)
  assert.equal(result.ok, false)
  assert.equal(result.code, "already_resolved")
  assert.equal(result.request.status, "approved")
  assert.match(result.answer.text, /already approved/i)
})

test("SupabaseApprovalStore persists and resolves records through the configured table contract", async () => {
  const client = new FakeSupabaseClient([], "approval_requests")
  const store = new SupabaseApprovalStore(client, { table: "approval_requests" })
  const record = {
    id: "req_supabase_001",
    userId: "bia",
    approverId: String(TEST_APPROVER_ID),
    to: "0x000000000000000000000000000000000000dEaD",
    amountUsd: 30,
    memo: "test",
    reasons: ["exceeds per-tx cap ($20)"],
    policy: { perTxUsd: 20, dailyUsd: 100 },
    spentTodayUsd: 80,
    afterDailyUsd: 110,
    principalAddress: "0x1111111111111111111111111111111111111111",
    status: "pending",
    createdAt: TEST_NOW,
    updatedAt: TEST_NOW,
    decidedAt: null,
    decidedBy: null,
    decidedByUsername: null,
    metadata: {},
  }

  const created = await store.createRequest(record)
  assert.equal(created.id, "req_supabase_001")

  const loaded = await store.getRequest("req_supabase_001")
  assert.equal(loaded.status, "pending")

  const resolved = await store.resolveRequest({
    id: "req_supabase_001",
    decision: "rejected",
    decidedAt: "2026-04-25T20:16:00.000Z",
    decidedBy: String(TEST_APPROVER_ID),
    decidedByUsername: "le",
  })

  assert.equal(resolved.status, "rejected")
  assert.equal(resolved.decidedByUsername, "le")
  assert.deepEqual(
    client.calls.map((entry) => entry.op),
    ["insert", "update"],
  )
})
