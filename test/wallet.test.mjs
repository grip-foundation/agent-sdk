import test from "node:test"
import assert from "node:assert/strict"
import { existsSync, mkdtempSync, rmSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { loadOrCreatePrincipal, loadOrCreateSessionKey } from "../lib/wallet.mjs"

function withTempKeysDir(run) {
  const root = mkdtempSync(join(tmpdir(), "grip-agent-sdk-"))
  process.env.GRIP_KEYS_DIR = join(root, "keys")
  try {
    return run()
  } finally {
    delete process.env.GRIP_KEYS_DIR
    rmSync(root, { recursive: true, force: true })
  }
}

test("loadOrCreatePrincipal is idempotent and writes a 0600 key file", () =>
  withTempKeysDir(() => {
    const first = loadOrCreatePrincipal("alice")
    const second = loadOrCreatePrincipal("alice")

    assert.equal(first.created, true)
    assert.equal(second.created, false)
    assert.equal(second.path, first.path)
    assert.equal(second.pk, first.pk)
    assert.equal(second.account.address, first.account.address)
    assert.equal(existsSync(first.path), true)
    assert.equal(statSync(first.path).mode & 0o777, 0o600)
  }))

test("loadOrCreateSessionKey is idempotent and writes a 0600 key file", () =>
  withTempKeysDir(() => {
    const first = loadOrCreateSessionKey("alice")
    const second = loadOrCreateSessionKey("alice")

    assert.equal(first.created, true)
    assert.equal(second.created, false)
    assert.equal(second.path, first.path)
    assert.equal(second.pk, first.pk)
    assert.equal(second.account.address, first.account.address)
    assert.equal(existsSync(first.path), true)
    assert.equal(statSync(first.path).mode & 0o777, 0o600)
  }))
