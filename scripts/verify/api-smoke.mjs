// API smoke tests through the API Gateway against a running stack.
//
// Usage:  node scripts/verify/api-smoke.mjs [gatewayUrl] [shellOrigin]
//   e.g.  node scripts/verify/api-smoke.mjs http://localhost:5000 http://localhost:4200
// When you add a microservice, add at least one check for it here (see /add-microservice).
const gateway = (process.argv[2] ?? 'http://localhost:5000').replace(/\/$/, '');
const shellOrigin = process.argv[3] ?? 'http://localhost:4200';

let failures = 0;
async function check(name, fn) {
  try {
    const detail = await fn();
    console.log(`  ✔ ${name}${detail ? ` - ${detail}` : ''}`);
  } catch (err) {
    failures++;
    console.log(`  ✖ ${name} - ${err.message}`);
  }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
async function json(path, init) {
  const res = await fetch(`${gateway}${path}`, init);
  const body = await res.text();
  return { status: res.status, headers: res.headers, body: body ? JSON.parse(body) : null };
}
const post = (path, data) => json(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });

console.log(`API smoke tests via ${gateway}`);

await check('gateway /health', async () => {
  const res = await fetch(`${gateway}/health`);
  const text = await res.text();
  assert(res.ok && text === 'Healthy', `got ${res.status} ${text}`);
  return text;
});

await check('GET /api/products', async () => {
  const { status, body, headers } = await json('/api/products');
  assert(status === 200 && body.length === 6, `expected 6 products, got ${status} / ${body?.length}`);
  return `${body.length} products, served by ${headers.get('x-served-by')}`;
});

await check('POST /api/orders (Order service calls Product service)', async () => {
  const { status, body } = await post('/api/orders', { productId: 3, quantity: 2, customerName: 'Smoke Test' });
  assert(status === 201 && body.status === 'Confirmed' && body.total === 698, `got ${status} ${JSON.stringify(body)}`);
  const again = await json(`/api/orders/${body.id}`);
  assert(again.status === 200 && again.body.id === body.id, `order ${body.id} could not be read back`);
  return `${body.id}, total ${body.total}`;
});

await check('POST /api/orders rejects quantity 11 with 400', async () => {
  const { status } = await post('/api/orders', { productId: 3, quantity: 11, customerName: 'Smoke Test' });
  assert(status === 400, `got ${status}`);
});

await check('CORS preflight from the Shell origin', async () => {
  const res = await fetch(`${gateway}/api/orders`, {
    method: 'OPTIONS',
    headers: { Origin: shellOrigin, 'Access-Control-Request-Method': 'POST' },
  });
  const allowed = res.headers.get('access-control-allow-origin');
  assert(allowed === shellOrigin, `allow-origin was ${allowed}`);
  return allowed;
});

console.log(failures ? `API SMOKE FAILED (${failures})` : 'API SMOKE PASSED');
process.exitCode = failures ? 1 : 0;
