---
name: verify-stack
description: Verify the Cloud-Native demo end to end and report the evidence - architecture rules, backend build and tests, frontend tests, and (in full mode) the whole system in Docker Compose with API smoke tests and a browser E2E test. Use before committing, before a demo, after any change, or whenever someone asks whether the system works.
argument-hint: "[quick|full]  (default: quick)"
---

# /verify-stack

Runs the project's verification and reports **only what the output shows**.

## Modes

| Mode | Command | Stages |
|---|---|---|
| `quick` (default) | `node scripts/verify/verify-stack.mjs` | architecture rules · backend build + tests · frontend unit tests (both apps) |
| `full` | `node scripts/verify/verify-stack.mjs --full` | quick + Docker Compose up (all containers healthy) · API smoke tests through the gateway · browser E2E (`scripts/e2e/smoke.mjs`) · Compose down |

Add `--keep` in full mode to leave the stack running afterwards (for a demo).

## Steps

1. **Preconditions for `full`:** Docker must be running (`docker info` succeeds). If it isn't, say so and offer quick mode. Don't report full-mode results you didn't get.
2. **Run the command** from the repository root. It prints each stage with ✔ or ✖ and a summary table, and exits non-zero on any failure.
3. **On failure:** read the failing stage's output, find the cause, and fix it if the user asked you to make the change work. Otherwise report the failure with the relevant output lines. Never skip, disable or weaken a check to get a green result.
4. **Report:** copy the summary table, the test counts, the architecture result (`N/N rules passed`) and, for full mode, the order ID the smoke test created. State which mode ran.

## What it doesn't cover

Kubernetes is not deployed by this script. To check it: `kubectl apply -k k8s/`, `kubectl -n cloud-native-demo rollout status deploy --timeout=150s`, then `node scripts/e2e/smoke.mjs http://localhost:8080 <shots-dir>`.
