#!/bin/bash
# Two real headless browsers, one hosting and one joining. From the repo root, with tools/dev/serve.py 8177 running:
#   tools/dev/netpair.sh <label> "<host query>" "<join query>" [base url]
# e.g. tools/dev/netpair.sh overlap meetonly=emqx,tracker meetonly=tracker,peerjs   (rehearses an outage)
#      tools/dev/netpair.sh relay relay=ws://127.0.0.1:8790 relay=ws://127.0.0.1:8790   (with node tools/relay/local.mjs running)
#      tools/dev/netpair.sh blocked nortc=1 nortc=1   (no WebRTC: the meeting points carry the game)
S="${TMPDIR:-/tmp}"
L="$1"; U="${4:-http://127.0.0.1:8177/}"; P=$((9400 + RANDOM % 400))
CODE=$(python3 -c "import random;print(''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(5)))")
(python3 tools/dev/cdp.py "$U?host=$CODE&players=2&netdebug=1&$2" --port "$P" wait:40 > "$S/h_$L.log" 2>&1 &)
python3 -c "import time; time.sleep(7)"
python3 tools/dev/cdp.py "$U?room=$CODE&autojoin=1&netdebug=1&$3" --port "$((P+1))" wait:14 "eval:document.querySelector('#lStatus')?.textContent" wait:12 "eval:JSON.stringify({running: !!document.querySelector('#hud') && getComputedStyle(document.querySelector('#lobby')).display === 'none'})" > "$S/j_$L.log" 2>&1
python3 -c "import time; time.sleep(12)"
echo "[$L] meeting points open: host $(grep -oE '\[net\] [a-z0-9]+ open' "$S/h_$L.log" | awk '{print $2}' | sort -u | tr '\n' ' ')/ join $(grep -oE '\[net\] [a-z0-9]+ open' "$S/j_$L.log" | awk '{print $2}' | sort -u | tr '\n' ' ')"
echo "[$L] host links: $(grep -oE 'link open via [a-z]+|path now [a-z]+' "$S/h_$L.log" | tr '\n' ',') | join: $(grep -oE 'joined via [a-z]+|path now [a-z]+|relay > [a-z]+' "$S/j_$L.log" | sort | uniq -c | tr -s ' ' | tr '\n' ',')"
echo "[$L] join status: $(grep 'eval ->' "$S/j_$L.log" | cut -c1-260)"
echo "[$L] exceptions: $(grep -c -i 'EXCEPTION' "$S/h_$L.log" "$S/j_$L.log" | tr '\n' ' ')"
