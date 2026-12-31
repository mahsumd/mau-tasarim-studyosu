#!/bin/bash
# :3300'de Workers taklidini taze verilerle (yeniden) başlatır
for p in $(pgrep -f "devshim.mjs"); do tr '\0' '\n' < /proc/$p/environ 2>/dev/null | grep -q '^PORT=3300$' && kill $p; done; sleep 1
rm -rf ${D:-/tmp/cfS} && mkdir -p ${D:-/tmp/cfS}
cd /home/claude/mau && (PORT=3300 DATA_DIR=${D:-/tmp/cfS} ADMIN_EMAIL=admin@test.com ADMIN_PASSWORD=Admin12345 FAKE_AI=${FAKE_AI:-1} nohup node --disable-warning=ExperimentalWarning tools/devshim.mjs > ${D:-/tmp/cfS}.log 2>&1 &)
for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:3300/api/me && break; sleep 0.3; done
curl -s -o /dev/null -w "sunucu %{http_code}\n" http://localhost:3300/api/me
