# AI Agent Harness

How this repository is set up for AI coding agents, and a record of using it to add the Review microservice.

## Why a harness

An AI agent can write code quickly, but it doesn't know a project's rules unless they're written down, and it may claim a change works without proving it. A harness addresses both:

1. **Context:** the rules and conventions are written where every agent reads them first.
2. **Repeatable workflows:** common multi-step tasks are written as skills, so the agent follows the same checklist every time.
3. **Executable checks:** rules that can be checked mechanically are checked by a script, not by the agent's judgement.
4. **Independent review:** a separate, read-only reviewer checks the change, without the context of the agent that wrote it.
5. **Evidence:** "done" means the verification ran and passed, and the report quotes its output.

## The parts

```mermaid
flowchart LR
    guide["CLAUDE.md / AGENTS.md<br/>rules, conventions, ports,<br/>how to verify"]
    add["/add-microservice<br/>skill"]
    verify["/verify-stack<br/>skill"]
    rules["check-architecture.mjs<br/>15 rules per service"]
    stack["verify-stack.mjs<br/>tests, Compose, API smoke, browser E2E"]
    reviewer["architecture-reviewer<br/>subagent (read-only)"]
    ci["GitHub Actions<br/>architecture job + integration"]

    guide --> add & verify & reviewer
    add -->|step 0 baseline,<br/>step 5 done check| rules
    add -->|step 5| verify
    verify --> stack --> rules
    reviewer --> rules
    ci --> rules
```

| Part | File | What it does |
|---|---|---|
| Project guide | [CLAUDE.md](../CLAUDE.md), [AGENTS.md](../AGENTS.md) | The architecture rules (gateway as the only entry point, `/health` everywhere, non-root containers, configuration from the environment, tests and CI per service, single replica for in-memory state), conventions, the port table and the verification commands |
| `/add-microservice` | [.claude/skills/add-microservice/SKILL.md](../.claude/skills/add-microservice/SKILL.md) | Preconditions that **stop** the agent (no purpose, name taken, dirty tree, red baseline) → written plan → **tests first** (confirmed failing) → implementation → wiring into every layer → verification → report of what was and wasn't verified |
| `/verify-stack` | [.claude/skills/verify-stack/SKILL.md](../.claude/skills/verify-stack/SKILL.md) | Runs `verify-stack.mjs` in quick or full mode and reports only what the output shows. Never skips or weakens a check |
| `architecture-reviewer` | [.claude/agents/architecture-reviewer.md](../.claude/agents/architecture-reviewer.md) | A subagent with read-only tools. It runs the rules script, then reviews what a script can't see: hard-coded URLs, consistency across environments, error handling, test coverage, state and scaling, docs. Every finding needs a quoted line, and it never fixes anything |
| Architecture rules | [scripts/verify/check-architecture.mjs](../scripts/verify/check-architecture.mjs) | 15 rules per service plus gateway route checks. Also runs as the `architecture` job in CI |
| Verification | [scripts/verify/verify-stack.mjs](../scripts/verify/verify-stack.mjs), [api-smoke.mjs](../scripts/verify/api-smoke.mjs) | Rules → backend build and tests → frontend tests → (full) Compose up and healthy → API smoke tests → browser E2E → summary table |

### Lessons that shaped the design

- **Gate before acting.** A skill checks its preconditions and stops with a clear message, instead of improvising around a missing input.
- **Tests first.** The new tests must fail before the implementation exists, so they're known to test something.
- **Check claims, don't trust them.** Anything a script can verify is verified by a script. The reviewer must quote the line behind every finding.
- **The rule checker must catch real breakage.** It was tested against a deliberately broken copy of the repo: an exposed port, a removed probe, a container running as root and an unwired service were all reported (18 failed rules).

## Run record: adding the Review service with `/add-microservice`

The Review service (product ratings) was added by following the skill step by step. This first run was in the session that created the skill, so its steps were followed from SKILL.md by hand. In a new Claude Code session the skill is available as `/add-microservice Review`.

| Step | What happened | Evidence |
|---|---|---|
| 0. Preconditions | Name free, working tree clean, baseline green | `32/32 rules passed across 2 services` |
| 1. Plan | API (`GET /api/reviews/product/{id}`, `GET /api/reviews/{id}`, `POST /api/reviews`), in-memory store with seed data, Product service call to check the product exists (`400` / `503`), port 5103, route `reviews-route`, 1 replica | Plan written before any file was created |
| 2. Tests first | 11 integration tests written; the build failed because `ReviewService` didn't exist yet | `error CS0246: The type or namespace name 'Program' could not be found`; existing 11 tests still passing |
| 3. Implement | Service created following ProductService / OrderService | `22 tests passed (ProductService.Tests 4, OrderService.Tests 7, ReviewService.Tests 11)` |
| Rules before wiring | The checker flagged the half-finished service | `38/47 rules passed`: Compose, Kubernetes, gateway and CI missing |
| 4. Wire | Compose, gateway (local + Compose + Kubernetes), `k8s/12-review-service.yaml`, ConfigMap, kustomization, CI matrix, API smoke checks, product-page UI with unit tests, E2E check, README | `48/48 rules passed across 3 services` |
| 5. Verify (full) | `verify-stack.mjs --full`, first run | All 8 stages passed: 6/6 containers healthy, 7/7 API checks, browser E2E shows "4.7 out of 5 (3 reviews)" |
| 5. Kubernetes (optional step) | Deployed with `kubectl apply -k k8s/` | 7 pods Running. The first smoke run hit a **real start-up race** (see below), which was fixed and re-verified from a fresh deployment |
| Review | `architecture-reviewer` subagent on the uncommitted change | See [Reviewer result](#reviewer-result) |

### Issue found by the harness: Kubernetes start-up race

Straight after `kubectl rollout status` reported every deployment ready, the API smoke test got `502` on every backend route. The gateway log showed `Connection refused (product-service:8080)`: the pods were Ready a moment before the routes to the newly created Services worked. Ten seconds later everything passed.

That isn't an application bug, but it would make any automated check flaky on a fresh deployment. **Fix:** `api-smoke.mjs` now waits (up to 60 s) until a backend route answers through the gateway before asserting anything, and prints how long it waited. Re-verified by deleting the namespace and deploying from scratch: `waited 2s`, then 7/7 checks and the browser E2E passed.

### Reviewer result

The `architecture-reviewer` subagent reviewed the uncommitted change on its own. It was given only its instructions and the diff, not the reasoning of the agent that wrote the code.

- **Architecture check:** 48/48 rules passed.
- **Areas checked with no findings:** hard-coded URLs, browser traffic through the gateway, secrets, configuration consistency across local, Compose and Kubernetes, error handling (`400` / `503`), test coverage for every route and error path, single replica for in-memory state, conventions, README tables and test counts.
- **Finding 1 (major), README links to `docs/AI-HARNESS.md`, which doesn't exist:** correct at the moment of the review. This document was still being written. Resolved by adding it.
- **Finding 2 (minor), the product page can show the previous product's reviews:** a real bug. When the routed component is reused for another product, the old reviews stayed visible and a late response for the old product could overwrite the new one. The product details had the same weakness. **Fixed** by clearing the state per product and ignoring responses for an id that is no longer selected.
  - A unit test was added for it. The first version of that test **passed even without the fix**: a mutation check showed it, because the stale response arrived before the new one. The test was corrected so the stale response arrives last. It now fails without the fix (`expected '★★★★★ 4.7 out of 5 (3 reviews)' to contain '4.5 out of 5 (2 reviews)'`) and passes with it.

**Takeaway:** the reviewer found a real bug that the tests, the rules script and the browser E2E all missed. Checking the test against the unfixed code then caught a test that wouldn't have protected anything. Both checks are now in the workflow.
