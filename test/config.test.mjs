import test from "node:test"
import assert from "node:assert/strict"
import { homedir } from "node:os"
import { join } from "node:path"

import {
  DEFAULT_KEYS_DIR,
  resolveKeysDir,
  principalKeyPath,
  sessionKeyPath,
  policyPath,
} from "../lib/config.mjs"

test("config resolves default paths under the home directory", () => {
  delete process.env.GRIP_KEYS_DIR

  assert.equal(DEFAULT_KEYS_DIR, join(homedir(), ".grip-keys"))
  assert.equal(resolveKeysDir(), join(homedir(), ".grip-keys"))
  assert.equal(principalKeyPath("alice"), join(homedir(), ".grip-keys", "alice-principal.key"))
  assert.equal(sessionKeyPath("alice"), join(homedir(), ".grip-keys", "alice-session.key"))
  assert.equal(policyPath("alice"), join(homedir(), ".grip-keys", "alice-policy.json"))
})

test("config uses GRIP_KEYS_DIR override deterministically", () => {
  process.env.GRIP_KEYS_DIR = "/tmp/grip-agent-sdk-test-keys"

  assert.equal(resolveKeysDir(), "/tmp/grip-agent-sdk-test-keys")
  assert.equal(principalKeyPath("alice"), "/tmp/grip-agent-sdk-test-keys/alice-principal.key")
  assert.equal(sessionKeyPath("alice"), "/tmp/grip-agent-sdk-test-keys/alice-session.key")
  assert.equal(policyPath("alice"), "/tmp/grip-agent-sdk-test-keys/alice-policy.json")

  delete process.env.GRIP_KEYS_DIR
})
