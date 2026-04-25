import test from "node:test"
import assert from "node:assert/strict"

import { BASE } from "../lib/config.mjs"
import { usdcBalance } from "../lib/usdc.mjs"

test("usdcBalance reads a Base mainnet balance for a known address", { timeout: 15000 }, async () => {
  const balance = await usdcBalance(BASE.usdc)

  assert.equal(typeof balance.formatted, "string")
  assert.equal(typeof balance.raw, "bigint")
  assert.match(balance.formatted, /^\d+(\.\d+)?$/)
  assert.ok(balance.raw >= 0n)
})
