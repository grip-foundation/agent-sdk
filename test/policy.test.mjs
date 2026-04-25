import test from "node:test"
import assert from "node:assert/strict"

import { evaluatePayment } from "../lib/policy.mjs"

const policy = { perTxUsd: 20, dailyUsd: 100 }

test("evaluatePayment allows payments under both caps", () => {
  const result = evaluatePayment({ amountUsd: 19.5, spentTodayUsd: 40, policy })

  assert.equal(result.needsApproval, false)
  assert.deepEqual(result.reasons, [])
  assert.equal(result.afterDailyUsd, 59.5)
})

test("evaluatePayment flags a payment that exceeds the per-tx cap", () => {
  const result = evaluatePayment({ amountUsd: 21, spentTodayUsd: 40, policy })

  assert.equal(result.needsApproval, true)
  assert.deepEqual(result.reasons, ["exceeds per-tx cap ($20)"])
  assert.equal(result.afterDailyUsd, 61)
})

test("evaluatePayment flags a payment that would exceed the daily cap", () => {
  const result = evaluatePayment({ amountUsd: 10, spentTodayUsd: 95, policy })

  assert.equal(result.needsApproval, true)
  assert.deepEqual(result.reasons, ["would exceed daily cap ($100, spent $95.00)"])
  assert.equal(result.afterDailyUsd, 105)
})

test("evaluatePayment allows exact-equal cap usage", () => {
  const result = evaluatePayment({ amountUsd: 20, spentTodayUsd: 80, policy })

  assert.equal(result.needsApproval, false)
  assert.deepEqual(result.reasons, [])
  assert.equal(result.afterDailyUsd, 100)
})
