#!/usr/bin/env bash
set -euo pipefail

ENGINE_PORT="${ASTRO_ENGINE_PORT:-8001}"
python3 -m uvicorn research_engine.app:app --host 127.0.0.1 --port "$ENGINE_PORT" >/tmp/astro-engine.log 2>&1 &
ENGINE_PID=$!
cleanup() {
  kill "$ENGINE_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

for attempt in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${ENGINE_PORT}/health" >/dev/null 2>&1; then
    break
  fi
  if ! kill -0 "$ENGINE_PID" 2>/dev/null; then
    cat /tmp/astro-engine.log >&2 || true
    exit 1
  fi
  sleep 1
done

curl -fsS "http://127.0.0.1:${ENGINE_PORT}/health" >/dev/null
exec node dist/index.js
