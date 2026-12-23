#!/usr/bin/env bash
# Encrypted, restorable database backup.
#
#   BACKUP_DATABASE_URL    postgres:// URL of the database to back up (percent-encode the password)
#   BACKUP_AGE_RECIPIENT   age PUBLIC key (age1...). Required: there is no unencrypted mode.
#   BACKUP_OUTPUT_DIR      where <name>.dump.age and <name>.manifest.json are written
#   PG_BIN                 optional directory holding pg_dump/psql
#
# verify-backup.sh sources this file for the shared functions below.
set -euo pipefail

BACKUP_SCHEMAS=(public auth storage supabase_migrations)

die() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

use_pg_bin() {
  local dir="${PG_BIN:-}"
  if [[ -z $dir ]]; then
    dir=$(find /usr/lib/postgresql -maxdepth 2 -name bin 2>/dev/null | sort -V | tail -n 1 || true)
  fi
  if [[ -n $dir ]]; then PATH="$dir:$PATH"; export PATH; fi
}

require_tools() {
  local tool
  for tool in "$@"; do
    command -v "$tool" >/dev/null 2>&1 || die "required tool not found: $tool"
  done
}

# parse_pg_url VARNAME PASSFILE
# Turns the URL held in $VARNAME into PG* environment variables and a password file, so that
# neither the URL nor the password ever appears in a process argument list. Never prints them.
parse_pg_url() {
  local var=$1 passfile=$2 parsed line name
  # Remove inherited libpq settings that could silently redirect the connection (e.g. PGHOSTADDR).
  while IFS= read -r name; do
    case $name in PGSSLROOTCERT | PGCONNECT_TIMEOUT) ;; *) unset "$name" ;; esac
  done < <(compgen -e | grep -E '^PG[A-Z]' || true)

  parsed=$(PARSE_URL="${!var:-}" PARSE_PASSFILE="$passfile" node -e '
    const fs = require("fs");
    const fail = m => { process.stderr.write("ERROR: " + m + "\n"); process.exit(1); };
    const url = process.env.PARSE_URL;
    const match = /^postgres(?:ql)?:\/\/([^\/?#]*)(\/[^?#]*)?(?:\?([^#]*))?$/.exec(url);
    if (!match) fail("database URL is not a postgres:// URL (percent-encode special characters in the password)");
    const [, authority, path = "", query = ""] = match;
    const dec = s => { try { return decodeURIComponent(s); } catch { return fail("database URL has bad percent-encoding"); } };
    const at = authority.lastIndexOf("@");
    const userinfo = at >= 0 ? authority.slice(0, at) : "";
    const hostport = authority.slice(at + 1);
    const colon = userinfo.indexOf(":");
    const out = {};
    let password = colon >= 0 ? dec(userinfo.slice(colon + 1)) : "";
    out.PGUSER = dec(colon >= 0 ? userinfo.slice(0, colon) : userinfo);
    const hp = /^(\[[^\]]*\]|[^:\[\]]*)(?::(\d+))?$/.exec(hostport);
    if (!hp) fail("database URL has an unsupported host or port");
    out.PGHOST = dec(hp[1].replace(/^\[|\]$/g, ""));
    out.PGPORT = hp[2] || "";
    out.PGDATABASE = dec(path.slice(1));
    const allowed = { host: "PGHOST", port: "PGPORT", user: "PGUSER", dbname: "PGDATABASE", sslmode: "PGSSLMODE",
      sslrootcert: "PGSSLROOTCERT", connect_timeout: "PGCONNECT_TIMEOUT" };
    for (const pair of query.split("&").filter(Boolean)) {
      const eq = pair.indexOf("=");
      const key = dec(pair.slice(0, eq));
      const value = dec(pair.slice(eq + 1));
      if (key === "password") password = value;
      else if (Object.hasOwn(allowed, key)) out[allowed[key]] = value;
      else fail("database URL has an unsupported query parameter");
    }
    if (!out.PGDATABASE) fail("database URL must name a database");
    if (/=|:\/\//.test(out.PGDATABASE)) fail("database name is not allowed");
    if (out.PGHOST.includes(",")) fail("multiple hosts are not supported");
    if (Object.values(out).concat(password).some(v => /[\r\n\0]/.test(v))) fail("database URL contains control characters");
    if (password) {
      fs.writeFileSync(process.env.PARSE_PASSFILE, "*:*:*:*:" + password.replace(/[\\:]/g, "\\$&") + "\n", { mode: 0o600 });
      out.PGPASSFILE = process.env.PARSE_PASSFILE;
    }
    for (const [k, v] of Object.entries(out)) if (v) process.stdout.write(k + "=" + v + "\n");
  ') || die "could not read $var"
  while IFS= read -r line; do
    export "${line?}"
  done <<<"$parsed"
}

# One statement returning, as a single line of JSON, everything a restore must reproduce.
# Contains object and role names and row counts only - never row contents.
stats_sql() {
  cat <<'SQL'
with s as (
  select oid, nspname, nspowner, nspacl from pg_namespace
  where nspname in ('public', 'auth', 'storage', 'supabase_migrations')
),
ext as (select classid, objid from pg_depend where deptype = 'e'),
rels as (
  select c.*, format('%I.%I', s.nspname, c.relname) as fq
  from pg_class c join s on s.oid = c.relnamespace
  where c.relkind in ('r', 'p', 'v', 'm', 'S', 'f')
    and not exists (select 1 from ext where ext.classid = 'pg_class'::regclass and ext.objid = c.oid)
),
funcs as (
  select p.*, format('%I.%I(%s)', s.nspname, p.proname, pg_get_function_identity_arguments(p.oid)) as fq
  from pg_proc p join s on s.oid = p.pronamespace
  where not exists (select 1 from ext where ext.classid = 'pg_proc'::regclass and ext.objid = p.oid)
),
acls as (
  select r.fq, a.grantor, a.grantee, a.privilege_type, a.is_grantable
  from rels r, aclexplode(coalesce(r.relacl,
    acldefault(case when r.relkind = 'S' then 's'::"char" else 'r'::"char" end, r.relowner))) a
  union all
  select r.fq || '.' || quote_ident(t.attname), a.grantor, a.grantee, a.privilege_type, a.is_grantable
  from rels r join pg_attribute t on t.attrelid = r.oid and t.attacl is not null, aclexplode(t.attacl) a
  union all
  select f.fq, a.grantor, a.grantee, a.privilege_type, a.is_grantable
  from funcs f, aclexplode(coalesce(f.proacl, acldefault('f', f.proowner))) a
),
grant_items as (
  select fq || '|' || case when grantee = 0 then 'PUBLIC' else pg_get_userbyid(grantee)::text end
    || '|' || privilege_type || '|' || is_grantable::text as item
  from acls
),
owner_items as (
  select fq || '|' || pg_get_userbyid(relowner)::text as item from rels
  union all select fq || '|' || pg_get_userbyid(proowner)::text from funcs
),
pols as (
  select r.fq || '|' || p.polname || '|' || p.polcmd::text || '|' || p.polpermissive::text || '|' ||
    coalesce((select string_agg(case when x = 0 then 'PUBLIC' else pg_get_userbyid(x)::text end, ',' order by 1)
              from unnest(p.polroles) x), '') as item
  from pg_policy p join rels r on r.oid = p.polrelid
),
role_ids as (
  select relowner as id from rels
  union select proowner from funcs
  union select nspowner from s
  union select grantor from acls
  union select grantee from acls
  union select a.grantee from s, aclexplode(s.nspacl) a
  union select defaclrole from pg_default_acl where defaclnamespace in (select oid from s)
  union select a.grantee from pg_default_acl d, aclexplode(d.defaclacl) a where d.defaclnamespace in (select oid from s)
  union select x from pg_policy p join rels r on r.oid = p.polrelid, unnest(p.polroles) x
)
select jsonb_build_object(
  'serverVersion', current_setting('server_version'),
  'serverMajor', current_setting('server_version_num')::int / 10000,
  'schemas', (select coalesce(jsonb_agg(nspname order by nspname), '[]') from s),
  'stats', jsonb_build_object(
    'tables', (select coalesce(jsonb_object_agg(fq,
        ((xpath('/row/n/text()', query_to_xml('select count(*) as n from ' || fq, false, true, '')))[1]::text)::bigint
      ), '{}') from rels where relkind in ('r', 'p')),
    'policies', (select count(*) from pols),
    'policiesDigest', (select md5(coalesce(string_agg(item, E'\n' order by item collate "C"), '')) from pols),
    'rlsTables', (select count(*) from rels where relrowsecurity),
    'triggers', (select count(*) from pg_trigger t join rels r on r.oid = t.tgrelid where not t.tgisinternal),
    'functions', (select count(*) from funcs),
    'grants', (select count(*) from grant_items),
    'grantsDigest', (select md5(coalesce(string_agg(item, E'\n' order by item collate "C"), '')) from grant_items),
    'ownersDigest', (select md5(coalesce(string_agg(item, E'\n' order by item collate "C"), '')) from owner_items)
  ),
  'roles', (select coalesce(jsonb_agg(jsonb_build_object('name', rolname, 'bypassrls', rolbypassrls, 'inherit', rolinherit)
      order by rolname), '[]') from pg_roles where oid in (select id from role_ids) and rolname !~ '^pg_'),
  'extensions', (select coalesce(jsonb_agg(jsonb_build_object('name', extname, 'schema', nspname) order by extname), '[]')
      from pg_extension e join pg_namespace n on n.oid = e.extnamespace
      where extname not in ('plpgsql', 'pg_cron', 'pg_net', 'supabase_vault'))
)::text
SQL
}

sha256_of() { sha256sum "$1" | cut -d' ' -f1; }

client_major() { "$1" --version | sed -E 's/^[^0-9]*([0-9]+).*/\1/'; }

backup_main() {
  umask 077
  [[ -n ${BACKUP_DATABASE_URL:-} ]] || die "BACKUP_DATABASE_URL is not set"
  [[ -n ${BACKUP_AGE_RECIPIENT:-} ]] || die "BACKUP_AGE_RECIPIENT is not set; refusing to make an unencrypted backup"
  [[ $BACKUP_AGE_RECIPIENT == age1* ]] || die "BACKUP_AGE_RECIPIENT must be an age PUBLIC key starting with age1"
  [[ -n ${BACKUP_OUTPUT_DIR:-} ]] || die "BACKUP_OUTPUT_DIR is not set"

  use_pg_bin
  require_tools node psql pg_dump age sha256sum

  work=$(mktemp -d)
  partial="" final="" manifest="" done_ok=0
  SNAP_PID_SAVED=""
  # shellcheck disable=SC2317,SC2329  # invoked through trap
  cleanup() {
    [[ -z $SNAP_PID_SAVED ]] || kill "$SNAP_PID_SAVED" 2>/dev/null || true
    [[ -z $partial ]] || rm -f "$partial"
    if [[ $done_ok != 1 ]]; then
      [[ -z $final ]] || rm -f "$final"
      [[ -z $manifest ]] || rm -f "$manifest" "$manifest.partial"
    fi
    rm -rf "$work"
  }
  trap cleanup EXIT
  trap 'exit 130' INT TERM

  parse_pg_url BACKUP_DATABASE_URL "$work/pgpass"
  [[ ${PGPORT:-} != 6543 ]] || die "port 6543 is a transaction pooler and cannot hold a snapshot; use a session connection (5432)"
  case ${PGHOST:-} in "" | localhost | 127.0.0.1 | /*) ;; *) export PGSSLMODE="${PGSSLMODE:-require}" ;; esac
  export PGAPPNAME=hamlet-backup

  local server_major dump_major
  server_major=$(psql -X -A -t -v ON_ERROR_STOP=1 -c "select current_setting('server_version_num')::int / 10000") \
    || die "cannot connect to the database"
  dump_major=$(client_major pg_dump)
  ((dump_major >= server_major)) \
    || die "pg_dump $dump_major is older than the server ($server_major); install PostgreSQL $server_major client tools and set PG_BIN"

  mkdir -p "$BACKUP_OUTPUT_DIR"
  local stamp base
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  base="$BACKUP_OUTPUT_DIR/hamlet-db-$stamp"
  [[ ! -e $base.dump.age && ! -e $base.manifest.json ]] || die "a backup with this timestamp already exists"
  final="$base.dump.age" manifest="$base.manifest.json" partial="$base.dump.age.partial"

  # Hold one read-only transaction open: its snapshot is used for both the row counts and pg_dump.
  coproc SNAP { psql -X -q -A -t -v ON_ERROR_STOP=1; }
  SNAP_PID_SAVED=$SNAP_PID
  local snap_in=${SNAP[1]} snap_out=${SNAP[0]} line snapshot stats
  {
    echo "set search_path = pg_catalog;"
    echo "set row_security = off;" # fail loudly rather than count only the rows a policy allows
    echo "set statement_timeout = 0;"
    echo "set idle_in_transaction_session_timeout = 0;"
    echo "begin isolation level repeatable read read only;"
    echo "select pg_export_snapshot();"
    stats_sql
    echo ";"
  } >&"$snap_in"
  IFS= read -r -t 120 snapshot <&"$snap_out" || die "could not export a database snapshot"
  IFS= read -r -t 900 stats <&"$snap_out" || die "could not count rows in the snapshot"

  local schema_args=() schema
  for schema in "${BACKUP_SCHEMAS[@]}"; do
    if [[ $(STATS="$stats" WANT="$schema" node -p 'JSON.parse(process.env.STATS).schemas.includes(process.env.WANT)') == true ]]; then
      schema_args+=("--schema=$schema")
    fi
  done
  ((${#schema_args[@]} > 0)) || die "none of the expected schemas exist"

  pg_dump --format=custom --snapshot="$snapshot" --no-publications --no-subscriptions "${schema_args[@]}" \
    | age --encrypt --recipient "$BACKUP_AGE_RECIPIENT" --output "$partial" \
    || die "dump or encryption failed"

  echo "commit;" >&"$snap_in"
  echo '\q' >&"$snap_in"
  line=$SNAP_PID_SAVED
  SNAP_PID_SAVED=""
  wait "$line" 2>/dev/null || true

  [[ -s $partial ]] || die "encrypted output is empty"
  mv "$partial" "$final"
  partial=""

  STATS="$stats" FILE="$(basename "$final")" SHA="$(sha256_of "$final")" BYTES="$(stat -c %s "$final")" \
    DUMP_MAJOR="$dump_major" node -e '
    const { STATS, FILE, SHA, BYTES, DUMP_MAJOR } = process.env;
    process.stdout.write(JSON.stringify({ format: 1, createdAt: new Date().toISOString(), file: FILE, sha256: SHA,
      bytes: Number(BYTES), pgDumpMajor: Number(DUMP_MAJOR), ...JSON.parse(STATS) }, null, 2) + "\n");
  ' >"$manifest.partial"
  mv "$manifest.partial" "$manifest"
  done_ok=1
  # Deliberately no row counts here: CI logs of a public repository are public.
  printf 'Backup complete: %s\nManifest: %s\n' "$final" "$manifest"
}

if [[ ${BASH_SOURCE[0]} == "$0" ]]; then
  backup_main "$@"
fi
