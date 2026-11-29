#!/bin/bash
# Releases on the server, so a deploy can always be undone (run on the server, in gemphi/puikit/app):
#   bash deploy/release.sh keep v0.5.0    after a deploy: keep what is live now as that release
#   bash deploy/release.sh back [v0.4.0]  bring back a release (the one before the current, unless named)
#   bash deploy/release.sh list           the releases kept, the current one marked
# A release is the sites (dist-all, nginx.conf among them), the compose file, the settings (.env, kept unreadable to
# others) and the images of deploy/release.tsv, tagged with its name. People's data (the database, Phiora's volume)
# is never part of one and never touched. Before bringing one back, what is live is kept as live-<time>, so a
# rollback can be undone the same way. Nothing is deleted: what is replaced moves into that live-<time>.
set -euo pipefail
APP=${PHI_APP_DIR:-/home/ubuntu/gemphi/puikit/app}
KEPT=${PHI_RELEASES:-/home/ubuntu/releases}
DOCKER=${DOCKER:-docker}
LIST="$(dirname "$0")/release.tsv"
images() { grep -v '^#' "$LIST" | grep -v '^\s*$'; }
compose() { (cd "$APP" && $DOCKER compose "$@"); }

# Keep what is live under a name: the sites, compose file, settings, and the images tagged with it.
keep() {
  local name=$1 to="$KEPT/$1"
  [ -e "$to" ] && { echo "a release named $name is kept already: $to" >&2; exit 1; }
  mkdir -p "$to"
  cp -a "$APP/dist-all" "$to/dist-all"
  cp -a "$APP/docker-compose.yml" "$to/docker-compose.yml"
  install -m 600 "$APP/.env" "$to/env"
  images | while IFS=$'\t' read -r image service; do $DOCKER tag "$image:latest" "$image:$name"; done
}

# The release before the current one in the history, or nothing.
before() { local now; now=$(cat "$KEPT/current" 2>/dev/null || true); awk -v c="$now" '$0 == c { print p; exit } { p = $0 }' "$KEPT/history" 2>/dev/null; }

# Put a kept release's sites in place one by one (each gone only while it is copied); the old ones move to `aside`.
sites() {
  local from=$1 aside=$2 name
  mkdir -p "$aside"
  for name in $( (ls -A "$APP/dist-all"; ls -A "$from") | sort -u); do
    [ "$name" = nginx.conf ] && continue
    [ -e "$APP/dist-all/$name" ] && mv "$APP/dist-all/$name" "$aside/$name"
    [ -e "$from/$name" ] && cp -a "$from/$name" "$APP/dist-all/$name"
  done
  # nginx.conf is mounted into the web server as a file: written in place, then reloaded; where the server still
  # reads an older copy of it (the file was replaced, not written), the web server is made again so it reads this one.
  if ! cmp -s "$from/nginx.conf" "$APP/dist-all/nginx.conf"; then
    cat "$from/nginx.conf" > "$APP/dist-all/nginx.conf"
    compose exec -T web nginx -t
    compose exec -T web nginx -s reload
    if ! compose exec -T web cat /etc/nginx/conf.d/default.conf | cmp -s - "$APP/dist-all/nginx.conf"; then compose up -d --force-recreate web; fi
  fi
}

# Bring a release back: the live state kept first, then sites, compose file, settings and images; the services
# brought up on them in order, each waited for where it says how it is.
back() {
  local name=${1:-$(before)} live
  [ -n "$name" ] || { echo "no release before $(cat "$KEPT/current" 2>/dev/null || echo 'the current one') to go back to" >&2; exit 1; }
  [ -d "$KEPT/$name" ] || { echo "no release named $name in $KEPT" >&2; exit 1; }
  live="live-$(date -u +%Y%m%d%H%M%S)"
  mkdir -p "$KEPT/$live/dist-all"
  cp -a "$APP/dist-all/nginx.conf" "$KEPT/$live/dist-all/nginx.conf"
  cp -a "$APP/docker-compose.yml" "$KEPT/$live/docker-compose.yml"
  install -m 600 "$APP/.env" "$KEPT/$live/env"
  images | while IFS=$'\t' read -r image service; do $DOCKER tag "$image:latest" "$image:$live"; done
  echo "what was live is kept as $live"
  sites "$KEPT/$name/dist-all" "$KEPT/$live/dist-all"
  cp "$KEPT/$name/docker-compose.yml" "$APP/docker-compose.yml"
  cat "$KEPT/$name/env" > "$APP/.env"
  images | while IFS=$'\t' read -r image service; do
    $DOCKER tag "$image:$name" "$image:latest"
    compose up -d --no-build --force-recreate "$service" < /dev/null
    for _ in $(seq 1 40); do
      state=$($DOCKER inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$(compose ps -q "$service" < /dev/null)" < /dev/null)
      case "$state" in healthy|running) break ;; esac
      sleep 3
    done
    echo "$service: $state"
  done
  echo "$name" > "$KEPT/current"
  echo "back on $name (undo: bash deploy/release.sh back $live)"
}

list() {
  local now; now=$(cat "$KEPT/current" 2>/dev/null || true)
  [ -f "$KEPT/history" ] && while read -r name; do [ "$name" = "$now" ] && echo "* $name (live)" || echo "  $name"; done < "$KEPT/history"
  ls -d "$KEPT"/live-* 2>/dev/null | sed "s|$KEPT/|  kept before a rollback: |" || true
  echo "all kept: $(du -sh "$KEPT" 2>/dev/null | cut -f1)"
}

case "${1:-}" in
  keep) [ -n "${2:-}" ] || { echo "name the release: keep v0.5.0" >&2; exit 1; }; mkdir -p "$KEPT"; keep "$2"; echo "$2" >> "$KEPT/history"; echo "$2" > "$KEPT/current"; echo "kept $2 in $KEPT/$2 ($(du -sh "$KEPT/$2" | cut -f1))" ;;
  back) back "${2:-}" ;;
  list) list ;;
  *) sed -n '2,5p' "$0" | sed 's/^# //'; exit 1 ;;
esac
