# Products micro-frontend (Native Federation remote)

Owns the product catalogue UI: the product **list** and **detail** pages. It's built and deployed independently, and the Shell downloads it at runtime.

| | |
|---|---|
| Dev server | `npm start` → http://localhost:4201 (runs **standalone** too, for independent development) |
| Tests | `npx ng test --watch=false` |
| Production build | `npx ng build` → `dist/products-mfe/browser` (includes `remoteEntry.json`) |
| What is exposed | `federation.config.mjs` → `'./routes': './src/app/products/products.routes.ts'` |
| API Gateway URL | `public/env.js` when standalone. Inside the Shell, the Shell's `env.js` is used |

**Contract with the Shell:** the detail page's *Buy now* button navigates to `/checkout/:id`, a route the Shell owns. In standalone mode a placeholder page is shown for that route.

See the [main README](../../README.md) for the full architecture.
