---
name: add-microservice
description: Add a new .NET backend microservice to the Cloud-Native demo and wire it into every layer (solution, tests, Dockerfile, Docker Compose, Kubernetes, API Gateway, CI), tests first, finishing only when the architecture check and the full verification pass. Use when the user asks for a new service, API or backend capability that does not belong in an existing service.
argument-hint: <Name> e.g. Review (creates ReviewService)
---

# /add-microservice

Adds `<Name>Service` and wires it into every layer of the system, so that it runs locally, in Docker Compose and in Kubernetes, is reachable through the API Gateway, and is tested in CI.

Read [CLAUDE.md](../../../CLAUDE.md) first: its architecture rules and conventions apply to every step.

## 0. Preconditions: stop if any fails

Check each one and **stop with a clear message** if it doesn't hold. Don't work around it.

1. **A name and a purpose.** You need `<Name>` (PascalCase, singular, e.g. `Review`) and one sentence on what the service owns. If either is missing, ask.
2. **It's really a new service.** If the capability belongs to an existing service's data (e.g. a new product field), say so and stop: that's a change to that service, not a new one.
3. **The name is free.** `backend/src/<Name>Service/` must not exist.
4. **Clean starting point.** `git status` shows no unrelated uncommitted changes, so the diff of this run contains only this service.
5. **Baseline is green.** `node scripts/verify/check-architecture.mjs` passes *before* you start. If it already fails, report that and stop: you can't tell your changes apart from existing breakage.

## 1. Plan (write it down before touching files)

State, in a short list:
- the API: routes under `/api/<plural>`, request and response records, status codes
- the data it holds (in memory) and any seed data
- the services it calls, if any, and what happens when they're down (`503`)
- its local dev port: the next free one from CLAUDE.md
- the gateway route and cluster name (`<plural>-route`, cluster `<plural>`)

If the user is present, show the plan and wait for an OK before continuing.

## 2. Tests first

1. Create `backend/tests/<Name>Service.Tests/` (copy the `.csproj` of `OrderService.Tests`, change the project reference).
2. Add it to `backend/CloudNativeDemo.slnx`.
3. Write the integration tests (`WebApplicationFactory<Program>`) for every route and every error path in the plan: success, validation `400`, not-found, dependency down `503`, `/health`. Replace dependent services with a fake client via `ConfigureTestServices`.
4. Run `dotnet test backend/CloudNativeDemo.slnx` and **confirm the new tests fail** (or don't compile) for the right reason: the service doesn't exist yet. Note the count.

## 3. Implement the service

Create `backend/src/<Name>Service/` following `ProductService` / `OrderService`:
- `<Name>Service.csproj`, `Program.cs` (minimal API, `AddHealthChecks` + `MapHealthChecks("/health")`, `X-Served-By` header, `public partial class Program;`), `Models/`, and `Services/` or `Data/`
- `appsettings.json` with any `Services:<X>Url` it needs, `Properties/launchSettings.json` with the chosen port
- add the project to `backend/CloudNativeDemo.slnx`

Run `dotnet test` until **all** tests pass, the old ones included.

## 4. Wire it into every layer

Every item is checked by the architecture script, so none can be skipped silently.

| Layer | Change |
|---|---|
| Container | `Dockerfile` + `.dockerignore` (copy OrderService's: two-stage, `USER $APP_UID`, `HEALTHCHECK` on `/health`) |
| Docker Compose | service `<name>-service`, **no `ports:`**, `depends_on: condition: service_healthy` for what it calls. Add it to the gateway's environment (`ReverseProxy__Clusters__<cluster>__Destinations__primary__Address`) and `depends_on` |
| Gateway | route + cluster in `backend/src/ApiGateway/appsettings.json` (local dev address) |
| Kubernetes | `k8s/1x-<name>-service.yaml` (Deployment with readiness and liveness probes + ClusterIP Service), ConfigMap key `<NAME>_SERVICE_URL`, gateway env var in `k8s/20-api-gateway.yaml`, file listed in `k8s/kustomization.yaml`. In-memory state → `replicas: 1` with a comment |
| CI | Docker image matrix entry; extend the integration smoke test with at least one call through the gateway |
| Frontend (only if the user asked for UI) | call it through the gateway (`apiBaseUrl()`), handle its absence gracefully, and add or extend unit tests |
| Docs | README: service table, routing table, API reference, ports |

## 5. Verify: done means these passed

1. `node scripts/verify/check-architecture.mjs`: must pass, including the rules for the new service.
2. `node scripts/verify/verify-stack.mjs --full` (or `/verify-stack full`): must pass. If Docker isn't running, run the quick mode and **say clearly** that the Compose and browser stages weren't run.
3. Optionally deploy to Kubernetes (`kubectl apply -k k8s/`) and call the new route through `http://localhost:8082`.

If anything fails, fix the cause and re-run. Don't weaken a test or a rule to make it pass.

## 6. Report

End with:
- the files created and changed, grouped by layer
- test counts before and after, and the architecture check result (`N/N rules passed`)
- what was verified and what wasn't (e.g. "Kubernetes not deployed in this run")
- any decision you made that the user should know about (port, replica count, error behaviour)
