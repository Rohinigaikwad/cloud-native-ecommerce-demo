#!/bin/sh
# Generates runtime configuration so ONE image works in every environment.
# Executed by the nginx image entrypoint at container start.
set -e
cat > /usr/share/nginx/html/env.js <<EOF
window.__env = { apiBaseUrl: '${API_BASE_URL}' };
EOF
echo "runtime-config: API_BASE_URL=${API_BASE_URL}"
