#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Publishes the Windows installer as this fork's latest GitHub release, then records the
# release on main so the next scheduled check knows what it already shipped.
set -euo pipefail

: "${GITHUB_REPOSITORY:?}" "${BUILD_VERSION:?}" "${UPSTREAM_VERSION:?}" "${UPSTREAM_SHA:?}"
: "${CHECKOUT_SHA:?}" "${CONTENT_SHA:?}" "${SOURCE_SHA:?}" "${UPSTREAM_REPOSITORY:?}"

shopt -s nullglob
setups=(velopack/*-Setup.exe)
portables=(velopack/*-Portable.zip)
if ((${#setups[@]} != 1)); then
	echo "::error::Expected one Velopack Setup.exe, found ${#setups[@]}"
	exit 1
fi
mkdir -p release
cp "${setups[0]}" release/Fluxer-Setup.exe
if ((${#portables[@]} == 1)); then
	cp "${portables[0]}" release/Fluxer-Portable.zip
fi

notes="Fluxer for Windows, built by this fork.

- Official Fluxer: ${UPSTREAM_VERSION} (${UPSTREAM_REPOSITORY}@${UPSTREAM_SHA})
- This fork: ${GITHUB_REPOSITORY}@${CONTENT_SHA}

Install it with Fluxer-Setup.exe. After that the app updates itself from this fork."
gh release create "desktop-v${BUILD_VERSION}" release/* \
	--repo "$GITHUB_REPOSITORY" \
	--target "$CHECKOUT_SHA" \
	--title "Fluxer ${BUILD_VERSION} (fork)" \
	--notes "$notes" \
	--latest

state_path=.github/fork/state.json
state=$(jq -n \
	--arg version "$BUILD_VERSION" \
	--arg upstream_version "$UPSTREAM_VERSION" \
	--arg upstream_sha "$UPSTREAM_SHA" \
	--arg content_sha "$CONTENT_SHA" \
	--arg source_sha "$SOURCE_SHA" \
	'{version: $version, upstream_version: $upstream_version, upstream_sha: $upstream_sha, content_sha: $content_sha, source_sha: $source_sha}')
existing_sha=$(gh api "repos/${GITHUB_REPOSITORY}/contents/${state_path}?ref=main" --jq .sha 2>/dev/null || true)
args=(
	-X PUT "repos/${GITHUB_REPOSITORY}/contents/${state_path}"
	-f message="chore(fork): record desktop release ${BUILD_VERSION}"
	-f content="$(printf '%s\n' "$state" | base64 -w0)"
	-f branch=main
)
if [[ -n "$existing_sha" ]]; then
	args+=(-f sha="$existing_sha")
fi
gh api "${args[@]}" >/dev/null
echo "Recorded ${BUILD_VERSION} in ${state_path}"
