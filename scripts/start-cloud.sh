#!/bin/sh
set -eu
cd /app
mkdir -p data
for source in seed-data/*.txt; do
    target="data/$(basename "$source")"
    if [ ! -e "$target" ]; then cp "$source" "$target"; fi
done
exec java -Duser.timezone=Asia/Kuala_Lumpur -cp out campuspulse.server.WebMain "${PORT:-8080}"
