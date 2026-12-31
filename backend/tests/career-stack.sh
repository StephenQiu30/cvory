#!/usr/bin/env bash
# Disposable loopback services for browser, Pi and simulated channel checks.
set -euo pipefail
cd "$(dirname "$0")/../.."
case "${1:-}" in
  --offline|--ollama|--serve|--boss|--boss-check) mode=$1 ;;
  *) echo "Usage: bash backend/tests/career-stack.sh --offline|--ollama|--serve|--boss|--boss-check" >&2; exit 2 ;;
esac
programs=(initdb pg_ctl createdb createuser rsync redis-server minio node pnpm curl)
if [[ $mode == --offline ]]; then programs+=(pg_dump pg_restore dropdb psql); fi
if [[ $mode == --boss* ]]; then programs+=(docker); fi
for program in "${programs[@]}"; do
  command -v "$program" >/dev/null || { echo "Missing $program" >&2; exit 1; }
done
if [[ $mode == --ollama || $mode == --serve ]]; then
  curl --noproxy '*' -fsS http://127.0.0.1:11434/api/tags |
    node -e 'if (!JSON.parse(require("node:fs").readFileSync(0)).models.some(m=>m.name==="qwen3:1.7b")) throw Error("Install qwen3:1.7b in local Ollama first")'
fi
if [[ $mode == --boss* ]]; then
  kafka_image=apache/kafka:4.4.0
  if ! docker image inspect "$kafka_image" >/dev/null 2>&1; then
    kafka_image=apache/kafka:4.1.1
    docker image inspect "$kafka_image" >/dev/null 2>&1 || {
      echo "No local Kafka test image. Install apache/kafka:4.4.0 or apache/kafka:4.1.1 first." >&2
      exit 1
    }
  fi
fi
root=$PWD
temp=$(mktemp -d)
pids=()
broker_id=
cleanup() {
  for pid in "${pids[@]:-}"; do
    if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; fi
  done
  wait || true
  if [[ -n $broker_id ]]; then docker stop "$broker_id" >/dev/null || true; fi
  if [[ -f "$temp/pg/postmaster.pid" ]]; then pg_ctl -D "$temp/pg" -m fast -w stop; fi
  cd "$root"
  node -e 'require("node:fs").rmSync(process.argv[1], {recursive:true})' "$temp"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
port() {
  node -e "const s=require('node:net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})"
}
secret() { node -p "require('node:crypto').randomBytes(32).toString('hex')"; }
ready() {
  for i in {1..80}; do
    if curl --noproxy '*' -fs --max-time 2 "$1" >/dev/null; then return; fi
    sleep 0.25
  done
  echo "Not ready: $1" >&2
  tail -20 "$temp/$2.log" >&2
  return 1
}
# Keep local settings, generated clients and the current Next.js build untouched.
services=(frontend backend)
if [[ $mode == --ollama || $mode == --serve ]]; then services+=(agent); fi
for service in "${services[@]}"; do
  [[ -d "$service/node_modules" ]] || { echo "Install dependencies in $service first" >&2; exit 1; }
  mkdir -p "$temp/project/$service"
  rsync -a --exclude='.env*' --exclude=node_modules --exclude='.next' --exclude=dist \
    --exclude=tsconfig.tsbuildinfo --exclude=src/generated --exclude=test-results \
    "$service/" "$temp/project/$service/"
  if [[ $(uname -s) == Darwin ]]; then
    cp -cR "$service/node_modules" "$temp/project/$service/"
  else
    cp -a "$service/node_modules" "$temp/project/$service/"
  fi
done
if [[ $mode == --offline ]]; then
  mkdir -p "$temp/project/browser"
  rsync -a --exclude=dist --exclude=preview browser/ "$temp/project/browser/"
fi
if [[ -n ${CAREER_CAPTURE_DIR:-} ]]; then
  mkdir -p "$CAREER_CAPTURE_DIR"
  export CAREER_CAPTURE_DIR="$(cd "$CAREER_CAPTURE_DIR" && pwd)"
fi
cd "$temp/project"
# The recovery script must only ever address this disposable cluster.
unset PG_TEST_CONTAINER PGHOSTADDR PGSERVICE PGSERVICEFILE
export DOTENV_CONFIG_PATH=/dev/null
pg=$(port)
redis=$(port)
objects=$(port)
web=$(port)
BACKEND_PORT=$(port)
AGENT_PORT=$(port)
export APP_ENV=test BACKEND_PORT AGENT_PORT
export DATABASE_URL="postgresql://postgres@127.0.0.1:$pg/cvory_test"
export AGENT_DATABASE_URL="postgresql://agent@127.0.0.1:$pg/agent_test"
export REDIS_URL="redis://127.0.0.1:$redis/0" KAFKA_BROKERS=127.0.0.1:1
export S3_ENDPOINT_URL="http://127.0.0.1:$objects" S3_BUCKET=cvory-test S3_REGION=us-east-1
export S3_ACCESS_KEY_ID=cvory_test S3_SECRET_ACCESS_KEY="$(secret)" S3_PUBLIC_BASE_URL="$S3_ENDPOINT_URL/$S3_BUCKET"
export JWT_ACCESS_SECRET="$(secret)" JWT_REFRESH_SECRET="$(secret)"
export AGENT_SERVICE_URL="" AGENT_INTERNAL_SECRET="" AGENT_ENABLED=false
export FRONTEND_INTERNAL_URL="http://127.0.0.1:$web" FRONTEND_ORIGIN="http://127.0.0.1:$web"
export NEXT_PUBLIC_API_BASE_URL="http://127.0.0.1:$BACKEND_PORT/api"
export CAREER_RETENTION_DAYS=0
# Only the in-process fixture may turn on channel calls during the offline suite.
unset BOSS_ADAPTER_URL BOSS_ADAPTER_TOKEN BOSS_CHANNEL_SCOPES BOSS_KAFKA_TEST
export BOSS_CHANNEL_MODE=off
initdb -D "$temp/pg" -U postgres -A trust --no-locale -E UTF8 > /dev/null
pg_ctl -D "$temp/pg" -l "$temp/pg.log" -o "-h 127.0.0.1 -p $pg -k $temp" -w start
createdb -h 127.0.0.1 -p "$pg" -U postgres cvory_test
if [[ $mode == --ollama || $mode == --serve ]]; then
  createuser -h 127.0.0.1 -p "$pg" -U postgres agent
  createdb -h 127.0.0.1 -p "$pg" -U postgres -O agent agent_test
fi
redis-server --bind 127.0.0.1 --port "$redis" --dir "$temp" --save "" >"$temp/redis.log" 2>&1 &
pids+=("$!")
MINIO_ROOT_USER=$S3_ACCESS_KEY_ID MINIO_ROOT_PASSWORD=$S3_SECRET_ACCESS_KEY MINIO_BROWSER=off minio server --address "127.0.0.1:$objects" "$temp/objects" >"$temp/minio.log" 2>&1 &
pids+=("$!")
ready "$S3_ENDPOINT_URL/minio/health/ready" minio
(
  cd backend
  node <<'JS'
const { S3Client, CreateBucketCommand } = require('@aws-sdk/client-s3');
const client = new S3Client({
  endpoint: process.env.S3_ENDPOINT_URL, forcePathStyle: true, region: process.env.S3_REGION,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
});
client.send(new CreateBucketCommand({Bucket:process.env.S3_BUCKET})).finally(()=>client.destroy());
JS
  pnpm exec prisma db push
)
(
  cd frontend
  pnpm build
  cp -R public .next/standalone/
  cp -R .next/static .next/standalone/.next/
)
HOSTNAME=127.0.0.1 PORT=$web node frontend/.next/standalone/server.js >"$temp/web.log" 2>&1 &
pids+=("$!")
web_pid=$!
ready "$FRONTEND_ORIGIN/print/render" web
if [[ $mode == --offline ]]; then
  (cd backend && pnpm test && bash tests/recovery.sh)
  node browser/build.mjs
  CVORY_BROWSER_WEB="$FRONTEND_INTERNAL_URL" node backend/tests/boss-extension.cjs
  exit
fi
if [[ $mode == --boss* ]]; then
  broker=$(port)
  export KAFKA_BROKERS="127.0.0.1:$broker"
  broker_id=$(docker run --rm --pull never -d -p "127.0.0.1:$broker:9092" \
    -e KAFKA_NODE_ID=1 -e KAFKA_PROCESS_ROLES=broker,controller \
    -e KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093 \
    -e KAFKA_ADVERTISED_LISTENERS="PLAINTEXT://$KAFKA_BROKERS" \
    -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
    -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
    -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=PLAINTEXT:PLAINTEXT,CONTROLLER:PLAINTEXT \
    -e KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT \
    -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 \
    -e KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 "$kafka_image")
  (cd backend && pnpm build)
  (cd backend && exec node tests/boss-sandbox.cjs) >"$temp/backend.log" 2>&1 &
  sandbox_pid=$!
  pids+=("$sandbox_pid")
  ready "$NEXT_PUBLIC_API_BASE_URL/health/ready" backend
  echo "模拟 BOSS 渠道 $FRONTEND_ORIGIN/career  仅使用虚构账号与材料，停止脚本后清理。"
  if [[ $mode == --boss-check ]]; then
    (cd backend && node --test tests/boss-timer.cjs)
  else
    wait "$sandbox_pid"
  fi
  exit
fi
(cd agent && pnpm exec prisma db push && pnpm build)
(cd backend && pnpm build)
export CAREER_RETENTION_DAYS=30 AGENT_ENABLED=true AGENT_MODEL=qwen3:1.7b AGENT_ALTERNATE_MODELS="" AGENT_MODEL_API_KEY=""
export AGENT_INTERNAL_SECRET="$(secret)"
payload_key=$(secret)
export AGENT_BACKEND_URL="http://127.0.0.1:$BACKEND_PORT" AGENT_SERVICE_URL="http://127.0.0.1:$AGENT_PORT"
export AGENT_MODEL_BASE_URL=http://127.0.0.1:11434/v1 AGENT_CONTEXT_WINDOW=4096
export AGENT_INPUT_MICROS_PER_K=0 AGENT_OUTPUT_MICROS_PER_K=0 AGENT_DAILY_LIMIT_MICROS=0 AGENT_DAILY_RUNS=60
(cd backend && unset AGENT_PAYLOAD_KEY AGENT_DATABASE_URL && exec node dist/main.js) >"$temp/backend.log" 2>&1 &
pids+=("$!")
ready "$NEXT_PUBLIC_API_BASE_URL/health/ready" backend
start_agent() {
  cd agent
  unset DATABASE_URL REDIS_URL S3_ACCESS_KEY_ID S3_SECRET_ACCESS_KEY JWT_ACCESS_SECRET JWT_REFRESH_SECRET
  export AGENT_PAYLOAD_KEY=$payload_key
  exec node "$1"
}
start_agent dist/main.js >"$temp/agent.log" 2>&1 &
pids+=("$!")
ready "$AGENT_SERVICE_URL/health/ready" agent
start_agent dist/worker.js >"$temp/worker.log" 2>&1 &
pids+=("$!")
# Probe the signed policy through the main backend client, including the
# exact Worker revision and heartbeat. A table row alone is insufficient.
if ! (cd backend && node <<'JS'
const {AgentClient} = require('./dist/modules/agent/agent.client');
const {setTimeout: delay} = require('node:timers/promises');
const client = new AgentClient();
(async () => {
  for (let attempt = 0; attempt < 80; attempt++) {
    const policy = await client.policy('fictional-probe').catch(() => undefined);
    if (policy?.local_writing && policy.model === 'qwen3:1.7b' &&
        policy.recipient === 'http://127.0.0.1:11434' && policy.max_cost_micros === 0) return;
    await delay(250);
  }
  throw Error('Local worker policy unavailable');
})();
JS
); then
  echo "Missing Worker heartbeat, check backend callback and policy" >&2
  tail -20 "$temp/worker.log" >&2
  exit 1
fi
echo "Isolated career stack $FRONTEND_ORIGIN → $NEXT_PUBLIC_API_BASE_URL → $AGENT_SERVICE_URL"
if [[ $mode == --serve ]]; then
  wait "$web_pid"
else
  (cd backend && node --test tests/career.live.cjs)
fi
