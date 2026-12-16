#!/usr/bin/env bash
# Install or update ViperTerm from the latest GitHub release (macOS).
# A given version (for a check or a rollback): curl -fsSL …/install.sh | VIPERTERM_VERSION=0.5.0 bash
# Usage: curl -fsSL https://raw.githubusercontent.com/nokibuzz/viperterm/main/install.sh | bash
set -euo pipefail

REPO="nokibuzz/viperterm"
arch="x64"
if [ "$(sysctl -n hw.optional.arm64 2>/dev/null || echo 0)" = "1" ]; then arch="arm64"; fi

version="${VIPERTERM_VERSION:-}"
version="${version#v}"
if [ -n "$version" ]; then
  case "$version" in *[!0-9.]*) echo "VIPERTERM_VERSION must look like 0.5.0" >&2; exit 1 ;; esac
  release="tags/v$version"; label="ViperTerm $version"
else
  release="latest"; label="the latest ViperTerm"
fi
echo "Looking for $label (this Mac: $arch)…"
assets="$(curl -fsSL "https://api.github.com/repos/$REPO/releases/$release" | grep -o "https://[^\"]*/ViperTerm-[^\"]*\.zip" || true)"
# The universal build runs natively on Apple Silicon and Intel; older releases had one zip per architecture.
url="$(printf '%s\n' "$assets" | grep -- '-universal\.zip' | head -1 || true)"
[ -n "$url" ] || url="$(printf '%s\n' "$assets" | grep -- "-$arch\.zip" | head -1 || true)"
if [ -z "$url" ]; then
  echo "No build for this Mac found in $label: https://github.com/$REPO/releases" >&2
  exit 1
fi

if pgrep -x ViperTerm >/dev/null 2>&1; then
  echo "ViperTerm is running. Quit it (Cmd+Q), then run this again." >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl -fL --progress-bar "$url" -o "$tmp/viperterm.zip"
ditto -x -k "$tmp/viperterm.zip" "$tmp"

dest="/Applications"
[ -w "$dest" ] || dest="$HOME/Applications"
mkdir -p "$dest"
rm -rf "$dest/ViperTerm.app"
mv "$tmp/ViperTerm.app" "$dest/"
# The app is ad-hoc signed, not notarized yet: clear the download flag so macOS opens it.
xattr -dr com.apple.quarantine "$dest/ViperTerm.app" 2>/dev/null || true

echo "Installed $dest/ViperTerm.app"
open "$dest/ViperTerm.app"
