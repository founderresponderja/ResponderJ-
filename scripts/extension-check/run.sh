#!/usr/bin/env bash
# Extensão de Chrome num Chromium real, com um servidor local de dados inventados.
set -euo pipefail
cd "$(dirname "$0")/../.."
NO_PROXY=127.0.0.1 no_proxy=127.0.0.1 python3 scripts/extension-check/run_extension.py
