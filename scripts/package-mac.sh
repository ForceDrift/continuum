#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
bundle="$stage/image/Continuum.app"
server="$bundle/Contents/Resources/server"
mkdir -p "$bundle/Contents/MacOS" "$server" dist

# Bundle the official Node binary, independent of the builder's Homebrew libraries.
node=node-v24.24.0-darwin-arm64
curl -fsSL --retry 3 "https://nodejs.org/dist/v24.24.0/$node.tar.gz" -o "$stage/node.tar.gz"
echo "a729e07b7a04780eaf657544ab0a6d6c25a64a06f835cbc4caf50d9fe4126e14  $stage/node.tar.gz" | shasum -a 256 -c -
tar -xzf "$stage/node.tar.gz" -C "$stage" "$node/bin/node" "$node/LICENSE"
mv "$stage/$node/bin/node" "$bundle/Contents/MacOS/node"
mv "$stage/$node/LICENSE" "$bundle/Contents/Resources/Node-LICENSE"

# Next bundles the UI. Copy the server's installed dependency tree from npm ci.
node -e '
  const {cpSync} = require("node:fs");
  const {packages} = require("./package-lock.json");
  const runtime = new Set(["next", "react", "react-dom", "zod"]);
  for (const name of runtime) {
    const path = "node_modules/" + name;
    cpSync(path, process.argv[1] + "/" + path, {
      recursive: true,
      filter: file => !file.endsWith(".map") && !file.endsWith(".d.ts"),
    });
    for (const dep of Object.keys(packages[path].dependencies || {})) runtime.add(dep);
  }
' "$server"

# Build traces can contain local workspace paths.
rsync -aR --exclude='*.nft.json' --exclude='.DS_Store' --exclude='*.map' \
  package.json next.config.mjs app/launch.css public lib/*.mjs \
  scripts/start.mjs scripts/course-sync.mjs scripts/course-pages.py \
  .next/BUILD_ID .next/*.json .next/server .next/static "$server/"
bash scripts/desktop.sh "$bundle"
codesign --verify --deep --strict "$bundle"
ln -s /Applications "$stage/image/Applications"
hdiutil create -ov -volname Continuum -srcfolder "$stage/image" -format UDZO dist/Continuum-Mac-arm64.dmg
