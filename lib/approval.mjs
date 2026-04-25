const CALLBACK_PREFIX = "grip:v1"
const DEFAULT_TABLE = "grip_approval_requests"

function requireStore(store) {
  if (!store || typeof store.createRequest !== "function" || typeof store.getRequest !== "function" || typeof store.resolveRequest !== "function") {
    throw new TypeError("approval flow requires a store with createRequest(), getRequest(), and resolveRequest()")
  }
}

function toIsoString(input) {
  if (input instanceof Date) return input.toISOString()
  if (typeof input === "string") return new Date(input).toISOString()
  return new Date().toISOString()
}

function formatUsd(amount) {
  return Number(amount).toFixed(2)
}

function formatMaybeLine(label, value) {
  return value ? `${label}: ${value}` : null
}

function shortenAddress(address) {
  if (!address || address.length < 14) return address || ""
  return `${address.slice(0, 8)}...${address.slice(-6)}`
}

function ensureArray(value) {
  return Array.isArray(value) ? value.filter(Boolean).map(String) : []
}

function normalizePolicy(value) {
  if (!value || typeof value !== "object") return null
  const normalized = {}
  if (value.perTxUsd != null) normalized.perTxUsd = Number(value.perTxUsd)
  if (value.dailyUsd != null) normalized.dailyUsd = Number(value.dailyUsd)
  return Object.keys(normalized).length > 0 ? normalized : null
}

function normalizeApprovalInput(input, now, idGenerator) {
  if (!input || typeof input !== "object") {
    throw new TypeError("approval input must be an object")
  }
  if (!input.userId) {
    throw new TypeError("approval input requires userId")
  }
  if (!input.to) {
    throw new TypeError("approval input requires to")
  }

  const amountUsd = Number(input.amountUsd)
  if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
    throw new TypeError("approval input requires a positive amountUsd")
  }

  const timestamp = toIsoString(now)
  const id = typeof idGenerator === "function" ? idGenerator() : globalThis.crypto.randomUUID()

  return {
    id,
    userId: String(input.userId),
    approverId: input.approverId == null ? null : String(input.approverId),
    to: String(input.to),
    amountUsd,
    memo: input.memo ? String(input.memo) : "",
    reasons: ensureArray(input.reasons),
    policy: normalizePolicy(input.policy),
    spentTodayUsd: input.spentTodayUsd == null ? null : Number(input.spentTodayUsd),
    afterDailyUsd: input.afterDailyUsd == null ? null : Number(input.afterDailyUsd),
    principalAddress: input.principalAddress ? String(input.principalAddress) : "",
    status: "pending",
    createdAt: timestamp,
    updatedAt: timestamp,
    decidedAt: null,
    decidedBy: null,
    decidedByUsername: null,
    metadata: input.metadata && typeof input.metadata === "object" ? { ...input.metadata } : {},
  }
}

function decisionFromAction(actionToken) {
  if (actionToken === "a") return "approved"
  if (actionToken === "r") return "rejected"
  return null
}

function buildCallbackData(actionToken, requestId) {
  return `${CALLBACK_PREFIX}:${actionToken}:${requestId}`
}

function parseCallbackData(data) {
  if (typeof data !== "string" || !data.startsWith(`${CALLBACK_PREFIX}:`)) {
    return { matched: false }
  }

  const parts = data.split(":")
  if (parts.length !== 4) {
    return { matched: true, valid: false }
  }

  const action = parts[2]
  const id = parts[3]
  if (!id || !decisionFromAction(action)) {
    return { matched: true, valid: false }
  }

  return { matched: true, valid: true, action, id }
}

function buildPendingText(record) {
  const lines = [
    "Grip approval required",
    `Status: ${record.status}`,
    `User: ${record.userId}`,
    `Amount: ${formatUsd(record.amountUsd)} USDC`,
    `To: ${record.to}`,
    formatMaybeLine("Memo", record.memo),
    record.policy
      ? `Policy: per-tx $${formatUsd(record.policy.perTxUsd ?? 0)} | daily $${formatUsd(record.policy.dailyUsd ?? 0)}`
      : null,
    record.spentTodayUsd != null && record.afterDailyUsd != null
      ? `Daily usage: $${formatUsd(record.spentTodayUsd)} -> $${formatUsd(record.afterDailyUsd)}`
      : null,
    record.principalAddress ? `Wallet: ${shortenAddress(record.principalAddress)}` : null,
    record.reasons.length > 0 ? `Reasons: ${record.reasons.join("; ")}` : null,
    `Request ID: ${record.id}`,
  ]

  return lines.filter(Boolean).join("\n")
}

function buildResolvedText(record) {
  const actor = record.decidedByUsername
    ? `@${record.decidedByUsername} (${record.decidedBy ?? "unknown"})`
    : (record.decidedBy ?? "unknown")

  const lines = [
    "Grip approval updated",
    `Status: ${record.status}`,
    `User: ${record.userId}`,
    `Amount: ${formatUsd(record.amountUsd)} USDC`,
    `To: ${record.to}`,
    formatMaybeLine("Memo", record.memo),
    `Resolved by: ${actor}`,
    formatMaybeLine("Resolved at", record.decidedAt),
    `Request ID: ${record.id}`,
  ]

  return lines.filter(Boolean).join("\n")
}

export function buildApprovalMessage(record) {
  const text = record.status === "pending" ? buildPendingText(record) : buildResolvedText(record)
  const message = { text }

  if (record.status === "pending") {
    // Telegram callback_data has a hard 64-byte limit, so keep the payload compact.
    message.reply_markup = {
      inline_keyboard: [[
        { text: "Approve", callback_data: buildCallbackData("a", record.id) },
        { text: "Deny", callback_data: buildCallbackData("r", record.id) },
      ]],
    }
  }

  return message
}

export async function createApprovalCard(input, { store, now, idGenerator } = {}) {
  requireStore(store)
  const record = normalizeApprovalInput(input, typeof now === "function" ? now() : now, idGenerator)
  const saved = await store.createRequest(record)

  return {
    request: saved,
    message: buildApprovalMessage(saved),
  }
}

export async function handleApprovalCallback(callbackQuery, { store, now } = {}) {
  requireStore(store)
  const parsed = parseCallbackData(callbackQuery?.data)
  if (!parsed.matched) {
    return { handled: false, code: "ignored" }
  }
  if (!parsed.valid) {
    return {
      handled: true,
      ok: false,
      code: "invalid_callback",
      answer: { text: "This approval action is invalid.", showAlert: true },
    }
  }

  const request = await store.getRequest(parsed.id)
  if (!request) {
    return {
      handled: true,
      ok: false,
      code: "not_found",
      answer: { text: "This approval request no longer exists.", showAlert: true },
    }
  }

  const actorId = callbackQuery?.from?.id == null ? null : String(callbackQuery.from.id)
  if (request.approverId && actorId !== request.approverId) {
    return {
      handled: true,
      ok: false,
      code: "forbidden",
      request,
      answer: { text: "You are not authorized to resolve this request.", showAlert: true },
    }
  }

  if (request.status !== "pending") {
    return {
      handled: true,
      ok: false,
      code: "already_resolved",
      request,
      answer: { text: `This request is already ${request.status}.`, showAlert: true },
      message: buildApprovalMessage(request),
    }
  }

  const decidedAt = toIsoString(typeof now === "function" ? now() : now)
  const decision = decisionFromAction(parsed.action)
  const resolved = await store.resolveRequest({
    id: request.id,
    decision,
    decidedAt,
    decidedBy: actorId,
    decidedByUsername: callbackQuery?.from?.username ? String(callbackQuery.from.username) : null,
  })

  if (!resolved) {
    const latest = await store.getRequest(request.id)
    if (!latest) {
      return {
        handled: true,
        ok: false,
        code: "not_found",
        answer: { text: "This approval request no longer exists.", showAlert: true },
      }
    }

    return {
      handled: true,
      ok: false,
      code: "already_resolved",
      request: latest,
      answer: { text: `This request is already ${latest.status}.`, showAlert: true },
      message: buildApprovalMessage(latest),
    }
  }

  return {
    handled: true,
    ok: true,
    code: decision,
    decision,
    request: resolved,
    answer: {
      text: decision === "approved" ? "Payment approved." : "Payment denied.",
      showAlert: false,
    },
    message: buildApprovalMessage(resolved),
  }
}

function toStoreRow(record) {
  return {
    id: record.id,
    user_id: record.userId,
    approver_id: record.approverId,
    to_address: record.to,
    amount_usd: record.amountUsd,
    memo: record.memo,
    reasons: record.reasons,
    policy: record.policy,
    spent_today_usd: record.spentTodayUsd,
    after_daily_usd: record.afterDailyUsd,
    principal_address: record.principalAddress,
    status: record.status,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
    decided_at: record.decidedAt,
    decided_by: record.decidedBy,
    decided_by_username: record.decidedByUsername,
    metadata: record.metadata,
  }
}

function fromStoreRow(row) {
  if (!row) return null

  return {
    id: row.id,
    userId: row.user_id,
    approverId: row.approver_id,
    to: row.to_address,
    amountUsd: Number(row.amount_usd),
    memo: row.memo || "",
    reasons: ensureArray(row.reasons),
    policy: normalizePolicy(row.policy),
    spentTodayUsd: row.spent_today_usd == null ? null : Number(row.spent_today_usd),
    afterDailyUsd: row.after_daily_usd == null ? null : Number(row.after_daily_usd),
    principalAddress: row.principal_address || "",
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by,
    decidedByUsername: row.decided_by_username,
    metadata: row.metadata && typeof row.metadata === "object" ? row.metadata : {},
  }
}

function assertSupabaseResult(error, context) {
  if (error && error.code !== "PGRST116") {
    throw new Error(`${context}: ${error.message || error.code}`)
  }
}

export class SupabaseApprovalStore {
  constructor(client, { table = DEFAULT_TABLE } = {}) {
    if (!client || typeof client.from !== "function") {
      throw new TypeError("SupabaseApprovalStore requires a Supabase client with from()")
    }

    this.client = client
    this.table = table
  }

  async createRequest(record) {
    const { data, error } = await this.client
      .from(this.table)
      .insert(toStoreRow(record))
      .select()
      .single()

    assertSupabaseResult(error, "failed to insert approval request")
    return fromStoreRow(data)
  }

  async getRequest(id) {
    const { data, error } = await this.client
      .from(this.table)
      .select()
      .eq("id", id)
      .maybeSingle()

    assertSupabaseResult(error, "failed to load approval request")
    return fromStoreRow(data)
  }

  async resolveRequest({ id, decision, decidedAt, decidedBy, decidedByUsername }) {
    const { data, error } = await this.client
      .from(this.table)
      .update({
        status: decision,
        decided_at: decidedAt,
        decided_by: decidedBy,
        decided_by_username: decidedByUsername,
        updated_at: decidedAt,
      })
      .eq("id", id)
      .eq("status", "pending")
      .select()
      .single()

    if (data) return fromStoreRow(data)
    assertSupabaseResult(error, "failed to resolve approval request")
    return null
  }
}

export {
  CALLBACK_PREFIX as APPROVAL_CALLBACK_PREFIX,
  DEFAULT_TABLE as DEFAULT_APPROVAL_TABLE,
}
