#!/usr/bin/env bash
# Testes E2E da área de cliente (RJ-8.1, camada A): constrói o ecrã e corre os fluxos no Chromium
# contra um servidor falso (sem Clerk, Gemini, Google nem Stripe verdadeiros).
set -euo pipefail
cd "$(dirname "$0")/../.."
npx vite build -c scripts/e2e/vite.config.ts >/dev/null
NO_PROXY=127.0.0.1 no_proxy=127.0.0.1 python3 scripts/e2e/run_e2e.py
