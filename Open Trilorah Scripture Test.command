#!/bin/zsh
set -eu
root="${0:A:h}"
profile="$HOME/Library/Application Support/Trilorah Scripture Test"
electron="$root/node_modules/electron/dist/Electron.app"
if [[ ! -f "$root/dist-electron/main.js" || ! -f "$profile/launch.cjs" || ! -d "$electron" ]]; then
  echo "Trilorah needs the local desktop build and Scripture test profile."
  exit 1
fi
cd "$profile"
unset ELECTRON_RUN_AS_NODE
exec "$electron/Contents/MacOS/Electron" "$profile/launch.cjs" "$root" </dev/null >/dev/null 2>&1

