#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Decides whether this fork needs a new desktop release and pins the inputs every later
# job uses: the official stable version and commit, this fork's commit, and the version
# and publication date of the new build.
set -euo pipefail

: "${UPSTREAM_REPOSITORY:?}" "${UPSTREAM_FEED:?}" "${GITHUB_OUTPUT:?}"

skip() {
	echo "::warning::$1"
	echo "build=false" >>"$GITHUB_OUTPUT"
	exit 0
}

if ! feed=$(curl -fsSL --retry 3 "$UPSTREAM_FEED"); then
	skip "Could not read the official update feed at ${UPSTREAM_FEED}"
fi
upstream_version=$(jq -er .build_version <<<"$feed")
version_pattern=${upstream_version//./\\.}
tags=$(git ls-remote --tags "https://github.com/${UPSTREAM_REPOSITORY}.git" |
	grep -E "refs/tags/fluxer-desktop-stable@${version_pattern}(\^\{\})?$" || true)
upstream_sha=$(awk '$2 ~ /\^\{\}$/ {print $1; exit}' <<<"$tags")
if [[ -z "$upstream_sha" ]]; then
	upstream_sha=$(awk 'NR == 1 {print $1}' <<<"$tags")
fi
if [[ -z "$upstream_sha" ]]; then
	skip "${UPSTREAM_REPOSITORY} ships ${upstream_version} but has no fluxer-desktop-stable@${upstream_version} tag yet"
fi

state_file=.github/fork/state.json
released_upstream=''
released_content=''
if [[ -f "$state_file" ]]; then
	released_upstream=$(jq -r '.upstream_version // ""' "$state_file")
	released_content=$(jq -r '.content_sha // ""' "$state_file")
fi
checkout_sha=$(git rev-parse HEAD)
# Release bookkeeping commits only touch the state file, so they never count as a fork change.
content_sha=$(git rev-list -1 HEAD -- . ':(exclude).github/fork/state.json')

build=false
reason='nothing changed'
if [[ "$upstream_version" != "$released_upstream" ]]; then
	build=true
	reason="official stable ${upstream_version} is new here"
elif [[ "$content_sha" != "$released_content" ]]; then
	build=true
	reason='this fork changed since its last release'
elif [[ "${FORCE:-false}" == "true" ]]; then
	build=true
	reason='started by hand'
fi

now=$(date -u +%s)
read -r year month day hour minute second < <(date -u -d "@${now}" '+%Y %-m %d %-H %-M %-S')
version="${year}.${month}${day}.$((hour * 10000 + minute * 100 + second))"
pub_date=$(date -u -d "@${now}" '+%Y-%m-%dT%H:%M:%SZ')

echo "Official stable: ${upstream_version} (${upstream_sha})"
echo "Last fork release: official ${released_upstream:-none}, fork ${released_content:-none}"
echo "Build ${version}: ${build} (${reason})"

{
	echo "build=${build}"
	echo "upstream_version=${upstream_version}"
	echo "upstream_sha=${upstream_sha}"
	echo "checkout_sha=${checkout_sha}"
	echo "content_sha=${content_sha}"
	echo "version=${version}"
	echo "pub_date=${pub_date}"
} >>"$GITHUB_OUTPUT"
