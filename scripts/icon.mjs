import sharp from "sharp";
import { launchCSS, launchLogo, launchScript } from "../lib/launch.mjs";
import { themeCSS, themes } from "../lib/themes.ts";
import { writeFile } from "node:fs/promises";
const resources = process.argv[2] || "Continuum.app/Contents/Resources";
function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length + 8);
  return Buffer.concat([Buffer.from(type), length, data]);
}
const logo = await sharp("public/logo.svg", { density: 1800 })
  .resize(740)
  .png()
  .toBuffer();
const icon = await sharp(
  Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" rx="224" fill="#FFFFFF"/></svg>',
  ),
)
  .composite([{ input: logo }])
  .png()
  .toBuffer();
for (const size of [192, 512, 1024]) {
  await sharp(icon).resize(size).toFile(`public/icon${size}.png`);
}
const parts = [];
for (const [type, size] of Object.entries({
  icp4: 16,
  icp5: 32,
  icp6: 64,
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
})) {
  parts.push(chunk(type, await sharp(icon).resize(size).png().toBuffer()));
}
await writeFile(
  `${resources}/AppIcon.icns`,
  chunk("icns", Buffer.concat(parts)),
);

// This runs before the local Next server is available.
await writeFile(
  `${resources}/Launch.html`,
  `<!doctype html><html lang="en" data-theme="Default">
  <head><meta charset="utf-8"><style>${themeCSS}${launchCSS}</style>
  <script>${launchScript(themes)}</script></head>
  <body><div class="launch-screen" role="status" aria-label="Opening Continuum">${launchLogo}</div></body>
  </html>`,
);
