#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
bundle=${1:-Continuum.app}
app="$bundle/Contents"
mkdir -p "$app/MacOS" "$app/Resources"
cat > "$app/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleExecutable</key><string>Continuum</string>
<key>CFBundleIdentifier</key><string>local.continuum.desktop</string>
<key>CFBundleName</key><string>Continuum</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>1</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>NSHighResolutionCapable</key><true/>
<key>NSAppTransportSecurity</key><dict><key>NSAllowsLocalNetworking</key><true/></dict>
</dict></plist>
PLIST
node scripts/icon.mjs "$app/Resources"
swiftc -target arm64-apple-macosx13.5 -module-cache-path "$TMPDIR/continuum-swift-cache" scripts/Desktop.swift -o "$app/MacOS/Continuum"
codesign --force --sign - "$bundle"
