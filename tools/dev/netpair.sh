#!/bin/bash
# Two real headless browsers, one hosting and one joining, over the real meeting servers. From the repo root,
# with tools/dev/serve.py 8177 running:  tools/dev/netpair.sh <label> "<host query>" "<join query>" [base url]
# e.g. tools/dev/netpair.sh overlap meetonly=emqx,tracker meetonly=tracker,peerjs   (rehearses an outage)
S=${TMPDIR:-/tmp}
L=$1; U=${4:-http://127.0.0.1:8177/}; P=$((9400 + RANDOM % 400))
CODE=$(python3 -c "import random;print(''.join(random.choice('ABCDEFGHJKLMNPQRSTUVWXYZ23456789') for _ in range(5)))")
(python3 tools/dev/cdp.py "$U?host=$CODE&players=2&netdebug=1&$2" --port $P wait:34 > $S/h_$L.log 2>&1 &)
python3 -c "import time; time.sleep(7)"
python3 tools/dev/cdp.py "$U?room=$CODE&autojoin=1&netdebug=1&$3" --port $((P+1)) wait:20 "eval:document.querySelector('#lStatus')?.textContent" > $S/j_$L.log 2>&1
python3 -c "import time; time.sleep(9)"
echo "[$L] host opened: $(grep -oE '\[net\] [a-z0-9]+ open' $S/h_$L.log | awk '{print $2}' | sort -u | tr '\n' ' ')| join opened: $(grep -oE '\[net\] [a-z0-9]+ open' $S/j_$L.log | awk '{print $2}' | sort -u | tr '\n' ' ')| host link: $(grep -c 'channel u open' $S/h_$L.log) join connected: $(grep -c 'connection connected' $S/j_$L.log) | $(grep 'eval ->' $S/j_$L.log | cut -c1-90) | exceptions: $(grep -c EXCEPTION $S/h_$L.log $S/j_$L.log | tr '\n' ' ')"
