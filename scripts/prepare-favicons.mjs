// Run from the repository root when the approved logo changes.
// This is an offline asset task, not a production request or a build dependency.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';

const source = await readFile('public/logo.png');
const meta = await sharp(source).metadata();
assert(meta.width === meta.height && meta.width >= 180, 'The source must be a square PNG at least 180px wide.');

function png(size) {
  // A white icon canvas keeps the existing red seal legible on dark tabs.
  return sharp(source).flatten({ background: '#fff' }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

const sizes = [16, 32, 48, 64];
const icons = await Promise.all(sizes.map(png));
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
for (const [i, size] of sizes.entries()) {
  const entry = 6 + 16 * i;
  header[entry] = header[entry + 1] = size;
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(24, entry + 6);
  header.writeUInt32LE(icons[i].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += icons[i].length;
}
const favicon = await png(96);
await writeFile('public/favicon.ico', Buffer.concat([header, ...icons]));
await writeFile('public/favicon-96x96.png', favicon);
await writeFile('public/apple-touch-icon.png', await png(180));
// Retain the existing SVG URL for cached pages and bookmarks. No external dependencies.
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96">\n' +
  '  <image width="96" height="96" href="data:image/png;base64,' + favicon.toString('base64') + '"/>\n' +
  '</svg>\n';
await writeFile('public/favicon.svg', svg);
