#!/usr/bin/env bash
# Uji pemulihan: cadangkan sumber, pulihkan ke database kosong, lalu bandingkan jumlah baris, rantai audit, dan hash PDF.
# Pemakaian: SOURCE_URL=... RESTORE_URL=... scripts/restore-drill.sh   (RESTORE_URL wajib menunjuk database kosong)
set -euo pipefail
umask 077
: "${SOURCE_URL:?}" "${RESTORE_URL:?}"
[ "$SOURCE_URL" != "$RESTORE_URL" ] || { echo "Sumber dan target tidak boleh sama." >&2; exit 1; }
[ "$(psql "$RESTORE_URL" -XAtc "select count(*) from pg_tables where schemaname='public'")" = 0 ] || { echo "Target pemulihan tidak kosong." >&2; exit 1; }
server=$(( $(psql "$RESTORE_URL" -XAtc "show server_version_num") / 10000 )); client=$(pg_dump --version | grep -oE '[0-9]+' | head -1)
[ "$client" = "$server" ] || { echo "pg_dump versi $client tidak sama dengan server versi $server. Pakai alat klien PostgreSQL $server." >&2; exit 1; }
dump=$(mktemp); trap 'rm -f "$dump"' EXIT
start=$(date +%s)
pg_dump "$SOURCE_URL" --format=custom --no-owner --no-privileges --file="$dump"
pg_restore --dbname="$RESTORE_URL" --single-transaction --exit-on-error --no-owner --no-privileges "$dump"
counts="select string_agg(tablename || '=' || (xpath('/row/c/text()', query_to_xml(format('select count(*) c from public.%I', tablename), false, true, '')))[1]::text, ',' order by tablename) from pg_tables where schemaname='public'"
[ "$(psql "$SOURCE_URL" -XAtc "$counts")" = "$(psql "$RESTORE_URL" -XAtc "$counts")" ] || { echo "GAGAL: jumlah baris berbeda." >&2; exit 1; }
[ -z "$(psql "$RESTORE_URL" -XAtc "select broken_at from verify_audit_chain()")" ] || { echo "GAGAL: rantai audit rusak." >&2; exit 1; }
[ "$(psql "$RESTORE_URL" -XAtc "select count(*) from certificate_documents d join certificates c on c.id=d.certificate_id where encode(sha256(d.content),'hex') is distinct from c.document_sha256")" = 0 ] || { echo "GAGAL: hash PDF tidak cocok." >&2; exit 1; }
echo "LULUS dalam $(( $(date +%s) - start )) detik. SHA-256 cadangan: $(sha256sum "$dump" | cut -d' ' -f1)"
