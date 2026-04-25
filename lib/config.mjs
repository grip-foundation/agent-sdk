import { homedir } from "node:os"
import { join } from "node:path"
import { mkdirSync } from "node:fs"

export const DEFAULT_KEYS_DIR = join(homedir(), ".grip-keys")
export const KEYS_DIR = DEFAULT_KEYS_DIR

export const BASE = {
  chainId: 8453,
  name: "base",
  rpc: process.env.BASE_RPC_URL || "https://mainnet.base.org",
  usdc: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
  basescan: "https://basescan.org",
}

export const GRIP = {
  agentDID: "0x2998b171DdE4AA87ae66AaeF8580875270D27B9b",
  serviceEscrow: "0x1A8B14357187aDE27A9e042269C53576e08E7f8D",
  sessionKeyManager: "0x770A702C2F0CECBD1f54513fBE850e75FCC76BF8",
  agentRegistry: "0xaCeaB1d37bc6450348C8599ce407ad339F4f40E4",
  paymaster: "0x4351c497ac1d62e2664E4e46D3731c3602d33463",
}

export function resolveKeysDir() {
  return process.env.GRIP_KEYS_DIR || DEFAULT_KEYS_DIR
}

export function ensureKeysDir() {
  const path = resolveKeysDir()
  mkdirSync(path, { recursive: true, mode: 0o700 })
  return path
}

export function principalKeyPath(userId = "default") {
  return join(resolveKeysDir(), `${userId}-principal.key`)
}

export function sessionKeyPath(userId = "default") {
  return join(resolveKeysDir(), `${userId}-session.key`)
}

export function policyPath(userId = "default") {
  return join(resolveKeysDir(), `${userId}-policy.json`)
}
