# Documentation Index

Docs for the pay-per-call agent marketplace (x402 v2, Base Sepolia). Project overview and quick start: [../README.md](../README.md).

## Read order

1. [../MEMORY.md](../MEMORY.md): key decisions and pitfalls.
2. [../progress.md](../progress.md): current phase, verified results, next steps.
3. [../architecture.md](../architecture.md): components, request flows, trust boundaries.
4. The spec below that matches your change.

## Specifications

| Doc | Read when |
|---|---|
| [API_CONTRACT.md](API_CONTRACT.md) | Listing, ledger entry, registry and buyer APIs |
| [PRD.md](PRD.md) | Changing scope, prices, services, or anything a judged test covers |
| [TRD.md](TRD.md) | Touching stack, x402 behaviour, env vars, ports, tests |
| [DESIGN.md](DESIGN.md) | Adding a service, changing error codes, buyer modules |
| [BUYER.md](BUYER.md) | Buyer API, money rules, outcomes, tests |
| [STANDARD-CLIENT.md](STANDARD-CLIENT.md) | Paying the official x402 example seller |
| [DEPLOY.md](DEPLOY.md) | Render + Cloudflare Pages deploy, env per service, post-deploy checks |
| [FACILITATOR.md](FACILITATOR.md) | Self-hosted facilitator, switching sellers to it |
| [DB-SCHEMA.md](DB-SCHEMA.md) | Adding a migration or table |
| [SECURITY.md](SECURITY.md) | Keys, scanning, replay, settlement order, deploy |
| [UI-UX.md](UI-UX.md) | Building the dashboard |
| [DOCUMENTATION-CHECKLIST.md](DOCUMENTATION-CHECKLIST.md) | Before closing a phase |
| [ARCHITECTURE-DIAGRAM.md](ARCHITECTURE-DIAGRAM.md) | End-to-end Mermaid request and payment lifecycle |
| [EXAMPLE-TASKS.md](EXAMPLE-TASKS.md) | 3 parametrized judge tasks |
| [DEMO-SCRIPT.md](DEMO-SCRIPT.md) | 5-minute live judge demo script and fallbacks |
| [VIVA-QUESTIONS.md](VIVA-QUESTIONS.md) | 20 judge viva questions and answers |
| [TESTNET-ADDRESSES.md](TESTNET-ADDRESSES.md) | Base Sepolia contract and wallet addresses |

## Missing

`docs/BRIEF.md` (scoring source of truth) is not in the repo yet.

## Rules

Word limits are hard caps (see [../CLAUDE.md](../CLAUDE.md)). Check with `python3 scripts/check_docs.py`. Update only the docs a change affects.
