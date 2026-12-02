# Cloud-Native E-Commerce Demo

[![CI](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions/workflows/ci.yml/badge.svg)](https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions/workflows/ci.yml)

A small but complete online shop that shows how these technologies fit together in one application:

| Technology | Used here for |
|---|---|
| **Micro-Frontends** (Angular 22 + Native Federation) | An Angular **Shell** that loads a separately built and deployed **Products** app at runtime |
| **Microservices** (ASP.NET Core / .NET 10) | Independent **Product**, **Order** and **Review** services, each with its own API, tests and health endpoint |
| **API Gateway** (YARP) | A single entry point that routes `/api/products/**`, `/api/orders/**` and `/api/reviews/**` to the right service and handles CORS |
| **Docker** + **Docker Compose** | Every part is a container image; the whole system starts with one command |
| **Kubernetes** | Deployments, Services, ConfigMap, health probes, scaling and self-healing on a local cluster |
| **CI** (GitHub Actions) | Builds and tests everything, builds all images, runs the stack and smoke-tests it on every push and pull request |
| **AI agent harness** (Claude Code) | Project guide, custom skills, a reviewer subagent and executable architecture rules, so AI agents change the system safely. See [docs/AI-HARNESS.md](docs/AI-HARNESS.md) |

User journey: **browse products → select one → place an order → see the confirmation** (and the order history).

> This is a focused learning demo: data is in memory, there is no database, authentication or payment. Those were left out on purpose.

**Contents:** [Architecture](#architecture) · [Request flow](#frontend-to-backend-communication-flow) · [Project structure](#project-structure) · [Run it](#running-the-application) · [Docker](#docker) · [Kubernetes](#kubernetes) · [GitHub Actions](#github-actions-ci) · [Testing](#testing) · [Troubleshooting](#troubleshooting) · [Demo script](#end-to-end-demo-instructions) · [Technology explanations](#technology-explanations) · [AI agent harness](#ai-agent-harness)

---

## Architecture

```mermaid
flowchart LR
    user([Browser])

    subgraph FE["Frontend - Micro-Frontends"]
        shell["Angular Shell (host)<br/>layout, checkout,<br/>confirmation, orders<br/>:4200"]
        mfe["Products remote<br/>product list + detail<br/>:4201"]
    end

    subgraph BE["Backend"]
        gw["API Gateway (YARP)<br/>routing + CORS<br/>:5000"]
        ps["Product Service<br/>GET /api/products"]
        os["Order Service<br/>POST/GET /api/orders"]
        rs["Review Service<br/>GET/POST /api/reviews"]
    end

    user -->|"1. loads app"| shell
    shell -.->|"2. downloads remoteEntry.json<br/>+ JS at runtime"| mfe
    user -->|"3. all API calls"| gw
    gw -->|"/api/products/**"| ps
    gw -->|"/api/orders/**"| os
    gw -->|"/api/reviews/**"| rs
    os -->|"4. looks up price<br/>(service-to-service)"| ps
    rs -->|"checks product exists"| ps
```

**Who owns what**

| Part | Responsibility | Talks to |
|---|---|---|
| **Shell** (host) | App frame and navigation, checkout form, order confirmation, order history | Gateway (`/api/products/{id}`, `/api/orders`) |
| **Products remote** | Product catalogue: list and detail page (with customer reviews). Exposes its routes to the Shell | Gateway (`/api/products`, `/api/reviews`) |
| **API Gateway** | Single public API entry point: routing, CORS | Product, Order and Review services |
| **Product Service** | Owns product data (in-memory catalogue) | – |
| **Order Service** | Validates and stores orders (in-memory). Gets the real price from the Product service, so the browser can't set its own price | Product Service |
| **Review Service** | Stores product reviews (in-memory, seeded) and returns the average rating per product. Checks with the Product service that a reviewed product exists | Product Service |

The remote hands over to the Shell through a **URL contract**: the product detail page links to `/checkout/:id`, which belongs to the Shell. The two apps share no code, only the URL and the Angular framework, which Native Federation shares at runtime as a singleton.

## Frontend-to-backend communication flow

```mermaid
sequenceDiagram
    autonumber
    actor U as User
    participant S as Shell (4200)
    participant R as Products remote (4201)
    participant G as API Gateway (5000)
    participant P as Product Service
    participant O as Order Service

    U->>S: open http://localhost:4200
    S->>S: read env.js (API URL) + federation.manifest.json (remote URL)
    U->>S: click "Products"
    S->>R: GET remoteEntry.json + route chunks (runtime loading)
    R->>G: GET /api/products
    G->>P: GET /api/products
    P-->>R: 6 products (through gateway)
    U->>R: Select -> Buy now  (navigates to Shell route /checkout/3)
    S->>G: POST /api/orders {productId, quantity, customerName}
    G->>O: POST /api/orders
    O->>P: GET /api/products/3  (authoritative price)
    O-->>S: 201 Created {id: ORD-1001, total, status: Confirmed}
    S->>G: GET /api/orders/ORD-1001  (confirmation page re-reads the stored order)
```

**Configuration without rebuilding.** The browser has to know two URLs: the API Gateway and the Products remote. Both are read at **runtime**, not compiled in:

- `env.js` → `window.__env.apiBaseUrl` (the gateway URL)
- `federation.manifest.json` → `{ "products-mfe": "<url>/remoteEntry.json" }` (Shell only)

When an nginx container starts, a script (`docker/40-runtime-config.sh`) rewrites both files from environment variables. **The same image** runs in Compose (`localhost:5000`) and Kubernetes (`localhost:8082`).

## API Gateway routing

Routes live in [`backend/src/ApiGateway/appsettings.json`](backend/src/ApiGateway/appsettings.json):

| Incoming request (gateway) | Route | Forwarded to (cluster) | Local dev | Docker Compose | Kubernetes |
|---|---|---|---|---|---|
| `/api/products/**` | `products-route` | `products` | `http://localhost:5101` | `http://product-service:8080` | `http://product-service:8080` |
| `/api/orders/**` | `orders-route` | `orders` | `http://localhost:5102` | `http://order-service:8080` | `http://order-service:8080` |
| `/api/reviews/**` | `reviews-route` | `reviews` | `http://localhost:5103` | `http://review-service:8080` | `http://review-service:8080` |
| `/health` | (gateway itself) | – | | | |

Backend addresses and CORS origins are overridden with environment variables. ASP.NET Core maps `__` to nested configuration:

```
ReverseProxy__Clusters__products__Destinations__primary__Address=http://product-service:8080
Cors__AllowedOrigins__0=http://localhost:4200
```

**CORS:** the Angular apps run on a different origin (port) from the gateway. The browser therefore checks first whether the gateway allows that origin. The gateway allows only the configured frontend origins, so requests from other sites get no `Access-Control-Allow-Origin` header and the browser blocks them.

### API reference

| Method | Path (through gateway) | Description |
|---|---|---|
| GET | `/api/products` | List all products |
| GET | `/api/products/{id}` | One product (404 if unknown) |
| POST | `/api/orders` | Create order `{ "productId": 3, "quantity": 2, "customerName": "Demo User" }` → `201` + order. `400` for an unknown product or a quantity outside 1–10, `503` if the Product service is down |
| GET | `/api/orders` | All orders (newest first) |
| GET | `/api/orders/{id}` | One order |
| GET | `/api/reviews/product/{productId}` | Average rating, count and reviews for one product (empty summary if none) |
| POST | `/api/reviews` | Create review `{ "productId": 3, "rating": 5, "author": "Demo User", "comment": "Great" }` → `201`. `400` for a rating outside 1–5, a missing author, a comment over 500 characters or an unknown product, `503` if the Product service is down |
| GET | `/api/reviews/{id}` | One review |
| GET | `/health` | Health check (every service and the gateway) |

Each service also serves its OpenAPI document at `/openapi/v1.json`. Every response carries an `X-Served-By` header naming the container or pod that answered, which makes load balancing visible.

## Project structure

```
CloudNativeDemo/
├─ backend/                         .NET 10 solution (CloudNativeDemo.slnx)
│  ├─ src/ProductService/           Product microservice (+ Dockerfile)
│  ├─ src/OrderService/             Order microservice (+ Dockerfile)
│  ├─ src/ReviewService/            Review microservice (+ Dockerfile)
│  ├─ src/ApiGateway/               YARP API Gateway (+ Dockerfile)
│  └─ tests/                        xUnit integration tests (WebApplicationFactory)
├─ frontend/
│  ├─ shell/                        Angular Shell = Native Federation host (+ Dockerfile, nginx.conf)
│  └─ products-mfe/                 Angular Products remote (+ Dockerfile, nginx.conf)
├─ k8s/                             Kubernetes manifests (kustomization.yaml)
├─ .github/workflows/ci.yml         GitHub Actions pipeline
├─ docker-compose.yml               Whole system in Docker
├─ scripts/e2e/                     Browser smoke test (Playwright + installed Edge/Chrome)
├─ scripts/verify/                  Architecture rules, API smoke tests, full verification
├─ .claude/                         AI agent harness: skills + reviewer subagent
├─ CLAUDE.md, AGENTS.md             Project guide for AI coding agents
└─ docs/                            Demo guide, AI harness, verification record, screenshots
```

The two frontends are **separate npm workspaces**, each with its own `package.json` and build, just as two teams would have them.

---

## Running the application

### Prerequisites

| Tool | Version used |
|---|---|
| .NET SDK | 10.0 |
| Node.js / npm | 24 / 11 |
| Docker Desktop | 4.x (Engine 29, Compose v5) with **Kubernetes enabled** |
| kubectl | 1.36 (ships with Docker Desktop) |

### Option A: Docker Compose (simplest, one command)

```powershell
docker compose up --build -d --wait
```

Open **http://localhost:4200**. To stop: `docker compose down`.

### Option B: Local development (no containers)

Run each of these in its own terminal:

```powershell
# Backend
dotnet run --project backend/src/ProductService      # http://localhost:5101
dotnet run --project backend/src/OrderService        # http://localhost:5102
dotnet run --project backend/src/ReviewService       # http://localhost:5103
dotnet run --project backend/src/ApiGateway          # http://localhost:5000

# Frontend (npm install once in each folder)
cd frontend/products-mfe; npm install; npm start     # http://localhost:4201 (remote, also runs standalone)
cd frontend/shell;        npm install; npm start     # http://localhost:4200 (host)
```

Options A and B use the same ports, so run only one at a time.

### Port overview

| Component | Local dev | Docker Compose | Kubernetes |
|---|---|---|---|
| Shell | 4200 | 4200 | **8080** |
| Products remote | 4201 | 4201 | **8081** |
| API Gateway | 5000 | 5000 | **8082** |
| Product Service | 5101 | internal only | internal only (ClusterIP) |
| Order Service | 5102 | internal only | internal only (ClusterIP) |
| Review Service | 5103 | internal only | internal only (ClusterIP) |

Kubernetes uses different ports, so it can run **at the same time** as Docker Compose.

---

## Docker

### Images

| Image | Dockerfile | Build → runtime | Size |
|---|---|---|---|
| `cloudnative-demo/product-service` | `backend/src/ProductService/Dockerfile` | `dotnet/sdk:10.0` → `dotnet/aspnet:10.0-alpine` | ~180 MB |
| `cloudnative-demo/order-service` | `backend/src/OrderService/Dockerfile` | same | ~180 MB |
| `cloudnative-demo/review-service` | `backend/src/ReviewService/Dockerfile` | same | ~180 MB |
| `cloudnative-demo/api-gateway` | `backend/src/ApiGateway/Dockerfile` | same | ~180 MB |
| `cloudnative-demo/products-mfe` | `frontend/products-mfe/Dockerfile` | `node:24-alpine` → `nginx:alpine` | ~100 MB |
| `cloudnative-demo/shell` | `frontend/shell/Dockerfile` | same | ~100 MB |

All are **multi-stage builds**: a large image with the SDK or Node compiles the app, and only the compiled output is copied into a small runtime image. The .NET containers run as a **non-root** user. Every image has a `HEALTHCHECK`.

### Docker Compose architecture

```mermaid
flowchart TB
    browser([Browser on host])
    subgraph host["Your PC - published ports"]
        p4200[":4200"]
        p4201[":4201"]
        p5000[":5000"]
    end
    subgraph net["Docker network: shop-net (internal DNS)"]
        shell["shell (nginx)"]
        mfe["products-mfe (nginx)"]
        gw["api-gateway"]
        ps["product-service:8080"]
        os["order-service:8080"]
        rs["review-service:8080"]
    end
    browser --> p4200 --> shell
    browser --> p4201 --> mfe
    browser --> p5000 --> gw
    gw -->|http://product-service:8080| ps
    gw -->|http://order-service:8080| os
    gw -->|http://review-service:8080| rs
    os -->|http://product-service:8080| ps
    rs -->|http://product-service:8080| ps
```

- **Internal URLs** such as `http://product-service:8080` are resolved by Docker's built-in DNS, using the service name from `docker-compose.yml`.
- **Browser URLs** such as `http://localhost:5000` go through published ports. Only the gateway and the two frontends publish ports. The Product, Order and Review services **can't be reached from outside**, so the gateway is the only way in.
- `depends_on: condition: service_healthy` starts containers in order: Product → Order and Review → Gateway → Shell.

### Useful commands

```powershell
docker compose up --build -d --wait      # build + start + wait until all healthy
docker compose ps                        # status (all should be "healthy")
docker compose logs -f order-service     # follow logs of one service
docker compose exec order-service wget -qO- http://product-service:8080/api/products/1   # container-to-container call
docker compose down                      # stop and remove containers
```

---

## Kubernetes

### What gets deployed

```mermaid
flowchart TB
    browser([Browser])
    subgraph cluster["Kubernetes - namespace cloud-native-demo"]
        cm[["ConfigMap shop-config<br/>URLs, CORS, environment"]]
        svcShell["Service shell<br/>LoadBalancer :8080"] --> podShell["Deployment shell<br/>1 pod"]
        svcMfe["Service products-mfe<br/>LoadBalancer :8081"] --> podMfe["Deployment products-mfe<br/>1 pod"]
        svcGw["Service api-gateway<br/>LoadBalancer :8082"] --> podGw["Deployment api-gateway<br/>1 pod"]
        svcPs["Service product-service<br/>ClusterIP :8080"] --> podPs["Deployment product-service<br/>2 pods"]
        svcOs["Service order-service<br/>ClusterIP :8080"] --> podOs["Deployment order-service<br/>1 pod"]
        svcRs["Service review-service<br/>ClusterIP :8080"] --> podRs["Deployment review-service<br/>1 pod"]
        podGw --> svcPs
        podGw --> svcOs
        podGw --> svcRs
        podOs --> svcPs
        podRs --> svcPs
        cm -.-> podShell & podMfe & podGw & podOs & podRs
    end
    browser --> svcShell
    browser --> svcMfe
    browser --> svcGw
```

| Manifest | Contents |
|---|---|
| `00-namespace.yaml` | Namespace `cloud-native-demo` that isolates all resources |
| `01-configmap.yaml` | `shop-config`: internal service URLs, browser-facing URLs and CORS origins |
| `10-product-service.yaml` | Deployment (**2 replicas**) + ClusterIP Service |
| `11-order-service.yaml` | Deployment (**1 replica**, because orders are in memory) + ClusterIP Service |
| `12-review-service.yaml` | Deployment (**1 replica**, because reviews are in memory) + ClusterIP Service |
| `20-api-gateway.yaml` | Deployment + **LoadBalancer** Service (port 8082) |
| `30-products-mfe.yaml`, `31-shell.yaml` | Deployments + LoadBalancer Services (8081, 8080) |
| `kustomization.yaml` | Lists all manifests so one command applies everything |

Every Deployment has:
- a **readinessProbe**: no traffic until `/health` (or `/healthz`) answers
- a **livenessProbe**: the container is restarted if it stops answering
- resource **requests and limits**
- `imagePullPolicy: IfNotPresent`, so it uses the images built locally and needs no registry

> **Why are the Order and Review services single replicas?** They keep their data in memory. With two pods, an order created on pod A would be missing when the confirmation page asks pod B. A real system would use a database, and then it could scale like the Product service. This is a good example of the "stateless services scale, stateful ones need external storage" rule.

### Deploy commands

```powershell
# 1. Build the images (Docker Desktop's Kubernetes uses the local Docker images)
docker compose build

# 2. Deploy everything
kubectl apply -k k8s/

# 3. Wait and check
kubectl -n cloud-native-demo rollout status deploy --timeout=150s
kubectl -n cloud-native-demo get pods,svc
```

Open **http://localhost:8080**. The API is at http://localhost:8082/api/products.

### Showing Kubernetes features

```powershell
# Load balancing across the 2 Product pods (fresh connection per request)
kubectl -n cloud-native-demo exec deploy/order-service -- sh -c 'for i in 1 2 3 4 5 6; do wget -S -qO /dev/null http://product-service:8080/api/products 2>&1 | grep -i x-served-by; done'

# Self-healing: delete a pod and Kubernetes immediately creates a replacement
kubectl -n cloud-native-demo delete pod -l app=product-service --wait=false
kubectl -n cloud-native-demo get pods -w

# Scaling
kubectl -n cloud-native-demo scale deploy/product-service --replicas=3

# Logs and details
kubectl -n cloud-native-demo logs deploy/order-service
kubectl -n cloud-native-demo describe deploy api-gateway

# Remove everything
kubectl delete -k k8s/
```

> Requests from the gateway can all land on the **same** Product pod. That's normal: a Kubernetes Service balances **per TCP connection**, and the gateway reuses a keep-alive connection. The loop above opens a new connection each time, so the split becomes visible.

---

## GitHub Actions (CI)

Workflow: [`.github/workflows/ci.yml`](.github/workflows/ci.yml). It runs on **every push to `main`**, **every pull request to `main`**, and manually (`workflow_dispatch`).

```mermaid
flowchart LR
    trigger([push / pull_request]) --> be["backend<br/>restore, build, test<br/>(.NET 10)"]
    trigger --> fe["frontend (matrix)<br/>shell + products-mfe<br/>npm ci, test, build"]
    trigger --> k8s["k8s-manifests<br/>kustomize + kubeconform<br/>schema validation"]
    trigger --> arch["architecture<br/>check-architecture.mjs<br/>48 rules"]
    be --> img["docker-images (matrix of 6)<br/>build every image<br/>(buildx + GHA cache)"]
    fe --> img
    be --> it["integration<br/>docker compose up --wait<br/>curl smoke tests via gateway"]
    fe --> it
```

| Job | What it proves |
|---|---|
| **backend** | The .NET solution compiles and all xUnit tests pass. Test results are uploaded as an artifact |
| **frontend** (×2) | Each Angular app installs, its Vitest unit tests pass, and its production build succeeds. The two apps run as independent matrix entries |
| **docker-images** (×6) | Every Dockerfile builds. Images are **not pushed**, because no registry or cloud account is needed |
| **integration** | The whole system starts in Docker Compose on the CI runner. Real HTTP calls then go through the gateway: list products, create an order (checks the total is 698), read it back, check the CORS preflight, and fetch the Shell, the manifest and `remoteEntry.json`. Then `scripts/verify/api-smoke.mjs` runs the shared smoke tests, including the Review service |
| **k8s-manifests** | The Kubernetes YAML is valid against the Kubernetes API schemas (`kubeconform -strict`) |
| **architecture** | Every microservice is wired into every layer the same way: health checks, non-root containers, internal-only networking, probes, gateway routes, tests and CI (`scripts/verify/check-architecture.mjs`) |

To see it: **GitHub repo → Actions tab → CI**. The badge at the top of this README shows the latest result.

This is **CI** (continuous integration). **CD** (continuous deployment, i.e. pushing images to a registry and deploying to a cluster) is left out on purpose, because it needs a paid or cloud cluster and registry. The natural next step would be: push images to GitHub Container Registry, then `kubectl apply` to a cluster from the workflow.

---

## Testing

| Level | Where | Command | Count |
|---|---|---|---|
| Backend integration tests | `backend/tests/*` (xUnit + `WebApplicationFactory`, in-memory test server) | `dotnet test backend/CloudNativeDemo.slnx` | 22 |
| Frontend unit tests | `*.spec.ts` (Vitest + Angular TestBed, HTTP mocked) | `npx ng test --watch=false` in each app | 4 + 7 |
| End-to-end browser test | `scripts/e2e/smoke.mjs` (Playwright with the installed Edge) | see below | 1 journey, 9 checks |
| System smoke test | CI `integration` job (curl through the gateway) + `scripts/verify/api-smoke.mjs` | GitHub Actions, or `node scripts/verify/api-smoke.mjs` | 7 + 7 checks |
| Architecture rules | `scripts/verify/check-architecture.mjs` | `node scripts/verify/check-architecture.mjs` | 48 rules |
| Everything at once | `scripts/verify/verify-stack.mjs` | `node scripts/verify/verify-stack.mjs [--full]` | all of the above |

The Order service tests replace the Product service with a fake (`FakeProductCatalogClient`). That way they cover the "Product service down → 503" case without starting any other service.

Run the browser test against a running stack:

```powershell
cd scripts/e2e
npm install
node smoke.mjs http://localhost:4200 ../../docs/screenshots/docker-compose   # Compose
node smoke.mjs http://localhost:8080 ../../docs/screenshots/kubernetes       # Kubernetes
```

It opens the Shell, checks that the Products remote was loaded from **another origin**, selects a product, places an order, checks the confirmation and order history, fails on any browser console error, and saves screenshots.

---

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Products page says **"Products micro-frontend is unavailable"** | The Shell couldn't download `remoteEntry.json` | Start the remote (port 4201 / 8081). Check the URL in `http://localhost:4200/federation.manifest.json` |
| **"Could not load products. Is the API Gateway running?"** | The gateway can't be reached, or CORS blocked the request | `curl http://localhost:5000/health`. In the browser console, look for a CORS error. The frontend origin must be in `Cors:AllowedOrigins` |
| Browser console: **CORS policy** error | The origin isn't allowed by the gateway | Add the origin (e.g. `Cors__AllowedOrigins__2=http://myhost:4200`) and restart the gateway |
| Order fails with **503** | The Order service can't reach the Product service | Check `Services__ProductServiceUrl` and `docker compose logs order-service` |
| Gateway returns **502/504** | The gateway can't reach a backend | Check the `ReverseProxy__Clusters__...` addresses and whether the backend container or pod is healthy |
| `docker compose up` fails: **port is already allocated** | Ports 4200/4201/5000 are in use (e.g. `ng serve` / `dotnet run` still running) | Stop the local dev servers, or change the published ports |
| Pods stuck in **ErrImagePull / ImagePullBackOff** | The image isn't in the local Docker image store | Run `docker compose build` first. Keep `imagePullPolicy: IfNotPresent` |
| LoadBalancer **EXTERNAL-IP pending** | That port is already used on localhost | Free the port or change it in the Service manifest |
| `kubectl apply --dry-run=server` shows "namespace not found" | The namespace doesn't exist yet during a dry run | Expected. Use `--dry-run=client` or apply normally |
| Container fails with `/docker-entrypoint.d/40-runtime-config.sh: not found` | The script was checked out with Windows (CRLF) line endings | `.gitattributes` forces LF. Re-checkout or convert the file to LF |
| After changing code, Kubernetes still runs the old version | The `latest` tag didn't change, so the pods weren't recreated | `docker compose build` then `kubectl -n cloud-native-demo rollout restart deploy` |
| `docker` / `kubectl` / `gh` "not recognized" | The terminal was opened before installation | Open a new terminal |

---

## End-to-end demo instructions

A presenter-oriented script (≈10 minutes) is in **[docs/DEMO-GUIDE.md](docs/DEMO-GUIDE.md)**. The commands that were actually run to verify every part, with their output, are in **[docs/VERIFICATION.md](docs/VERIFICATION.md)**. Short version:

1. `docker compose up --build -d --wait` → open http://localhost:4200. The Home page shows the gateway as **Healthy**.
2. **Products** → point out the purple dashed frame: this UI comes from the separately deployed remote. In DevTools → Network, filter `remoteEntry`.
3. **Select** the 4K Monitor → **Buy now**, which hands over to the Shell's checkout. Enter a name, quantity 2 → total €698.00 → **Place order**.
4. The confirmation shows the order number. Run `docker compose logs order-service` to see `Created order ORD-1001`.
5. `kubectl apply -k k8s/` → open http://localhost:8080. Same images, different config. Show the pods, delete one, watch it come back.
6. GitHub → **Actions** → the green CI run with its 5 jobs.

### Screenshots

| | |
|---|---|
| Home (gateway health) ![](docs/screenshots/docker-compose/01-home.png) | Products, loaded from the remote ![](docs/screenshots/docker-compose/02-products.png) |
| Product detail (remote) ![](docs/screenshots/docker-compose/03-product-detail.png) | Checkout (Shell) ![](docs/screenshots/docker-compose/04-checkout.png) |
| Order confirmation ![](docs/screenshots/docker-compose/05-confirmation.png) | Order history ![](docs/screenshots/docker-compose/06-orders.png) |

The same screenshots taken against Kubernetes and local dev are in [`docs/screenshots/`](docs/screenshots/).

---

## Technology explanations

**Micro-Frontend (Native Federation).** The UI is split into apps that are built and deployed **independently**. The Products app publishes a `remoteEntry.json`, a small manifest of what it exposes (`./routes`) and which libraries it can share. When you open `/products`, the Shell downloads that manifest and the Products code **at runtime** and plugs the routes in. Angular itself is loaded **once** and shared as a singleton. Native Federation does this with standard browser **ES modules and import maps**, so it works with Angular's fast esbuild builder (unlike classic webpack Module Federation). The benefit: the Products team can release without rebuilding or redeploying the Shell.

**Microservices.** Each service owns one business capability and its own data: products, or orders. They're separate processes and separate containers, and they talk only over HTTP. They can be deployed, scaled (2 Product pods, 1 Order pod) and can fail independently. If the Product service is down, the Order service answers with a clear `503` instead of crashing.

**API Gateway (YARP).** YARP ("Yet Another Reverse Proxy") is Microsoft's .NET reverse-proxy library. The gateway gives the frontend **one address** for all APIs and hides the internal topology: the browser never knows where the services run. It's also the single place for cross-cutting concerns. Here that's CORS. In a real system it would also handle authentication, rate limiting and logging.

**Docker.** A container image bundles an app together with its runtime, so it runs the same on every machine. Multi-stage builds keep the images small. **Docker Compose** describes the whole system (5 containers, one network, ports, environment variables, start order) in one file and starts it with one command.

**Kubernetes.** Kubernetes runs containers across a cluster and keeps the system in the **desired state** you describe in YAML. A **Deployment** says "keep N copies of this pod running": delete one and it comes back. A **Service** gives pods a stable name and IP and load-balances between them. A **ConfigMap** holds environment-specific settings. **Probes** tell Kubernetes when a pod is ready for traffic and when to restart it.

**GitHub Actions (CI).** On every push or pull request, GitHub starts fresh Linux machines and runs the pipeline in `ci.yml`: build, test, build images, start the whole system and smoke-test it. A broken change shows up as a red ❌ on the commit or pull request before it reaches anyone else.

---

## AI agent harness

This repo is set up so that AI coding agents (Claude Code, or any agent that reads `AGENTS.md`) can change it safely and prove their changes work:

| Part | File | Purpose |
|---|---|---|
| Project guide | [CLAUDE.md](CLAUDE.md) | Architecture rules, conventions, ports and how to verify a change. Agents read it first |
| Skill `/add-microservice` | [.claude/skills/add-microservice/SKILL.md](.claude/skills/add-microservice/SKILL.md) | Adds a backend service wired into every layer, tests first, with preconditions that stop the agent early |
| Skill `/verify-stack` | [.claude/skills/verify-stack/SKILL.md](.claude/skills/verify-stack/SKILL.md) | Runs the full verification and reports only what the output shows |
| Subagent `architecture-reviewer` | [.claude/agents/architecture-reviewer.md](.claude/agents/architecture-reviewer.md) | Read-only reviewer: finds rule violations with file:line evidence, never edits |
| Architecture rules | [scripts/verify/check-architecture.mjs](scripts/verify/check-architecture.mjs) | 15 executable rules per service, also run in CI |

The **Review service** was added with this harness. [docs/AI-HARNESS.md](docs/AI-HARNESS.md) explains the design and records that run step by step.

