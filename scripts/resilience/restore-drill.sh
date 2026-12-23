#!/usr/bin/env bash
# Backup-and-restore drill on synthetic data only. Never point it at a real database.
#
# By default starts two throwaway PostgreSQL clusters (source and restore, so that roles really are
# missing on the restore side). With DRILL_ADMIN_DATABASE_URL (a superuser URL on a disposable
# server) it uses two new databases there instead, and drops them afterwards.
# Single-quoted node programs are deliberate.
# shellcheck disable=SC2016

set -euo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd "$here/../.." && pwd)
# shellcheck source=scripts/resilience/backup-database.sh
source "$here/backup-database.sh"

use_pg_bin
require_tools node psql pg_dump pg_restore age age-keygen sha256sum

# The drill must never inherit real credentials or targets.
unset BACKUP_DATABASE_URL RESTORE_DATABASE_URL RESTORE_ALLOW_REMOTE_HOST BACKUP_AGE_RECIPIENT \
  BACKUP_AGE_IDENTITY_FILE BACKUP_OUTPUT_DIR

tmp=$(mktemp -d)
chmod 755 "$tmp"
clusters=()
dbs=()
results=()
failures=0
writer_pid=""
start=$(date +%s.%N)

as_pg() {
  if ((EUID == 0)); then runuser -u postgres -- "$@"; else "$@"; fi
}

# shellcheck disable=SC2317,SC2329  # invoked through trap
cleanup() {
  [[ -z $writer_pid ]] || kill "$writer_pid" 2>/dev/null || true
  local d
  for d in "${dbs[@]}"; do
    psql -X -q "$DRILL_ADMIN_DATABASE_URL" -c "drop database if exists $d with (force)" >/dev/null 2>&1 || true
  done
  for d in "${clusters[@]}"; do (cd / && as_pg "$(command -v pg_ctl)" -D "$d" -m immediate stop >/dev/null 2>&1) || true; done
  rm -rf "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT TERM

elapsed() { awk -v a="$1" -v b="$(date +%s.%N)" 'BEGIN { printf "%.1fs", b - a }'; }
record() { # record PASS|FAIL name started
  results+=("$1  $(printf '%-58s' "$2") $(elapsed "$3")")
  [[ $1 == PASS ]] || failures=$((failures + 1))
}

# start_cluster NAME PORT SUPERUSER
start_cluster() {
  local root="$tmp/$1" bin
  bin=$(dirname "$(command -v initdb)")
  mkdir -p "$root/sock" "$root/data"
  if ((EUID == 0)); then chown -R postgres "$root"; fi
  (cd / && as_pg "$bin/initdb" -D "$root/data" -U "$3" -E UTF8 --locale=C --auth=trust --no-sync >/dev/null)
  if [[ $1 == source ]]; then
    # One password-authenticated role, to prove URL-encoded passwords are parsed correctly.
    printf 'local all drill_backup scram-sha-256\nlocal all all trust\n' >"$root/data/pg_hba.conf"
  fi
  clusters+=("$root/data")
  (cd / && as_pg "$bin/pg_ctl" -D "$root/data" -w -l "$root/log" \
    -o "-p $2 -c listen_addresses='' -c unix_socket_directories=$root/sock -c fsync=off" start >/dev/null) \
    || { cat "$root/log" >&2; die "could not start the throwaway $1 cluster"; }
}

drill_password='p@ss:w/o?r#d %\x'
encoded_password=$(P="$drill_password" node -p 'encodeURIComponent(process.env.P)')

# target_url NAME: create a new empty database on the restore side and set $url.
target_url() {
  if [[ -n ${DRILL_ADMIN_DATABASE_URL:-} ]]; then
    local d="drill_${1}_$$"
    psql -X -q -v ON_ERROR_STOP=1 "$DRILL_ADMIN_DATABASE_URL" -c "create database $d" >/dev/null
    dbs+=("$d")
    url=$(U="$DRILL_ADMIN_DATABASE_URL" D="$d" node -p \
      'process.env.U.replace(/^(postgres(?:ql)?:\/\/[^\/?#]*)(\/[^?#]*)?/, (_, a) => a + "/" + process.env.D)')
  else
    psql -X -q -v ON_ERROR_STOP=1 -h "$tmp/restore/sock" -p 54392 -U restore_admin -d postgres -c "create database drill_$1" >/dev/null
    url="postgresql://restore_admin@/drill_$1?host=$tmp/restore/sock&port=54392"
  fi
}

step=$(date +%s.%N)
if [[ -n ${DRILL_ADMIN_DATABASE_URL:-} ]]; then
  # Refuse anything that is not a local, disposable server.
  [[ $DRILL_ADMIN_DATABASE_URL =~ ^postgres(ql)?://([^@/?]*@)?(localhost|127\.0\.0\.1)(:[0-9]+)?(/[^?]*)?$ ]] \
    || die "DRILL_ADMIN_DATABASE_URL must be a plain localhost URL"
  target_url source
  source_url=$url
  source_admin=("$source_url")
  backup_url=$source_url
else
  start_cluster source 54391 postgres
  start_cluster restore 54392 restore_admin
  psql -X -q -v ON_ERROR_STOP=1 -h "$tmp/source/sock" -p 54391 -U postgres -d postgres \
    -c "create database hamlet_source" >/dev/null
  source_admin=(-h "$tmp/source/sock" -p 54391 -U postgres -d hamlet_source)
  psql -X -q -v ON_ERROR_STOP=1 "${source_admin[@]}" >/dev/null <<SQL
create role drill_backup login superuser password '$drill_password';
SQL
  backup_url="postgresql://drill_backup:$encoded_password@/hamlet_source?host=$tmp/source/sock&port=54391"
fi
record PASS "start throwaway PostgreSQL $(client_major pg_dump)" "$step"

psql_source() { PGOPTIONS='-c client_min_messages=warning' psql -X -q -v ON_ERROR_STOP=1 "${source_admin[@]}" "$@"; }

step=$(date +%s.%N)
REPO="$repo" node -e '
  const fs = require("fs");
  const file = process.env.REPO + "/supabase/tests/helpers/testDb.ts";
  const m = /const SUPABASE_AUTH_BOOTSTRAP_SQL = `([^`]*)`;/.exec(fs.readFileSync(file, "utf8"));
  if (!m || /\$\{|\\/.test(m[1])) { console.error("ERROR: SUPABASE_AUTH_BOOTSTRAP_SQL not found (or no longer a plain template literal) in " + file); process.exit(1); }
  process.stdout.write(m[1]);
' >"$tmp/bootstrap.sql" || die "cannot read the bootstrap SQL"
psql_source -f "$tmp/bootstrap.sql" >/dev/null
migrations=0
for migration in "$repo"/supabase/migrations/*.sql; do
  psql_source -f "$migration" >/dev/null || die "migration failed: $(basename "$migration")"
  migrations=$((migrations + 1))
done
record PASS "apply bootstrap and $migrations migrations" "$step"

# Synthetic data only. auth.uid() is set per row so the real integrity triggers run.
step=$(date +%s.%N)
psql_source >/dev/null <<'SQL'
insert into auth.users (id, email, raw_user_meta_data)
select ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid, 'drill-guest-' || i || '@example.invalid',
       jsonb_build_object('full_name', 'Synthetic Guest ' || i)
from generate_series(1, 20) i;

insert into public.currency_exchange_rates (currency, currency_pair, ngn_per_unit, source, effective_at, expires_at, is_active)
values ('USD', 'NGN/USD', 1600, 'hamlet_configured_reference', now(), null, true),
       ('GBP', 'NGN/GBP', 2000, 'hamlet_configured_reference', now(), null, true)
on conflict (currency) do nothing;

do $drill$
declare
  i int;
  guest uuid;
  pid text;
begin
  for i in 1..20 loop
    guest := ('00000000-0000-4000-8000-' || lpad(i::text, 12, '0'))::uuid;
    perform set_config('request.jwt.claim.sub', guest::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', guest, 'role', 'authenticated')::text, true);
    pid := 'drill-property-' || i;
    insert into public.properties (id, title, property_type, area, public_address, nightly_rate, capacity, status)
    values (pid, 'Synthetic flat ' || i, 'apartment', 'Lekki', 'Synthetic address ' || i, 50000 + i, 4, 'approved');
    insert into public.bookings (id, reference, property_id, guest_id, check_in, check_out, guest_count,
      accommodation_subtotal, hamlet_guest_fee, guest_total)
    values ('drill-booking-' || i, 'DRILL-' || i, pid, guest, current_date + 30, current_date + 33, 2, 0, 0, 0);
    insert into public.booking_payment_records (booking_id, record_type, amount, provider_reference, status)
    values ('drill-booking-' || i, 'guest_charge', 150000 + i, 'drill-ref-' || i, 'recorded');
  end loop;
end
$drill$;

create table public.drill_concurrent_writes (id bigint generated always as identity primary key, at timestamptz default now());
alter table public.drill_concurrent_writes enable row level security;
SQL
seeded=$(psql_source -A -t -c "select (select count(*) from public.profiles) || '/' || (select count(*) from public.properties)
  || '/' || (select count(*) from public.bookings) || '/' || (select count(*) from public.booking_payment_records)")
[[ $seeded == 20/20/20/20 ]] || die "unexpected seed counts: $seeded"
record PASS "insert synthetic data (profiles/properties/bookings/payments 20)" "$step"

age-keygen -o "$tmp/identity.txt" 2>/dev/null
recipient=$(age-keygen -y "$tmp/identity.txt")

# Negative: no recipient means no backup at all.
step=$(date +%s.%N)
if out=$(BACKUP_DATABASE_URL="$backup_url" BACKUP_OUTPUT_DIR="$tmp/norecipient" "$here/backup-database.sh" 2>&1); then
  record FAIL "missing recipient is refused" "$step"
elif [[ $out == *"refusing to make an unencrypted backup"* && ! -e $tmp/norecipient ]]; then
  record PASS "missing recipient is refused" "$step"
else
  printf '%s\n' "$out" >&2
  record FAIL "missing recipient is refused" "$step"
fi

# Back up while another session keeps inserting: counts and dump must still agree.
PGAPPNAME=drill-writer psql -X -q "${source_admin[@]}" >/dev/null 2>&1 <<'SQL' &
do $w$ begin
  for i in 1..6000 loop
    insert into public.drill_concurrent_writes default values;
    commit;
    perform pg_sleep(0.005);
  end loop;
end $w$;
SQL
writer_pid=$!
sleep 0.3

step=$(date +%s.%N)
before=$(psql_source -A -t -c "select count(*) from public.drill_concurrent_writes")
if out=$(BACKUP_DATABASE_URL="$backup_url" BACKUP_AGE_RECIPIENT="$recipient" BACKUP_OUTPUT_DIR="$tmp/out" \
  "$here/backup-database.sh" 2>&1); then
  after=$(psql_source -A -t -c "select count(*) from public.drill_concurrent_writes")
  if [[ $out != *"$drill_password"* && $out != *"$encoded_password"* && $after -gt $before &&
    $(find "$tmp/out" -type f ! -name '*.dump.age' ! -name '*.manifest.json' | wc -l) == 0 ]]; then
    record PASS "encrypted backup during concurrent writes" "$step"
  else
    record FAIL "encrypted backup during concurrent writes" "$step"
  fi
else
  printf '%s\n' "$out" >&2
  die "backup failed"
fi
psql_source -c "select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'drill-writer'" >/dev/null
wait "$writer_pid" 2>/dev/null || true
writer_pid=""

manifests=("$tmp"/out/*.manifest.json)
manifest=${manifests[0]}
encrypted=("$tmp"/out/*.dump.age)
step=$(date +%s.%N)
if [[ $(head -c 21 "${encrypted[0]}") == age-encryption.org/v1 ]] && ! grep -q 'Synthetic Guest\|example\.invalid' "$tmp"/out/*; then
  record PASS "output is age-encrypted; no personal data in manifest" "$step"
else
  record FAIL "output is age-encrypted; no personal data in manifest" "$step"
fi

verify() { # verify MANIFEST URL
  RESTORE_DATABASE_URL="$2" BACKUP_AGE_IDENTITY_FILE="$tmp/identity.txt" "$here/verify-backup.sh" "$1" 2>&1
}

step=$(date +%s.%N)
target_url restored
restored_url=$url
if out=$(verify "$manifest" "$restored_url"); then
  summary=$(grep '^Verified:' <<<"$out")
  record PASS "restore and compare with manifest" "$step"
else
  printf '%s\n' "$out" >&2
  summary=""
  record FAIL "restore and compare with manifest" "$step"
fi

# RLS must actually behave after restore: a guest sees only their own booking; anon sees none.
step=$(date +%s.%N)
if seen=$(psql -X -q -A -t -v ON_ERROR_STOP=1 "$restored_url" 2>&1 <<'SQL'
begin;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000003', true) \g /dev/null
set local role authenticated;
select string_agg(reference, ',') from public.bookings;
reset role;
set local role anon;
do $$ begin
  perform 1 from public.bookings;
  if found then raise exception 'anon can read bookings'; end if;
exception when insufficient_privilege then null;
end $$;
rollback;
SQL
) && [[ $seen == DRILL-3 ]]; then
  record PASS "row-level security still enforced after restore" "$step"
else
  printf '%s\n' "$seen" >&2
  record FAIL "row-level security still enforced after restore" "$step"
fi

# expect_refusal NAME EXPECTED_TEXT MANIFEST URL
expect_refusal() {
  local t out
  t=$(date +%s.%N)
  if out=$(verify "$3" "$4"); then
    record FAIL "$1" "$t"
  elif [[ $out == *"$2"* ]]; then
    record PASS "$1" "$t"
  else
    printf '%s\n' "$out" >&2
    record FAIL "$1" "$t"
  fi
}

# copy_backup NAME: a private copy of the backup to damage.
copy_backup() {
  mkdir -p "$tmp/$1"
  cp "$manifest" "${encrypted[0]}" "$tmp/$1/"
  copy_manifest="$tmp/$1/$(basename "$manifest")"
  copy_file="$tmp/$1/$(basename "${encrypted[0]}")"
}

flip_byte() {
  F="$1" node -e 'const fs=require("fs"),f=process.env.F,b=fs.readFileSync(f);b[b.length>>1]^=0xff;fs.writeFileSync(f,b)'
}
set_json() { # set_json FILE JS_STATEMENT
  F="$1" node -e "const fs=require('fs'),f=process.env.F,m=JSON.parse(fs.readFileSync(f));$2;fs.writeFileSync(f,JSON.stringify(m))"
}

copy_backup corrupt
flip_byte "$copy_file"
target_url corrupt
expect_refusal "corrupted encrypted file is rejected (checksum)" "checksum mismatch" "$copy_manifest" "$url"

set_json "$copy_manifest" "m.sha256='$(sha256_of "$copy_file")'"
expect_refusal "corrupted file with matching checksum fails decryption" "decryption failed" "$copy_manifest" "$url"

copy_backup rows
set_json "$copy_manifest" "m.stats.tables['public.bookings']+=1"
target_url rows
expect_refusal "tampered row count is detected" "rows in public.bookings: expected 21, restored 20" "$copy_manifest" "$url"

copy_backup grants
set_json "$copy_manifest" "m.stats.grantsDigest='0'"
target_url grants
expect_refusal "altered grants are detected" "grantsDigest: expected 0" "$copy_manifest" "$url"

expect_refusal "non-empty target is refused" "already has tables in the public schema" "$manifest" "$restored_url"
expect_refusal "remote host is refused" "refusing to restore to a remote host" "$manifest" \
  "postgresql://nobody:unused@db.example.invalid:5432/postgres"
expect_refusal "remote host hidden in ?host= is refused" "refusing to restore to a remote host" "$manifest" \
  "postgresql://nobody@localhost/postgres?host=db.example.invalid"

echo
echo "Restore drill (synthetic data only)"
printf '  %s\n' "${results[@]}"
[[ -z $summary ]] || echo "  $summary"
if ((failures > 0)); then
  echo "DRILL FAIL: $failures check(s) failed in $(elapsed "$start")"
  exit 1
fi
echo "DRILL PASS: ${#results[@]} checks in $(elapsed "$start")"
