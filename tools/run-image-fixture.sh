#!/usr/bin/env bash
# Only ephemeral docker run fixtures; never use with the live Compose service.
set -Eeuo pipefail
name="txt-reader-qa-$$-$RANDOM"
seconds=${TXT_READER_IMAGE_FIXTURE_TIMEOUT_SECONDS:-180}
[[ $seconds =~ ^[1-9][0-9]{0,3}$ ]] && ((seconds >= 1 && seconds <= 3600)) || { echo 'Invalid fixture timeout (1..3600s)' >&2; exit 2; }
report(){
  if [[ -n ${TXT_READER_IMAGE_FIXTURE_REPORT:-} ]]; then
    printf '%s\t%s\t%s\n' "$(date -Is)" "$name" "$1" >> "$TXT_READER_IMAGE_FIXTURE_REPORT"
  fi
}
cleanup(){
  local rc=$?; trap - EXIT
  set +e
  # A killed Docker CLI does not guarantee the container stopped. Clean only our name.
  if ((rc!=0)); then
    echo "Image fixture failed (exit=$rc, name=$name). Removing ephemeral test container." >&2
    if ! timeout --kill-after=5s 20s docker rm -f "$name" >/dev/null 2>&1; then
      echo "Fixture cleanup could not be confirmed; inspect docker ps -a --filter name=$name" >&2
    fi
  fi
  report "exit=$rc" || true
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
report running
printf 'Image fixture: %s (deadline %ss)\n' "$name" "$seconds"
timeout --kill-after=5s "${seconds}s" docker run --name "$name" "$@"
