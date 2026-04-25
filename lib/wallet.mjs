import { existsSync, readFileSync, writeFileSync, chmodSync } from "node:fs"
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts"
import { ensureKeysDir, principalKeyPath, sessionKeyPath } from "./config.mjs"

export function loadOrCreatePrincipal(userId = "default") {
  ensureKeysDir()
  const path = principalKeyPath(userId)
  if (existsSync(path)) {
    const pk = readFileSync(path, "utf8").trim()
    return { account: privateKeyToAccount(pk), pk, path, created: false }
  }
  const pk = generatePrivateKey()
  writeFileSync(path, pk, { mode: 0o600, flag: "wx" })
  chmodSync(path, 0o600)
  return { account: privateKeyToAccount(pk), pk, path, created: true }
}

export function loadOrCreateSessionKey(userId = "default") {
  ensureKeysDir()
  const path = sessionKeyPath(userId)
  if (existsSync(path)) {
    const pk = readFileSync(path, "utf8").trim()
    return { account: privateKeyToAccount(pk), pk, path, created: false }
  }
  const pk = generatePrivateKey()
  writeFileSync(path, pk, { mode: 0o600, flag: "wx" })
  chmodSync(path, 0o600)
  return { account: privateKeyToAccount(pk), pk, path, created: true }
}

export function loadPrincipal(userId = "default") {
  const path = principalKeyPath(userId)
  if (!existsSync(path)) throw new Error(`No principal key for ${userId} at ${path}. Run install first.`)
  const pk = readFileSync(path, "utf8").trim()
  return { account: privateKeyToAccount(pk), pk, path }
}

export function loadSessionKey(userId = "default") {
  const path = sessionKeyPath(userId)
  if (!existsSync(path)) throw new Error(`No session key for ${userId} at ${path}. Run install first.`)
  const pk = readFileSync(path, "utf8").trim()
  return { account: privateKeyToAccount(pk), pk, path }
}
