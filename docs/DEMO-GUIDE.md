# Demo Guide: Cloud-Native E-Commerce Demo

A 10–12 minute script for presenting this project, plus short talking points for each technology and answers to likely questions.

**Context for the audience:** this project supports my 2026 development goal *"Support Next Gen Cloud Native Architecture"*. I practised each technology separately in earlier exercises. This project shows them **working together in one application**, built, tested and deployed end to end.

---

## Before the meeting (5 minutes)

1. Start **Docker Desktop** and wait until it shows *Engine running* and *Kubernetes running*.
2. Start both environments. They use different ports, so both can run at once:
   ```powershell
   cd D:\CloudNativeDemo
   docker compose up --build -d --wait
   kubectl apply -k k8s/
   kubectl -n cloud-native-demo rollout status deploy --timeout=150s
   ```
3. Open these browser tabs:
   - http://localhost:4200 (the app on Docker Compose)
   - http://localhost:8080 (the same app on Kubernetes)
   - https://github.com/Rohinigaikwad/cloud-native-ecommerce-demo/actions (CI runs)
   - The repo README on GitHub (architecture diagrams)
4. Open a terminal in `D:\CloudNativeDemo`.

---

## The demo (≈10 minutes)

### 1. The big picture (1 min) - README on GitHub

Show the architecture diagram.

> "There are two Angular apps: a Shell, and a Products micro-frontend that's built and deployed separately. Behind them are two .NET microservices, with a YARP API gateway as the single entry point. Everything runs in containers, with Docker Compose locally and on Kubernetes, and GitHub Actions builds and tests it on every push."

### 2. The user journey (2 min) - http://localhost:4200

1. **Home**: *"The Shell checks the gateway's health endpoint. It's green, so the backend is reachable."*
2. Click **Products**: *"The purple dashed area isn't part of the Shell. It's the Products micro-frontend, downloaded at runtime from a different server on port 4201."*
3. **Select** the 4K Monitor, then **Buy now**: *"Now we've moved from the remote back to the Shell's checkout. The only contract between the two apps is the URL `/checkout/3`."*
4. Enter a name, quantity 2 → total **€698.00** → **Place order**.
5. **Confirmation**: *"The order was created by the Order service. The Order service asked the Product service for the real price, so the browser can't set its own price. The confirmation page reads the order back from the service."*
6. **Orders**: the order history.

### 3. Proof of the micro-frontend (1 min) - browser DevTools

Press F12, open the **Network** tab, filter `remoteEntry`, and reload `/products`:

> "Here the Shell downloads `remoteEntry.json` from port 4201. That's the remote's manifest. Angular is shared, so it's loaded only once. The Products team can deploy a new version without rebuilding the Shell."

Optional: `docker compose stop products-mfe`, then click Products. The Shell still works and shows *"Products micro-frontend is unavailable"*. Bring it back with `docker compose start products-mfe`.

### 4. Gateway and microservices (1 min) - terminal

```powershell
curl.exe -i http://localhost:5000/api/products/1      # note the X-Served-By header
docker compose ps                                       # 5 healthy containers; only gateway + UIs publish ports
docker compose logs order-service --tail 5             # "Created order ORD-1001 ..."
```

> "The browser only ever talks to the gateway on port 5000. The Product and Order services have no public ports at all. The gateway routes by path: `/api/products` goes to the Product service and `/api/orders` to the Order service."

### 5. Kubernetes (3 min) - terminal + http://localhost:8080

```powershell
kubectl -n cloud-native-demo get pods,svc
```

> "These are the same images, now on Kubernetes. Six pods: the Product service has two replicas. The services that should be public are LoadBalancers, and the internal ones are ClusterIP."

Open http://localhost:8080 and place an order. **Self-healing:**

```powershell
kubectl -n cloud-native-demo delete pod -l app=product-service --wait=false
kubectl -n cloud-native-demo get pods -l app=product-service
```

> "I deleted the Product pods, and Kubernetes immediately started new ones because the Deployment says 'keep 2 running'. The readiness probes keep traffic away from a pod until it answers on `/health`."

**Configuration:** *"In Compose the app calls the gateway on port 5000, and in Kubernetes on port 8082. The image is the same; only the ConfigMap is different. The container writes `env.js` from environment variables when it starts."* Show http://localhost:8080/env.js.

### 6. CI/CD (1.5 min) - GitHub Actions tab

Open the latest green **CI** run:

> "Every push and pull request runs five jobs. It builds and tests the .NET services, builds and tests both Angular apps, builds all five Docker images, starts the whole system with Docker Compose on the runner and runs real HTTP tests through the gateway, and validates the Kubernetes YAML. A broken change shows up red before it's merged."

### 7. Wrap-up (30 s)

> "I took six technologies I'd practised separately and made them work together in one application. I verified each layer myself: unit tests, a browser end-to-end test against local dev, Docker and Kubernetes, and a green CI pipeline. Next steps would be continuous deployment to a real cluster, a database for orders, and authentication at the gateway."

---

## One-minute explanations per technology

| Technology | In one sentence | What to point at |
|---|---|---|
| **Micro-Frontend** | Split the UI into independently deployable apps that are combined in the browser at runtime | `frontend/products-mfe/federation.config.mjs` (`exposes`), `frontend/shell/src/app/app.routes.ts` (`loadRemoteModule`) |
| **Native Federation** | The Angular-friendly way to do Module Federation with standard ES modules and import maps, so it works with the esbuild builder | `remoteEntry.json`, `federation.manifest.json` |
| **Microservices** | Small services, each owning one business capability and its data, communicating over HTTP | `backend/src/ProductService`, `backend/src/OrderService` |
| **API Gateway / YARP** | One public entry point that routes requests to internal services and handles cross-cutting concerns like CORS | `backend/src/ApiGateway/appsettings.json` → `ReverseProxy` |
| **Docker** | Package each app with its runtime into an image that runs identically everywhere | Any `Dockerfile` (multi-stage: build image → small runtime image) |
| **Docker Compose** | Describe and start the whole multi-container system with one file and one command | `docker-compose.yml` |
| **Kubernetes** | Keeps containers in the desired state: restarts, scaling, load balancing, service discovery | `k8s/*.yaml`: Deployment, Service, ConfigMap, probes |
| **GitHub Actions** | Automation that builds, tests and validates every change on fresh cloud machines | `.github/workflows/ci.yml` |

---

## Likely questions, with short answers

**Why micro-frontends? Isn't this overkill for a shop?**
For one small team, yes. The pattern pays off when several teams own different parts of a big UI and want to release independently. This demo shows the mechanics at a small scale.

**Why Native Federation and not webpack Module Federation?**
Angular's current build system is esbuild, not webpack. Native Federation gives the same model (remotes, exposed modules, shared singletons) using browser standards. It's maintained by the Angular Architects team, the same people behind the widely used Module Federation plugin for Angular.

**How do the two frontends communicate?**
Through the URL: the remote links to `/checkout/:id`, which the Shell owns. There's no shared code and no shared state, which keeps them loosely coupled.

**What happens if the Products remote is down?**
The Shell catches the loading error and shows a friendly message. The rest of the app (home, checkout, orders) keeps working.

**Why does the Order service call the Product service?**
So the price comes from the service that owns it. The browser only sends the product ID and quantity, never a price it could tamper with.

**Why is there no database?**
To keep the focus on architecture within the time box. The services are structured so a repository or database could be swapped in (`IProductRepository`, `OrderStore`). The Kubernetes Order deployment has one replica precisely because its state is in memory.

**Is this deployed to the cloud?**
No. That was a deliberate choice, to avoid paid services. Docker Desktop's built-in Kubernetes is a real Kubernetes cluster, so the same manifests would work on AKS, EKS or GKE with images pushed to a registry.

**Where is the CD in CI/CD?**
The pipeline does CI and validates deployability: images build, the system starts and works, and the manifests are valid. The next step is pushing images to GitHub Container Registry and running `kubectl apply` against a cluster from the workflow.

**How did you verify it works?**
- 11 backend tests and 8 frontend tests.
- An automated browser test (`scripts/e2e/smoke.mjs`) that runs the full journey against local dev, Docker Compose and Kubernetes, and fails on any console error.
- The CI integration job, which starts the stack on GitHub's runners and tests it through the gateway.

---

## Reset after the demo

```powershell
docker compose down
kubectl delete -k k8s/
```
