#!/usr/bin/env bash
# Only disposable loopback test databases. Never restore into the source.
set -euo pipefail
[[ "${APP_ENV:-}" == test && "$DATABASE_URL" =~ ^postgresql://postgres(:[a-zA-Z0-9_]+)?@127\.0\.0\.1:[0-9]+/cvory_test$ ]] || exit 1
pg_tool() {
  if [[ -n "${PG_TEST_CONTAINER:-}" ]]; then
    docker exec -i "$PG_TEST_CONTAINER" "$@"
  else
    "$@"
  fi
}
if [[ -n "${PG_TEST_CONTAINER:-}" ]]; then
  export PGHOST=127.0.0.1 PGPORT=5432
else
  export PGHOST=127.0.0.1
  PGPORT="${DATABASE_URL%/*}"
  export PGPORT="${PGPORT##*:}"
fi
restore="cvory_restore_$$_$RANDOM"
tmp=$(mktemp -d)
umask 077
pg_tool createdb -U postgres "$restore"
trap 'pg_tool dropdb -U postgres "$restore"; rm -f "$tmp"/{snapshot,source,restored}; rmdir "$tmp"' EXIT
pg_tool pg_dump -U postgres -Fc cvory_test > "$tmp/snapshot"
pg_tool pg_restore -U postgres --exit-on-error -d "$restore" <"$tmp/snapshot"
compare_data() {
  pg_tool psql -XAt -v ON_ERROR_STOP=1 -U postgres -d "$1" <<'SQL'
SELECT row_to_json(r) FROM resumes r ORDER BY id;
SELECT row_to_json(c) FROM resume_claims c ORDER BY id;
SELECT id, email, identity FROM users ORDER BY id;
SELECT row_to_json(g) FROM agent_grants g ORDER BY id;
SELECT row_to_json(c) FROM career_records c ORDER BY id;
SELECT row_to_json(c) FROM boss_connections c ORDER BY user_id;
SELECT row_to_json(p) FROM boss_postings p ORDER BY id;
SELECT row_to_json(b) FROM boss_batches b ORDER BY id;
SELECT row_to_json(a) FROM boss_attempts a ORDER BY id;
SELECT row_to_json(n) FROM boss_notices n ORDER BY id;
SELECT row_to_json(e) FROM boss_events e ORDER BY id;
SQL
}
compare_data cvory_test > "$tmp/source"
compare_data "$restore" > "$tmp/restored"
grep -q '"client_draft_id"' "$tmp/source"
grep -q '"share_enabled"' "$tmp/source"
cmp "$tmp/source" "$tmp/restored"
export DATABASE_URL="${DATABASE_URL%/*}/$restore"
check_schema() {
  pnpm exec prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
}
check_schema
pg_tool psql -X -v ON_ERROR_STOP=1 -U postgres -d "$restore" -c 'CREATE TABLE drift_check(id integer primary key)'
status=0
check_schema || status=$?
[[ "$status" == 2 ]]
echo 'Recovery data, schema and drift checks passed'
