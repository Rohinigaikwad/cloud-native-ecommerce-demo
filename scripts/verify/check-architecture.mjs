// Architecture rules check: the deterministic part of the agentic harness.
//
// Every backend microservice (backend/src/*Service) must be wired the same way:
// container, health endpoint, internal-only networking, Kubernetes probes, gateway
// route, tests and CI. The rules are plain text checks on the repository files, so
// they run anywhere Node runs: locally, in CI, or from an AI agent's skill.
//
// Usage:  node scripts/verify/check-architecture.mjs [repoRoot]
// Exit code 0 = all rules pass, 1 = at least one rule failed.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(process.argv[2] ?? join(fileURLToPath(import.meta.url), '../../..'));
// Normalise CRLF so the line-based rules work on Windows checkouts (git autocrlf) too.
const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n') : null);
const kebab = (name) => name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase(); // ReviewService -> review-service
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Returns the block of a docker-compose service (its indented lines). */
function composeService(compose, name) {
  const m = compose.match(new RegExp(`^  ${escape(name)}:\\n((?:    .*\\n|\\s*\\n)*)`, 'm'));
  return m ? m[1] : null;
}

const results = [];
const check = (service, rule, ok, hint) => results.push({ service, rule, ok: Boolean(ok), hint });

const services = readdirSync(join(root, 'backend/src'))
  .filter((d) => d.endsWith('Service') && statSync(join(root, 'backend/src', d)).isDirectory())
  .sort();

if (services.length === 0) {
  console.error(`No backend services found under ${join(root, 'backend/src')}`);
  process.exit(1);
}

const compose = read('docker-compose.yml') ?? '';
const configMap = read('k8s/01-configmap.yaml') ?? '';
const gatewayK8s = read('k8s/20-api-gateway.yaml') ?? '';
const kustomization = read('k8s/kustomization.yaml') ?? '';
const gatewaySettings = read('backend/src/ApiGateway/appsettings.json') ?? '';
const solution = read('backend/CloudNativeDemo.slnx') ?? '';
const ci = read('.github/workflows/ci.yml') ?? '';
const gatewayCompose = composeService(compose, 'api-gateway') ?? '';

for (const svc of services) {
  const name = kebab(svc);
  const dir = `backend/src/${svc}`;
  const internalUrl = `http://${name}:8080`;

  // 1. Container image
  const dockerfile = read(`${dir}/Dockerfile`);
  check(svc, 'Dockerfile exists', dockerfile, `add ${dir}/Dockerfile (copy the pattern from backend/src/ProductService/Dockerfile)`);
  check(svc, 'Dockerfile runs as non-root', dockerfile?.includes('USER $APP_UID'), 'add "USER $APP_UID" to the runtime stage');
  check(svc, 'Dockerfile has a HEALTHCHECK on /health', /HEALTHCHECK[\s\S]*\/health/.test(dockerfile ?? ''), 'add a HEALTHCHECK that calls /health');

  // 2. Health endpoint in the code
  const program = read(`${dir}/Program.cs`) ?? '';
  check(svc, 'maps the /health endpoint', program.includes('MapHealthChecks("/health")'), 'add builder.Services.AddHealthChecks() and app.MapHealthChecks("/health")');

  // 3. Docker Compose: present, and internal only (the gateway is the single entry point)
  const composeBlock = composeService(compose, name);
  check(svc, 'Docker Compose service exists', composeBlock, `add a "${name}" service to docker-compose.yml`);
  check(svc, 'Docker Compose service publishes no ports', composeBlock && !/^\s{4}ports:/m.test(composeBlock), 'remove "ports:" - internal services are reached only through the gateway');

  // 4. Kubernetes: Deployment with probes, ClusterIP Service, listed in kustomization
  const k8sFile = readdirSync(join(root, 'k8s')).find((f) => (read(`k8s/${f}`) ?? '').match(new RegExp(`kind: Deployment\\s*\\nmetadata:\\s*\\n\\s*name: ${escape(name)}\\s*\\n`)));
  const k8s = k8sFile ? read(`k8s/${k8sFile}`) : '';
  check(svc, 'Kubernetes Deployment exists', k8sFile, `add k8s/1x-${name}.yaml (copy k8s/11-order-service.yaml)`);
  check(svc, 'Kubernetes readiness + liveness probes on /health', /readinessProbe:[\s\S]*\/health[\s\S]*livenessProbe:[\s\S]*\/health/.test(k8s), 'add readinessProbe and livenessProbe on /health');
  check(svc, 'Kubernetes Service is ClusterIP (internal)', /kind: Service[\s\S]*type: ClusterIP/.test(k8s), 'internal services must use type: ClusterIP');
  check(svc, 'listed in k8s/kustomization.yaml', k8sFile && kustomization.includes(k8sFile), `add "- ${k8sFile ?? `1x-${name}.yaml`}" to k8s/kustomization.yaml`);

  // 5. API Gateway knows the service in every environment
  const configKey = configMap.match(new RegExp(`^\\s*(\\w+):\\s*"${escape(internalUrl)}"`, 'm'))?.[1];
  check(svc, 'gateway routes to it in Docker Compose', gatewayCompose.includes(internalUrl), `add ReverseProxy__Clusters__<cluster>__Destinations__primary__Address: ${internalUrl} to the api-gateway environment`);
  check(svc, 'gateway routes to it in Kubernetes (ConfigMap key)', configKey && gatewayK8s.includes(`key: ${configKey}`), `add a ConfigMap key with "${internalUrl}" and reference it from k8s/20-api-gateway.yaml`);

  // 6. Tests and CI
  check(svc, 'test project exists and is in the solution', existsSync(join(root, `backend/tests/${svc}.Tests`)) && solution.includes(`tests/${svc}.Tests/`), `add backend/tests/${svc}.Tests and register it in backend/CloudNativeDemo.slnx`);
  check(svc, 'project is in the solution', solution.includes(`src/${svc}/${svc}.csproj`), `add src/${svc}/${svc}.csproj to backend/CloudNativeDemo.slnx`);
  check(svc, 'CI builds its Docker image', ci.includes(`image: ${name}`) && ci.includes(`context: ${dir}`), `add { image: ${name}, context: ${dir} } to the docker-images matrix in .github/workflows/ci.yml`);
}

// Gateway-level rule: every route in appsettings.json targets a cluster that exists.
const routes = [...gatewaySettings.matchAll(/"ClusterId":\s*"([^"]+)"/g)].map((m) => m[1]);
for (const cluster of routes) {
  check('ApiGateway', `route target cluster "${cluster}" is defined`, new RegExp(`"${escape(cluster)}":\\s*\\{\\s*"Destinations"`).test(gatewaySettings), `define cluster "${cluster}" under ReverseProxy.Clusters`);
}

// Report
const failed = results.filter((r) => !r.ok);
let current = '';
for (const r of results) {
  if (r.service !== current) console.log(`\n${(current = r.service)}`);
  console.log(`  ${r.ok ? '✔' : '✖'} ${r.rule}${r.ok ? '' : `\n      fix: ${r.hint}`}`);
}
console.log(`\n${results.length - failed.length}/${results.length} rules passed across ${services.length} services.`);
if (failed.length) {
  console.log(`ARCHITECTURE CHECK FAILED (${failed.length} rule${failed.length === 1 ? '' : 's'})`);
  process.exit(1);
}
console.log('ARCHITECTURE CHECK PASSED');
