#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
cleanup() {
  if [[ -n "${api:-}" ]]; then kill "$api" 2>/dev/null || true; fi
  if [[ -n "${worker:-}" ]]; then kill "$worker" 2>/dev/null || true; fi
  if [[ -f "$temp/data/postmaster.pid" ]]; then pg_ctl -D "$temp/data" -m fast -w stop; fi
  rm -r "${temp:?}"
}
trap cleanup EXIT
free_port() {
  node -e "const s=require('node:net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"
}
port=$(free_port)
export AGENT_PORT=$(free_port)
export AGENT_DATABASE_URL="postgresql://agent@127.0.0.1:$port/agent_test"
initdb -U agent -D "$temp/data" -A trust --no-locale -E UTF8 > /dev/null
pg_ctl -D "$temp/data" -l "$temp/pg.log" -o "-h 127.0.0.1 -p $port -k $temp" -w start
createdb -h 127.0.0.1 -U agent -p "$port" agent_test
pnpm exec prisma db push
export AGENT_ENABLED=false
node --test tests/queue.postgres.mjs
node --test tests/worker.postgres.mjs
node dist/main.js > "$temp/api.log" 2>&1 &
api=$!
node dist/worker.js > "$temp/worker.log" 2>&1 &
worker=$!
base="http://127.0.0.1:$AGENT_PORT/health"
for attempt in {1..50}; do
  if curl -fs "$base/ready" && grep -q 'Worker ready' "$temp/worker.log"; then break; fi
  sleep 0.2
done
curl -fsS "$base/ready" || { cat "$temp/api.log"; exit 1; }
grep 'Worker ready' "$temp/worker.log" || { cat "$temp/worker.log"; exit 1; }
kill -TERM "$worker"
wait "$worker" || [[ $? -eq 143 ]]
unset worker
pg_ctl -D "$temp/data" -m fast -w stop
[[ $(curl -sS -o /dev/null -w '%{http_code}' "$base/ready") == 503 ]]
curl -fsS "$base/live"
echo ' PostgreSQL lifecycle passed'
