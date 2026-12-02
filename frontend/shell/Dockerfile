# ---- Build stage: compile the Angular Shell with Node ----
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build --configuration production

# ---- Runtime stage: serve static files with nginx ----
FROM nginx:alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
# Runs at container start: writes env.js and federation.manifest.json from env vars
COPY docker/40-runtime-config.sh /docker-entrypoint.d/40-runtime-config.sh
RUN chmod +x /docker-entrypoint.d/40-runtime-config.sh
COPY --from=build /app/dist/shell/browser /usr/share/nginx/html

# Browser-facing URLs (defaults match docker-compose; Kubernetes overrides them)
ENV API_BASE_URL=http://localhost:5000 \
    PRODUCTS_REMOTE_URL=http://localhost:4201/remoteEntry.json
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1/healthz || exit 1
