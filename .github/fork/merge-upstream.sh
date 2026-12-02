#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Merges the pinned official release into the checked-out fork commit. Every job runs it
# with the same commits, identity and date, so they all build the same merge commit.
set -euo pipefail

: "${UPSTREAM_REPOSITORY:?}" "${UPSTREAM_SHA:?}" "${UPSTREAM_VERSION:?}" "${PUB_DATE:?}"

git fetch --no-tags --quiet "https://github.com/${UPSTREAM_REPOSITORY}.git" "$UPSTREAM_SHA"
export GIT_AUTHOR_NAME='Fluxer fork release'
export GIT_AUTHOR_EMAIL='fluxer-fork-release@users.noreply.github.com'
export GIT_COMMITTER_NAME="$GIT_AUTHOR_NAME"
export GIT_COMMITTER_EMAIL="$GIT_AUTHOR_EMAIL"
export GIT_AUTHOR_DATE="$PUB_DATE"
export GIT_COMMITTER_DATE="$PUB_DATE"
if ! git merge --no-ff --no-edit -m "Merge official Fluxer ${UPSTREAM_VERSION}" "$UPSTREAM_SHA"; then
	git merge --abort || true
	echo "::error::Official Fluxer ${UPSTREAM_VERSION} conflicts with this fork. Merge ${UPSTREAM_SHA} into main by hand."
	exit 1
fi
source_sha=$(git rev-parse HEAD)
if [[ -n "${EXPECTED_SOURCE_SHA:-}" && "$source_sha" != "$EXPECTED_SOURCE_SHA" ]]; then
	echo "::error::The merge produced ${source_sha}, but the release was planned for ${EXPECTED_SOURCE_SHA}"
	exit 1
fi
echo "Building ${source_sha}"
if [[ -n "${GITHUB_OUTPUT:-}" ]]; then
	echo "source_sha=${source_sha}" >>"$GITHUB_OUTPUT"
fi
