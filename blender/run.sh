#!/bin/sh
# usage: blender/run.sh script.py [args]  – runs a build script in headless Blender
D="$(cd "$(dirname "$0")" && pwd)"; S="$1"; shift
if command -v blender >/dev/null 2>&1; then B=blender; else B="flatpak run org.blender.Blender"; fi
exec $B -b --python-exit-code 1 --python "$D/$S" -- "$@"
