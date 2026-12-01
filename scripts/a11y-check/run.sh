#!/usr/bin/env bash
# Constrói o site (chave pública fictícia do Clerk: sem rede, as páginas públicas aparecem na mesma)
# e o ecrã de teste da área de cliente, e corre o axe nos dois.
set -euo pipefail
cd "$(dirname "$0")/../.."
KEY="pk_test_$(printf 'exemplo.clerk.accounts.dev$' | base64 | tr -d '=')"
VITE_CLERK_PUBLISHABLE_KEY="$KEY" npx vite build --outDir /tmp/rj-a11y-site --emptyOutDir >/dev/null
npx vite build -c scripts/a11y-check/vite.config.ts --outDir /tmp/rj-a11y-app --emptyOutDir >/dev/null
NO_PROXY=127.0.0.1 no_proxy=127.0.0.1 python3 scripts/a11y-check/run_axe.py
