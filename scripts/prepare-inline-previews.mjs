// Run with Node when these local originals change. Commit the manifest and
// generated previews together. Keep gallery source URLs and full images intact.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { imageMetadata } from 'astro/assets/utils';
import optimizer from 'astro/assets/services/sharp';
import { companyDocuments } from '../src/data/company-documents.mjs';

const originals = [
  '/images/two-component-pu-packaging-v1.webp',
  '/images/two-component-pu-reference1-v4.webp',
  '/images/two-component-pu-reference3-v4.webp',
  '/images/two-component-pu-reference9-v4.webp',
  ...companyDocuments.map(doc => doc.local),
];
const dir = '/images/product-responsive';
await mkdir(join('public', dir), { recursive: true });
const manifest = {};
const digest = data => createHash('sha256').update(data).digest('hex');
for (const src of originals) {
  const bytes = await readFile(join('public', src));
  const { width, height } = await imageMetadata(bytes, src);
  const variants = {};
  const sizes = src.startsWith('/certs/') ? [200, 320, 480, 640]
    : src.includes('packaging') ? [160, 320, 480, 640] : [160, 320, 480];
  for (const size of sizes) {
    const { data } = await optimizer.transform(bytes,
      { src, width: size, format: 'webp', quality: 80, fit: 'contain' },
      { service: { config: {} } });
    const asset = dir + '/' + digest(data).slice(0, 16) + '-' + size + '.webp';
    const meta = await imageMetadata(data, asset);
    const file = join('public', asset);
    try {
      await writeFile(file, data, { flag: 'wx' });
    } catch (error) {
      if (error.code !== 'EEXIST' || !(await readFile(file)).equals(data)) throw error;
    }
    variants[size] = { src: asset, width: meta.width, height: meta.height, bytes: data.length };
  }
  manifest[src] = { width, height, sha256: digest(bytes), variants };
}
await writeFile('src/data/inline-previews.json', JSON.stringify(manifest, null, 2) + '\n');
