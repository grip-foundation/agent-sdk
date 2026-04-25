#!/usr/bin/env node
// Usage: node bin/pay.mjs <to> <amountUsd> [--user <id>] [--memo <text>] [--force]
//
// Without --force: respects policy. If payment requires approval, exits with status 2
//   and outputs JSON { needsApproval: true, reasons, ... } so the caller (Bia) can
//   render a Grip Pay approval card to the human.
//
// With --force (after human approval): executes regardless of policy caps.
//
// Always uses the principal key for now (session key onchain enforcement is v0.2).

import { loadPrincipal } from "../lib/wallet.mjs"
import { loadPolicy, evaluatePayment } from "../lib/policy.mjs"
import { usdcBalance, transferUsdc } from "../lib/usdc.mjs"
import { BASE } from "../lib/config.mjs"

const args = process.argv.slice(2)
if (args.length < 2) {
  console.error("usage: pay <to> <amountUsd> [--user <id>] [--memo <text>] [--force]")
  process.exit(1)
}

const to = args[0]
const amountUsd = Number(args[1])
let userId = "default"
let memo = ""
let force = false
for (let i = 2; i < args.length; i++) {
  if (args[i] === "--user") userId = args[++i]
  else if (args[i] === "--memo") memo = args[++i]
  else if (args[i] === "--force") force = true
}

if (!Number.isFinite(amountUsd) || amountUsd <= 0) {
  console.error(`invalid amount: ${args[1]}`)
  process.exit(1)
}

const principal = loadPrincipal(userId)
const policy = loadPolicy(userId)
const spentTodayUsd = 0 // TODO v0.2: read from activity log / supabase
const evaluation = evaluatePayment({ amountUsd, spentTodayUsd, policy })

if (evaluation.needsApproval && !force) {
  console.log(JSON.stringify({
    status: "needs_approval",
    user: userId,
    to,
    amountUsd,
    memo,
    policy: { perTxUsd: policy.perTxUsd, dailyUsd: policy.dailyUsd },
    spentTodayUsd,
    afterDailyUsd: evaluation.afterDailyUsd,
    reasons: evaluation.reasons,
    principalAddress: principal.account.address,
  }, null, 2))
  process.exit(2)
}

const balance = await usdcBalance(principal.account.address)
const balUsd = Number(balance.formatted)
if (balUsd < amountUsd) {
  console.log(JSON.stringify({
    status: "insufficient_funds",
    user: userId,
    address: principal.account.address,
    have: balance.formatted,
    need: String(amountUsd),
    fundingAddress: principal.account.address,
    network: BASE.name,
  }, null, 2))
  process.exit(3)
}

const result = await transferUsdc({ account: principal.account, to, amountUsd })

console.log(JSON.stringify({
  status: result.status === "success" ? "paid" : "failed",
  user: userId,
  to,
  amountUsd,
  memo,
  txHash: result.hash,
  basescan: `${BASE.basescan}/tx/${result.hash}`,
  forced: force,
  blockNumber: result.blockNumber,
}, null, 2))
