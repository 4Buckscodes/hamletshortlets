#!/usr/bin/env bash
# Restore an encrypted backup into an empty database and prove it matches its manifest.
#
#   verify-backup.sh <backup.manifest.json>     (the .dump.age file must sit beside it)
#
#   BACKUP_AGE_IDENTITY_FILE   file holding the age PRIVATE key
#   RESTORE_DATABASE_URL       empty database, local unless RESTORE_ALLOW_REMOTE_HOST equals its host
#
# For vanilla PostgreSQL. A real Supabase project already has auth/storage schemas and needs the
# manual procedure in docs/resilience/BACKUP_AND_RESTORE.md.
# Single-quoted node programs are deliberate.
# shellcheck disable=SC2016

set -euo pipefail

# shellcheck source=scripts/resilience/backup-database.sh
source "$(dirname "${BASH_SOURCE[0]}")/backup-database.sh"

# pg_restore errors that are expected, matched as whole lines. Anything else fails the check.
KNOWN_RESTORE_ERRORS=(
  # Every PostgreSQL database already has a public schema; the dump also tries to create it.
  'pg_restore: error: could not execute query: ERROR:  schema "public" already exists'
)

manifest_get() { MANIFEST="$manifest" KEY="$1" node -p '
  const m = JSON.parse(require("fs").readFileSync(process.env.MANIFEST, "utf8"));
  const v = m[process.env.KEY]; if (v === undefined) process.exit(1); v'; }

verify_main() {
  umask 077
  manifest=${1:-}
  [[ -n $manifest && -f $manifest ]] || die "usage: verify-backup.sh <backup.manifest.json>"
  [[ -n ${RESTORE_DATABASE_URL:-} ]] || die "RESTORE_DATABASE_URL is not set"

  use_pg_bin
  require_tools node psql pg_restore age sha256sum

  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  trap 'exit 130' INT TERM

  # Safety first: decide whether we may touch this target before doing anything else.
  parse_pg_url RESTORE_DATABASE_URL "$work/pgpass"
  case ${PGHOST:-} in
    "" | localhost | 127.0.0.1 | /*) ;;
    *)
      [[ ${RESTORE_ALLOW_REMOTE_HOST:-} == "$PGHOST" ]] \
        || die "refusing to restore to a remote host (set RESTORE_ALLOW_REMOTE_HOST to exactly that hostname if intended)"
      export PGSSLMODE="${PGSSLMODE:-require}"
      ;;
  esac

  [[ -n ${BACKUP_AGE_IDENTITY_FILE:-} && -r $BACKUP_AGE_IDENTITY_FILE ]] || die "BACKUP_AGE_IDENTITY_FILE is not set or unreadable"

  local file encrypted expected
  file=$(manifest_get file) || die "manifest is missing 'file'"
  [[ $file == "$(basename "$file")" ]] || die "manifest file name must not contain a path"
  encrypted="$(dirname "$manifest")/$file"
  [[ -f $encrypted ]] || die "encrypted backup file not found beside the manifest"
  expected=$(manifest_get sha256) || die "manifest is missing 'sha256'"
  [[ $(sha256_of "$encrypted") == "$expected" ]] || die "checksum mismatch: the encrypted file is corrupted or was altered"

  local existing target_major source_major dump_major
  existing=$(psql -X -A -t -v ON_ERROR_STOP=1 -c \
    "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'f')") \
    || die "cannot connect to the restore database"
  [[ $existing == 0 ]] || die "refusing to restore: the target database already has tables in the public schema"

  target_major=$(psql -X -A -t -c "select current_setting('server_version_num')::int / 10000")
  source_major=$(manifest_get serverMajor) || die "manifest is missing 'serverMajor'"
  dump_major=$(manifest_get pgDumpMajor) || die "manifest is missing 'pgDumpMajor'"
  ((target_major >= source_major)) || die "target server $target_major is older than the source ($source_major)"
  (($(client_major pg_restore) >= dump_major)) || die "pg_restore is older than the pg_dump that made this backup ($dump_major)"

  # Roles named by grants, ownership and policies (never superuser, never able to log in),
  # and any extensions the dumped objects may rely on.
  MANIFEST="$manifest" node -e '
    const m = JSON.parse(require("fs").readFileSync(process.env.MANIFEST, "utf8"));
    const id = s => "\"" + String(s).replace(/"/g, "\"\"") + "\"";
    const lit = s => "\x27" + String(s).replace(/\x27/g, "\x27\x27") + "\x27";
    for (const r of m.roles) {
      const create = `create role ${id(r.name)} nologin ${r.inherit ? "inherit" : "noinherit"} ${r.bypassrls ? "bypassrls" : "nobypassrls"}`;
      console.log(`select ${lit(create)} where not exists (select 1 from pg_roles where rolname = ${lit(r.name)}) \\gexec`);
    }
    for (const e of m.extensions) {
      const make = `create schema if not exists ${id(e.schema)}; create extension if not exists ${id(e.name)} with schema ${id(e.schema)}`;
      console.log(`select ${lit(make)} where exists (select 1 from pg_available_extensions where name = ${lit(e.name)}) \\gexec`);
    }
  ' >"$work/prepare.sql" || die "could not read roles from the manifest"
  psql -X -q -v ON_ERROR_STOP=1 -f "$work/prepare.sql" >/dev/null || die "could not prepare roles/extensions"

  # Decrypt straight into pg_restore: no plaintext dump is written to disk.
  local status=0
  { age --decrypt --identity "$BACKUP_AGE_IDENTITY_FILE" "$encrypted" 2>"$work/age.err" || echo failed >"$work/age.failed"; } \
    | { rc=0; LC_ALL=C pg_restore --dbname="$PGDATABASE" 2>"$work/restore.err" || rc=$?; cat >/dev/null; exit "$rc"; } \
    || status=$?
  if [[ -e $work/age.failed ]]; then
    cat "$work/age.err" >&2
    die "decryption failed (wrong key or damaged file)"
  fi

  local errors unknown="" line known ok
  errors=$(grep -E '^pg_restore: (error|fatal):' "$work/restore.err" || true)
  while IFS= read -r line; do
    [[ -n $line ]] || continue
    ok=0
    for known in "${KNOWN_RESTORE_ERRORS[@]}"; do [[ $line == "$known" ]] && ok=1; done
    ((ok)) || unknown+="$line"$'\n'
  done <<<"$errors"
  if [[ -n $unknown || ($status != 0 && -z $errors) ]]; then
    cat "$work/restore.err" >&2
    die "pg_restore failed with errors that are not on the known list (status $status)"
  fi

  { echo "set search_path = pg_catalog; set row_security = off;"; stats_sql; echo ";"; } >"$work/stats.sql"
  psql -X -q -A -t -v ON_ERROR_STOP=1 -f "$work/stats.sql" >"$work/restored.json" || die "could not inspect the restored database"

  MANIFEST="$manifest" RESTORED="$work/restored.json" node -e '
    const fs = require("fs");
    const want = JSON.parse(fs.readFileSync(process.env.MANIFEST, "utf8")).stats;
    const got = JSON.parse(fs.readFileSync(process.env.RESTORED, "utf8")).stats;
    const bad = [];
    const names = new Set([...Object.keys(want.tables), ...Object.keys(got.tables)]);
    for (const t of [...names].sort())
      if (want.tables[t] !== got.tables[t]) bad.push(`rows in ${t}: expected ${want.tables[t] ?? "no table"}, restored ${got.tables[t] ?? "no table"}`);
    for (const k of ["policies", "policiesDigest", "rlsTables", "triggers", "functions", "grants", "grantsDigest", "ownersDigest"])
      if (want[k] === undefined || want[k] !== got[k]) bad.push(`${k}: expected ${want[k]}, restored ${got[k]}`);
    if (bad.length) { console.error("MISMATCH:\n  " + bad.join("\n  ")); process.exit(1); }
    const rows = Object.values(got.tables).reduce((a, b) => a + b, 0);
    console.log(`Verified: ${names.size} tables, ${rows} rows, ${got.policies} policies, ${got.rlsTables} RLS tables, ` +
      `${got.functions} functions, ${got.triggers} triggers, ${got.grants} grants match the manifest.`);
  ' || die "restored database does not match the manifest"
}

verify_main "$@"
