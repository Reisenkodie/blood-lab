#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
blood build tactics --target wasm32-unknown-unknown --emit cdylib --release -o web/tactics.wasm
echo "Built web/tactics.wasm ($(stat -c%s web/tactics.wasm 2>/dev/null || wc -c < web/tactics.wasm) bytes)"
