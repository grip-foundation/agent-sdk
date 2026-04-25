#!/usr/bin/env node
import { loadOrCreatePrincipal, loadOrCreateSessionKey } from "../lib/wallet.mjs"
import { loadPolicy } from "../lib/policy.mjs"
import { usdcBalance } from "../lib/usdc.mjs"
import { BASE } from "../lib/config.mjs"

const userId = process.argv[2] || "default"

const principal = loadOrCreatePrincipal(userId)
const session = loadOrCreateSessionKey(userId)
const policy = loadPolicy(userId)
const balance = await usdcBalance(principal.account.address)

const out = {
  user: userId,
  network: BASE.name,
  principal: {
    address: principal.account.address,
    keyPath: principal.path,
    created: principal.created,
  },
  sessionKey: {
    address: session.account.address,
    keyPath: session.path,
    created: session.created,
  },
  policy: {
    configured: policy.configured,
    perTxUsd: policy.perTxUsd,
    dailyUsd: policy.dailyUsd,
  },
  balance: {
    usdc: balance.formatted,
    fundingAddress: principal.account.address,
    note: `send USDC on Base (${BASE.usdc}) to fund this wallet`,
  },
}

console.log(JSON.stringify(out, null, 2))
