# Shell (Native Federation host)

The Angular application the user opens. It owns the layout and navigation, the **checkout**, the **order confirmation** and the **order history**. The product catalogue is **not** part of this build. It's loaded at runtime from the Products remote.

| | |
|---|---|
| Dev server | `npm start` → http://localhost:4200 (needs the remote on :4201 and the gateway on :5000) |
| Tests | `npx ng test --watch=false` |
| Production build | `npx ng build` → `dist/shell/browser` |
| Remote location | `public/federation.manifest.json` (rewritten from `PRODUCTS_REMOTE_URL` in the container) |
| API Gateway URL | `public/env.js` (rewritten from `API_BASE_URL` in the container) |
| Remote is loaded in | `src/app/app.routes.ts` → `loadRemoteModule('products-mfe', './routes')` |

See the [main README](../../README.md) for the full architecture.
