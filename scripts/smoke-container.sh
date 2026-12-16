#!/usr/bin/env bash
# Starts the Docker image the way Magic Containers would and checks that it
# really works: it refuses to start without its required settings, then
# serves the health check, the editor with its pre-rendered start page, sample
# cards and the GitHub sign-in redirect, runs as an unprivileged user and
# keeps its database in /data.
#
#   scripts/smoke-container.sh <image>
set -euo pipefail

image=${1:?usage: scripts/smoke-container.sh <image>}
name=smoke-$$
port=${SMOKE_PORT:-3199}
base=http://127.0.0.1:$port

fail() { echo "FAIL: $*" >&2; docker logs "$name" >&2 2>/dev/null || true; exit 1; }
cleanup() { docker rm -f "$name" >/dev/null 2>&1 || true; docker volume rm -f "$name-data" >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "-- refuses to start without its required settings"
if out=$(docker run --rm "$image" 2>&1); then fail "started without SECRET_KEY"; fi
grep -q "SECRET_KEY is not set" <<<"$out" || fail "unexpected startup error: $out"

echo "-- starts with settings and a volume"
docker run -d --name "$name" -p "127.0.0.1:$port:3000" -v "$name-data:/data" \
  -e BASE_URL="http://localhost:$port" -e GITHUB_CLIENT_ID=smoke -e GITHUB_CLIENT_SECRET=smoke \
  -e SECRET_KEY="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" "$image" >/dev/null
for _ in $(seq 1 60); do curl -sf "$base/healthz" >/dev/null && break; sleep 1; done
[ "$(curl -sf "$base/healthz")" = ok ] || fail "health check did not answer ok"

echo "-- serves the editor, a sample card and the sign-in redirect"
curl -sf "$base/" | grep -q '<div id="app">' || fail "start page is missing the editor"
curl -sf "$base/" | grep -q '<h1>' || fail "start page is not pre-rendered"
curl -sf -o /dev/null -w '%{content_type}' "$base/api/samples/repo-loc.svg" | grep -q image/svg+xml || fail "sample card is not an SVG"
location=$(curl -s -o /dev/null -w '%{redirect_url}' "$base/auth/login")
[[ $location == https://github.com/login/oauth/authorize?client_id=smoke* ]] || fail "sign-in redirect went to $location"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$base/c/doesnotexist.svg")" = 404 ] || fail "unknown card did not answer 404"

echo "-- runs as node and keeps its database in /data"
[ "$(docker exec "$name" id -un)" = node ] || fail "container does not run as node"
docker exec "$name" test -s /data/githubstats.db || fail "no database in /data"

echo "-- reports healthy to Docker"
for _ in $(seq 1 45); do
  [ "$(docker inspect -f '{{.State.Health.Status}}' "$name")" = healthy ] && { echo "all container checks passed"; exit 0; }
  sleep 2
done
fail "Docker health check never reported healthy"
