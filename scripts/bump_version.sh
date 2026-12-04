#!/usr/bin/env bash
# Bump the version in pheweb/version.py.
# usage: scripts/bump_version.sh major|minor|patch
set -euo pipefail

version_file="$(git rev-parse --show-toplevel)/pheweb/version.py"

current=$(sed -nE "s/^version = '([0-9]+\.[0-9]+\.[0-9]+)'$/\1/p" "$version_file")
[[ -n $current ]] || { echo "error: no version found in $version_file" >&2; exit 1; }

IFS=. read -r major minor patch <<< "$current"
case ${1:-} in
  major) new="$((major + 1)).0.0" ;;
  minor) new="$major.$((minor + 1)).0" ;;
  patch) new="$major.$minor.$((patch + 1))" ;;
  *) echo "usage: $0 major|minor|patch" >&2; exit 2 ;;
esac

sed -i "s/^version = '$current'$/version = '$new'/" "$version_file"
echo "$current -> $new"
