#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
bundle="$stage/image/Continuum.app"
server="$bundle/Contents/Resources/server"
mkdir -p "$bundle/Contents/MacOS" "$server" "$stage/runtime" dist

# Bundle the official Node binary, independent of the builder's Homebrew libraries.
node=node-v24.24.0-darwin-arm64
curl -fsSL --retry 3 "https://nodejs.org/dist/v24.24.0/$node.tar.gz" -o "$stage/node.tar.gz"
echo "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14  $stage/node.tar.gz" | shasum -a 256 -c -
tar -xzf "$stage/node.tar.gz" -C "$stage" "$node/bin/node" "$node/LICENSE"
mv "$stage/$node/bin/node" "$bundle/Contents/MacOS/node"
mv "$stage/$node/LICENSE" "$bundle/Contents/Resources/Node-LICENSE"

# Next has already bundled the UI. Install only the server's runtime dependencies.
node -e '
  const {writeFileSync} = require("node:fs");
  const lock = require("./package-lock.json");
  const {name, version, dependencies} = lock.packages[""];
  const {next, react, "react-dom": dom, zod} = dependencies;
  const root = {name, version, dependencies: {next, react, "react-dom": dom, zod}};
  lock.packages[""] = root;
  writeFileSync(process.argv[1]+"/package.json", JSON.stringify({...root, private: true}));
  writeFileSync(process.argv[1]+"/package-lock.json", JSON.stringify(lock));
' "$stage/runtime"
npm ci --prefix "$stage/runtime" --legacy-peer-deps --omit=dev --omit=optional --ignore-scripts --no-audit --no-fund
rsync -a --exclude='*.map' --exclude='*.d.ts' --exclude='/.bin' \
  "$stage/runtime/node_modules" "$stage/runtime/package.json" "$server/"

# Build traces can contain local workspace paths.
rsync -aR --exclude='*.nft.json' --exclude='.DS_Store' --exclude='*.map' \
  next.config.mjs app/launch.css public lib/*.mjs \
  scripts/start.mjs scripts/course-sync.mjs scripts/course-pages.py \
  .next/BUILD_ID .next/*.json .next/server .next/static "$server/"
bash scripts/desktop.sh "$bundle"
codesign --verify --deep --strict "$bundle"
ln -s /Applications "$stage/image/Applications"
hdiutil create -ov -volname Continuum -srcfolder "$stage/image" -format UDZO dist/Continuum-Mac-arm64.dmg
