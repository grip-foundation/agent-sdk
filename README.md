# @grip-foundation/agent-sdk

Operator-side CLI/runtime for Grip agents on Base.

This package is intentionally distinct from `@grip-labs/sdk`:

- `@grip-labs/sdk`: builder-facing SDK used inside agent/application code.
- `@grip-foundation/agent-sdk`: operator-facing runtime/CLI used to provision keys under `~/.grip-keys/`, inspect balances, and execute USDC payments with local policy checks.

## Install

```bash
npm install -g @grip-foundation/agent-sdk
```

## CLI commands

```bash
grip-agent-install [userId]
grip-agent-balance [userId]
grip-agent-pay <to> <amountUsd> [--user <id>] [--memo <text>] [--force]
```

## Local development

```bash
npm test
npm run test:live
node bin/install.mjs
node bin/balance.mjs
```

## Environment

- `BASE_RPC_URL`: optional Base RPC override
- `GRIP_KEYS_DIR`: optional override for the key directory during tests or isolated runs

`npm test` runs the hermetic/unit suite. `npm run test:live` runs the read-only Base mainnet integration check for `usdcBalance()`.
