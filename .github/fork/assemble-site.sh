#!/usr/bin/env bash
# SPDX-License-Identifier: AGPL-3.0-or-later
#
# Lays out the GitHub Pages site the fork's desktop app updates from. It mirrors the
# official package origin: desktop/<channel>/<platform>/<arch>/ holds the Velopack feed
# and modules.json, and desktop/<channel>/modules/ holds the module packages.
set -euo pipefail

: "${BUILD_CHANNEL:?}" "${BUILD_VERSION:?}"

site=payload_tree
feed="${site}/desktop/${BUILD_CHANNEL}/win32/x64"
test -f "${feed}/modules.json"

shopt -s nullglob
for file in velopack/releases.win.json velopack/RELEASES velopack/assets.win.json velopack/*-full.nupkg; do
	cp "$file" "${feed}/"
done
test -f "${feed}/releases.win.json"
nupkgs=("${feed}"/*-full.nupkg)
if ((${#nupkgs[@]} != 1)); then
	echo "::error::Expected one full Velopack package, found ${#nupkgs[@]}"
	exit 1
fi

printf '{"version":"%s"}\n' "$BUILD_VERSION" >"${feed}/latest.json"

# Neither is requested on Windows: spellcheck uses Chromium's own dictionaries and source
# maps only help debugging. Leaving them out keeps the site well under the Pages limit.
rm -rf "${site}/desktop/${BUILD_CHANNEL}/modules/fluxer_sourcemaps" "${site}/desktop/${BUILD_CHANNEL}/modules/"fluxer_dict_*

size_kib=$(du -sk "$site" | cut -f1)
echo "Update site: $((size_kib / 1024)) MiB"
if ((size_kib > 900 * 1024)); then
	echo "::error::The update site is $((size_kib / 1024)) MiB, too close to the 1 GiB GitHub Pages limit"
	exit 1
fi
find "$site" -maxdepth 6 -type f -not -path '*/modules/*' | sort
