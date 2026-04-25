import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs"
import { ensureKeysDir, policyPath } from "./config.mjs"

const DEFAULTS = { perTxUsd: 20, dailyUsd: 100 }

export function loadPolicy(userId = "default") {
  const path = policyPath(userId)
  if (!existsSync(path)) return { ...DEFAULTS, configured: false, path }
  const raw = JSON.parse(readFileSync(path, "utf8"))
  return { ...DEFAULTS, ...raw, configured: true, path }
}

export function savePolicy(userId = "default", { perTxUsd, dailyUsd }) {
  ensureKeysDir()
  const path = policyPath(userId)
  const policy = {
    perTxUsd: Number(perTxUsd),
    dailyUsd: Number(dailyUsd),
    setAt: new Date().toISOString(),
  }
  writeFileSync(path, JSON.stringify(policy, null, 2), { mode: 0o600 })
  chmodSync(path, 0o600)
  return { ...policy, configured: true, path }
}

export function evaluatePayment({ amountUsd, spentTodayUsd, policy }) {
  const reasons = []
  if (amountUsd > policy.perTxUsd) reasons.push(`exceeds per-tx cap ($${policy.perTxUsd})`)
  if (spentTodayUsd + amountUsd > policy.dailyUsd) reasons.push(`would exceed daily cap ($${policy.dailyUsd}, spent $${spentTodayUsd.toFixed(2)})`)
  return {
    needsApproval: reasons.length > 0,
    reasons,
    afterDailyUsd: spentTodayUsd + amountUsd,
  }
}
