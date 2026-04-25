#!/usr/bin/env node
import { loadPrincipal } from "../lib/wallet.mjs"
import { usdcBalance } from "../lib/usdc.mjs"
import { BASE } from "../lib/config.mjs"

const userId = process.argv[2] || "default"
const principal = loadPrincipal(userId)
const balance = await usdcBalance(principal.account.address)

console.log(JSON.stringify({
  user: userId,
  address: principal.account.address,
  network: BASE.name,
  usdc: balance.formatted,
  basescan: `${BASE.basescan}/address/${principal.account.address}`,
}, null, 2))
