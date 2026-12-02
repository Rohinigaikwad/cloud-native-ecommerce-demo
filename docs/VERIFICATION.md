# Verification Record

What was actually run to verify each part of the system, and what it returned. Recorded on **2 December 2026** on the development PC (Windows 11, Docker Desktop 4.101 / Engine 29.10, Kubernetes v1.36.1 on Docker Desktop, .NET SDK 10.0.400, Node 24.19).

| # | Requirement | How it was verified | Result |
|---|---|---|---|
| 1 | Backend builds | `dotnet build backend/CloudNativeDemo.slnx -c Release` | ✅ 0 warnings, 0 errors |
| 2 | Backend tests | `dotnet test` | ✅ 11/11 passed (Product 4, Order 7) |
| 3 | Frontend tests | `npx ng test --watch=false` in both apps | ✅ Shell 4/4, Products remote 4/4 |
| 4 | Frontend builds | `npx ng build` (production) in both apps | ✅ |
| 5 | Product listing through the gateway | `GET http://localhost:5000/api/products` | ✅ 6 products, `X-Served-By: product-service/...` |
| 6 | Order creation (Order → Product service call) | `POST /api/orders {productId:3, quantity:2}` | ✅ `ORD-1001`, total 698.00, `Confirmed` |
| 7 | Validation | Unknown product / quantity 11 | ✅ HTTP 400 |
| 8 | CORS | Preflight from `http://localhost:4200` / request from an unknown origin | ✅ allowed / no CORS header |
| 9 | Micro-frontend runtime loading (local dev) | Browser E2E (`scripts/e2e/smoke.mjs`) | ✅ remote loaded from `http://localhost:4201/remoteEntry.json`, full journey, no console errors |
| 10 | Docker images | `docker compose build` | ✅ 5 images (.NET ~179 MB, nginx ~104 MB) |
| 11 | Docker Compose startup | `docker compose up -d --wait` | ✅ all 5 containers `healthy` |
| 12 | Container networking | `docker compose exec order-service wget -qO- http://product-service:8080/api/products/1` | ✅ resolved by Docker DNS |
| 13 | Internal services not exposed | `http://localhost:8080` from the host while only Compose was running | ✅ connection refused |
| 14 | Full journey on Docker Compose | Browser E2E against `http://localhost:4200` | ✅ order `ORD-1001`, visible in `order-service` logs |
| 15 | Kubernetes deployment | `kubectl apply -k k8s/` + `rollout status` | ✅ 5 deployments, 6 pods Running/Ready |
| 16 | Kubernetes connectivity | Pod-to-service DNS (`order-service` → `product-service`) | ✅ `Healthy` |
| 17 | Kubernetes load balancing | 10 fresh connections to `product-service` | ✅ split 6 / 4 across the 2 pods |
| 18 | Kubernetes self-healing | `kubectl delete pod` (Product service) | ✅ replacement Running in < 8 s, API kept answering |
| 19 | Full journey on Kubernetes | Browser E2E against `http://localhost:8080` | ✅ remote from `:8081`, gateway `:8082`, order confirmed |
| 20 | GitHub Actions: push trigger | Push to `main` → runs [#1](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions/runs/46836269821) and [#2](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions/runs/46837005338) | ✅ all 10 jobs green (2m 10s, 1m 54s) |
| 21 | GitHub Actions: pull-request trigger | [PR #1](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/pull/1) → [run](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions/runs/46837401933) (event `pull_request`) | ✅ all 10 checks green on the PR |
| 22 | Review service (added with `/add-microservice`) | `dotnet test` | ✅ 22/22 backend tests (Review 11) |
| 23 | Architecture rules | `node scripts/verify/check-architecture.mjs`, and against a deliberately broken copy | ✅ 48/48 rules; broken copy: 18 rules failed as expected |
| 24 | Full verification | `node scripts/verify/verify-stack.mjs --full` | ✅ all 8 stages: 6/6 containers healthy, 7/7 API checks, browser E2E shows reviews |
| 25 | Review service on Kubernetes | Fresh `kubectl apply -k k8s/` → API smoke + browser E2E on :8080 | ✅ 7 pods Running, 7/7 API checks, "4.7 out of 5 (3 reviews)" on the product page |
| 26 | Independent review | `architecture-reviewer` subagent | ✅ 1 real UI bug found and fixed, with a test confirmed to fail without the fix ([details](AI-HARNESS.md#reviewer-result)) |

## GitHub Actions run #1

![GitHub Actions run](screenshots/ci/github-actions-run.png)

From the job logs:

```
Backend:       Passed! - Failed: 0, Passed: 4 - ProductService.Tests.dll
               Passed! - Failed: 0, Passed: 7 - OrderService.Tests.dll
Integration:   Products via gateway: 6
               Created order: {"id":"ORD-1001","productName":"4K Monitor","quantity":2,"total":698.00,"status":"Confirmed",...}
               Access-Control-Allow-Origin: http://localhost:4200
               All smoke tests passed
K8s manifests: Summary: 12 resources found parsing stdin - Valid: 12, Invalid: 0, Errors: 0
```

## Browser end-to-end test output (Kubernetes)

```
✔ Shell loaded and API Gateway reports Healthy
✔ Products micro-frontend loaded at runtime from http://localhost:8081/remoteEntry.json
✔ 6 products listed (data from Product service via gateway)
✔ Product selected: 4K Monitor
✔ Checkout page (Shell) shows total €698.00
✔ Order confirmed: ORD-1001
✔ Order appears in order history
✔ No browser console errors

E2E PASSED
```

## Docker Compose state

```
SERVICE           STATUS                    PORTS
api-gateway       Up 9 minutes (healthy)    0.0.0.0:5000->8080/tcp
order-service     Up 9 minutes (healthy)    8080/tcp
product-service   Up 10 minutes (healthy)   8080/tcp
products-mfe      Up 10 minutes (healthy)   0.0.0.0:4201->80/tcp
shell             Up 9 minutes (healthy)    0.0.0.0:4200->80/tcp
```

## Kubernetes state

```
NAME                              READY   UP-TO-DATE   AVAILABLE
deployment.apps/api-gateway       1/1     1            1
deployment.apps/order-service     1/1     1            1
deployment.apps/product-service   2/2     2            2
deployment.apps/products-mfe      1/1     1            1
deployment.apps/shell             1/1     1            1

NAME                                   READY   STATUS    RESTARTS
pod/api-gateway-69ff4845d4-k64rs       1/1     Running   0
pod/order-service-65666c4c7b-kll9t     1/1     Running   0
pod/product-service-558bbb6b65-tc2hf   1/1     Running   0
pod/product-service-558bbb6b65-wkdmg   1/1     Running   0     <- replacement after self-healing test
pod/products-mfe-c678dd7d7-wzppt       1/1     Running   0
pod/shell-6fc4d9b46d-gpkzk             1/1     Running   0

NAME                      TYPE           EXTERNAL-IP   PORT(S)
service/api-gateway       LoadBalancer   localhost     8082:32104/TCP
service/order-service     ClusterIP      <none>        8080/TCP
service/product-service   ClusterIP      <none>        8080/TCP
service/products-mfe      LoadBalancer   localhost     8081:30117/TCP
service/shell             LoadBalancer   localhost     8080:32620/TCP
```

## Issues found and fixed during the build

| Issue | Fix |
|---|---|
| Angular's unit-test builder warned that it was pointed at the federation build target | Pointed `test.options.buildTarget` at the plain `esbuild` target in both `angular.json` files |
| CI smoke test compared the order total as the string `"698"`, but .NET returns `698.00` | Compare numerically with `jq -e '.total == 698'` (the real CI log confirms `698.00`) |
| A Git commit in a public repo would have exposed the work email address | Repo-local Git identity uses the GitHub no-reply address |
| Kubernetes: gateway got `502` right after a fresh deployment (`Connection refused`, the routes to the new Services not working yet) | `api-smoke.mjs` waits up to 60 s for the backends before asserting; re-verified from a fresh deployment (waited 2 s) |
| Product page could show the previous product's reviews (found by the reviewer subagent) | State cleared per product, late responses ignored; unit test fails without the fix |
| Gateway → Product pods always hit the same pod | Not a bug: Kubernetes Services balance per TCP connection and YARP reuses keep-alive connections. Documented, and shown with fresh connections |
