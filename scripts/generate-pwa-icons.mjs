import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT = path.join(ROOT, "public", "icons");
fs.mkdirSync(OUT, { recursive: true });

const W = 512;
const GRAD = (id = "g") => `
  <linearGradient id="${id}" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="#494cea"/>
    <stop offset="100%" stop-color="#7533dd"/>
  </linearGradient>`;

function baseIcon({ iconScale = 1, offset = 0 }) {
  // iconScale shrinks the book for maskable safe zones; offset shifts center (not used)
  const cx = 256;
  const cy = 256;
  const s = iconScale;
  // book dimensions scaled around center
  const bookW = 280 * s;
  const bookH = 240 * s;
  const x = cx - bookW / 2;
  const y = cy - bookH / 2;
  const spineW = 28 * s;
  const pageW = (bookW - spineW) / 2;
  const r = 14 * s;

  const leftPageX = x;
  const spineX = x + pageW;
  const rightPageX = x + pageW + spineW;

  // entry lines
  let lines = "";
  const lineYs = [-80, -50, -20, 10, 40, 70].map((v) => cy + v * s);
  for (const ly of lineYs) {
    lines += `<rect x="${leftPageX + 14 * s}" y="${ly}" width="${pageW - 28 * s}" height="${5 * s}" rx="${2.5 * s}" fill="rgba(73,76,234,0.55)"/>`;
    lines += `<rect x="${rightPageX + 14 * s}" y="${ly}" width="${pageW - 28 * s}" height="${5 * s}" rx="${2.5 * s}" fill="rgba(73,76,234,0.55)"/>`;
  }
  // header band
  const bandH = 40 * s;
  const bandY = y;
  const band = `<rect x="${x}" y="${bandY}" width="${bookW}" height="${bandH}" rx="${r}" fill="rgba(255,255,255,0.35)"/>`;
  // page fold (diagonal corner) on right page
  const fold = "";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">
  <defs>${GRAD("g")}</defs>
  <rect x="32" y="32" width="448" height="448" rx="96" fill="url(#g)"/>
  <rect x="32" y="32" width="448" height="448" rx="96" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4"/>
  <!-- pages -->
  <rect x="${leftPageX}" y="${y}" width="${pageW}" height="${bookH}" rx="${r}" fill="#ffffff"/>
  <rect x="${spineX}" y="${y}" width="${spineW}" height="${bookH}" rx="${r}" fill="#ffffff"/>
  <rect x="${rightPageX}" y="${y}" width="${pageW}" height="${bookH}" rx="${r}" fill="#ffffff"/>
  ${band}
  ${lines}
  <!-- spine highlight -->
  <rect x="${spineX + 6 * s}" y="${y + 10 * s}" width="${spineW - 12 * s}" height="${bookH - 20 * s}" rx="${r}" fill="rgba(73,76,234,0.18)"/>
</svg>`;
}

const svgAny = baseIcon({ iconScale: 1.0 });
const svgMaskable = baseIcon({ iconScale: 0.58 });

fs.writeFileSync(path.join(OUT, "_base.svg"), svgAny);
fs.writeFileSync(path.join(OUT, "_maskable.svg"), svgMaskable);

async function render(svgStr, size, outPath) {
  await sharp(Buffer.from(svgStr)).resize(size, size).png().toFile(outPath);
  console.log("wrote", outPath);
}

const sizes = [48, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512];

for (const s of sizes) {
  await render(svgAny, s, path.join(OUT, `icon-${s}x${s}.png`));
}
for (const s of [192, 512]) {
  await render(svgMaskable, s, path.join(OUT, `icon-${s}x${s}-maskable.png`));
}

// favicon + apple touch icon
await render(svgAny, 16, path.join(ROOT, "public", "favicon-16x16.png"));
await render(svgAny, 32, path.join(ROOT, "public", "favicon-32x32.png"));
await render(svgAny, 48, path.join(ROOT, "public", "favicon-48x48.png"));
await render(svgAny, 180, path.join(ROOT, "public", "apple-touch-icon-180x180.png"));

// Package the same artwork in a multi-resolution ICO for Next's favicon route.
await import("./package-favicon.mjs");

console.log("done");
