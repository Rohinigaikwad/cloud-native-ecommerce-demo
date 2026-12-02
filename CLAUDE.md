# CLAUDE.md: project guide for AI coding agents

Read this before changing anything in this repository. It describes how the system is put together, the rules every change must keep, and how to prove a change works. The same content applies to any AI agent; `AGENTS.md` points here.

## What this project is

A cloud-native e-commerce demo: an Angular **Shell** loads a separately built **Products** micro-frontend at runtime (Native Federation). Two or more **.NET 10 microservices** sit behind a **YARP API Gateway**. Everything runs in Docker Compose and on local Kubernetes, and GitHub Actions builds and tests it on every push and pull request. See [README.md](README.md) for the full architecture.

## Layout

| Path | What it is |
|---|---|
| `backend/src/<Name>Service/` | One microservice per folder: minimal API, `/health`, in-memory data, own Dockerfile |
| `backend/src/ApiGateway/` | YARP reverse proxy: routes in `appsettings.json`, CORS, the only public API entry point |
| `backend/tests/<Name>Service.Tests/` | xUnit + `WebApplicationFactory` integration tests, one project per service |
| `backend/CloudNativeDemo.slnx` | Solution: every service and test project must be listed |
| `frontend/shell/`, `frontend/products-mfe/` | Angular 22 apps (host and remote) with Vitest unit tests |
| `docker-compose.yml` | The whole system on one Docker network |
| `k8s/` | Kubernetes manifests, applied with `kubectl apply -k k8s/` |
| `.github/workflows/ci.yml` | CI: backend, frontend, Docker images, Compose integration, manifest validation, architecture rules |
| `scripts/verify/` | `check-architecture.mjs` (rules) and `verify-stack.mjs` (full verification) |
| `scripts/e2e/smoke.mjs` | Browser end-to-end test through the real UI |

## Architecture rules

These are enforced by `node scripts/verify/check-architecture.mjs`. A change that breaks one is not finished.

1. **The gateway is the only public entry point for APIs.** Backend services publish no ports in Compose and use `type: ClusterIP` in Kubernetes.
2. **Every service exposes `/health`**, and it's used by the Dockerfile `HEALTHCHECK` and by the Kubernetes readiness and liveness probes.
3. **Containers run as non-root** (`USER $APP_UID`), built in two stages (SDK → `aspnet:10.0-alpine`).
4. **Configuration comes from the environment, not from code.** Service URLs are read from configuration (`Services:<X>Url`), overridden with `__` environment variables in Compose and from the `shop-config` ConfigMap in Kubernetes. Images are identical in every environment.
5. **Every service has a test project in the solution** and its Docker image is built in CI.
6. **Services that keep state in memory run one replica** in Kubernetes, with a comment explaining why.

## Conventions

- Minimal APIs, grouped under `/api/<plural-noun>`, with an `X-Served-By: <service>/<machine>` response header.
- Validation errors return `400` via `Results.ValidationProblem`. If a service it depends on is down, return `503`, never `500`.
- Service-to-service calls use a typed `HttpClient` behind an interface, so tests can replace it with a fake.
- Local dev ports: gateway 5000, Product 5101, Order 5102, Review 5103 (next free: 5104). Shell 4200, Products remote 4201.
- Container port is always 8080. Kubernetes public ports: shell 8080, remote 8081, gateway 8082.

## How to verify a change

Never report a change as working without running these and reading the output.

| Command | What it proves | Time |
|---|---|---|
| `node scripts/verify/check-architecture.mjs` | the architecture rules above | 1 s |
| `node scripts/verify/verify-stack.mjs` | rules + backend build/tests + frontend tests | ~1 min |
| `node scripts/verify/verify-stack.mjs --full` | the above + whole system in Docker Compose + API smoke tests + browser E2E | ~4 min, needs Docker running |

If a step fails, fix the cause, don't skip the step. Report what actually ran, with the numbers from the output.

## Agent tools in this repo

- **Skill `/add-microservice <Name>`** (`.claude/skills/add-microservice/`): adds a new backend service wired into every layer, tests first.
- **Skill `/verify-stack`** (`.claude/skills/verify-stack/`): runs the verification above and reports the evidence.
- **Subagent `architecture-reviewer`** (`.claude/agents/`): reviews a change against these rules and reports findings. It never edits files.

## Boundaries

- No databases, authentication, payments or paid cloud services: this is a self-contained demo.
- Don't push images to a registry or deploy anywhere. CI validates only.
- Don't commit secrets. Git identity in this repo is the GitHub no-reply address.
