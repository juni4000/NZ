#!/usr/bin/env bash
# Deploy the search API to Hetzner. Caddy route (api.1bitclaw.com/bible/* -> :8811)
# is added separately, once.
set -euo pipefail
HOST=${HOST:-hetzner-cax21}
DIR=/root/bitclaw/bible-search
cd "$(dirname "$0")"
ssh "$HOST" "mkdir -p $DIR"
rsync -az server.py emb_ru.npy emb_en.npy verses_ru.json verses_en.json requirements.txt "$HOST:$DIR/"
rsync -az bible-search.service "$HOST:/etc/systemd/system/bible-search.service"
ssh "$HOST" "set -e; cd $DIR
  [ -x venv/bin/python ] || python3 -m venv venv
  venv/bin/pip install -q --upgrade pip
  venv/bin/pip install -q torch --index-url https://download.pytorch.org/whl/cpu
  venv/bin/pip install -q -r requirements.txt
  systemctl daemon-reload && systemctl enable -q bible-search && systemctl restart bible-search
  for i in \$(seq 1 90); do curl -sf 127.0.0.1:8811/health && exit 0; sleep 2; done
  journalctl -u bible-search -n 30 --no-pager; exit 1"
