#!/bin/sh
# Run from the Compose host. Only the public DB-IP dataset is fetched.
set -eu
cd "$(dirname "$0")/.."
umask 077
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
curl -fsS --max-time 30 https://db-ip.com/db/download/ip-to-city-lite > "$work/page"
url=$(grep -Eo 'https://download\.db-ip\.com/free/dbip-city-lite-[0-9]{4}-[0-9]{2}\.mmdb\.gz' "$work/page" | head -1)
sum=$(grep -Eo '[a-f0-9]{40}' "$work/page" | tail -1)
test -n "$url" && test -n "$sum" || exit 1
curl -fsS --max-time 240 "$url" > "$work/city.gz"
gzip -dc "$work/city.gz" > "$work/city.mmdb"
printf '%s  %s\n' "$sum" "$work/city.mmdb" | sha1sum -c -
docker compose exec -T game sh -ec '
  umask 077
  cat > /state/city.new
  mv /state/city.new /state/city.mmdb
' < "$work/city.mmdb"
