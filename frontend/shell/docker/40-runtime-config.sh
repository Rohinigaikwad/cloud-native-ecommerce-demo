#!/bin/sh
# Generates runtime configuration so ONE image works in every environment
# (Docker Compose, Kubernetes, ...). Executed by the nginx image entrypoint.
set -e
HTML=/usr/share/nginx/html

cat > "$HTML/env.js" <<EOF
window.__env = { apiBaseUrl: '${API_BASE_URL}' };
EOF

cat > "$HTML/federation.manifest.json" <<EOF
{
  "products-mfe": "${PRODUCTS_REMOTE_URL}"
}
EOF

echo "runtime-config: API_BASE_URL=${API_BASE_URL} PRODUCTS_REMOTE_URL=${PRODUCTS_REMOTE_URL}"
