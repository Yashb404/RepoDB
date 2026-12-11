#!/usr/bin/env bash
set -euo pipefail

RUNS="${RUNS:-10}"
PORT="${PORT:-55432}"
IMAGE="postgres:17"

echo "Docker Postgres cold-start benchmark ($RUNS runs, image=$IMAGE, already pulled)"
echo "Date: $(date -Iseconds)"

times=()
for i in $(seq 1 "$RUNS"); do
  start_ns=$(date +%s%N)
  cid=$(docker run -d --rm -e POSTGRES_PASSWORD=bench -p "${PORT}:5432" "$IMAGE")
  until docker exec "$cid" pg_isready -U postgres -q 2>/dev/null; do
    sleep 0.1
  done
  until docker exec -e PGPASSWORD=bench "$cid" psql -U postgres -c 'select 1' >/dev/null 2>&1; do
    sleep 0.05
  done
  end_ns=$(date +%s%N)
  elapsed_ms=$(( (end_ns - start_ns) / 1000000 ))
  times+=("$elapsed_ms")
  echo "Run $i: ${elapsed_ms} ms"
  docker stop "$cid" >/dev/null
done

printf '%s\n' "${times[@]}" | sort -n | awk '
  { a[NR] = $1 }
  END {
    p50 = a[int((NR * 50 + 99) / 100)]
    p90 = a[int((NR * 90 + 99) / 100)]
    printf "\nSummary: runs=%d  median=%d ms  p90=%d ms\n", NR, p50, p90
  }
'
