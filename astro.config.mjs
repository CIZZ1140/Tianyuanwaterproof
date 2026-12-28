import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';
import vercel from '@astrojs/vercel';
import { readFileSync, readdirSync } from 'node:fs';
import { basePath, languageAlternates, localizedPaths } from './src/i18n/routes.mjs';
import fullPageLocalization from './src/i18n/localize-html.mjs';

// Record substantive changes for pages whose content has no date field.
const lastModified = new Map([
  ['/privacy-policy/', '2026-12-27'],
  ['/contact/', '2026-12-27'],
  ['/about/', '2026-12-27'],
  ['/applications/roof-waterproofing/', '2026-12-27'],
  ['/applications/underground-waterproofing/', '2026-12-27'],
  ['/applications/industrial-building/', '2026-12-27'],
  ['/applications/tunnel-waterproofing/', '2026-12-27'],
  ['/applications/bridge-infrastructure/', '2026-12-27'],
  ['/applications/bathroom-waterproofing/', '2026-12-27'],
  ['/applications/joint-detail-sealing/', '2026-12-27'],
  ['/technical/', '2026-12-27'],
  ['/technical/faq/', '2026-12-27'],
  ['/technical/installation-guide/', '2026-12-27'],
  ['/products/', '2026-12-27'],
  ['/categories/asphalt-shingles/', '2026-12-27'],
  ['/categories/geosynthetics/', '2026-12-27'],
  ['/categories/polymer-membranes/', '2026-12-27'],
  ['/categories/roofing-accessories/', '2026-12-27'],
  ['/categories/waterproof-tapes/', '2026-12-27'],
  ['/categories/bitumen-membranes/', '2026-12-20'],
  ['/products/sbs-bitumen-waterproofing-membrane-manufacturer/', '2026-12-19'],
  ['/products/app-modified-bitumen-waterproofing-membrane-manufacturer/', '2026-12-27'],
  ['/products/self-adhesive-bitumen-waterproofing-membrane-wholesale/', '2026-12-19'],
  ['/products/asphalt-roofing-felt-manufacturer/', '2026-12-19'],
  ['/', '2026-12-27'],
  ['/sitemap/', '2026-12-27'],
  ['/blog/', '2026-12-10'],
  ['/3d/bitumen-roof/', '2026-12-27'],
  ['/categories/waterproof-coatings/', '2026-12-27'],
  ['/products/metal-roof-steel-structure-waterproof-coating/', '2026-12-21'],
  ['/products/tpo-walkway-pad-manufacturer/', '2026-12-27'],
  ['/products/tpo-waterproofing-membrane-manufacturer/', '2026-12-27'],
  ['/products/pvc-waterproofing-membrane-manufacturer/', '2026-12-27'],
  ['/products/polyurethane-waterproof-coating-factory/', '2026-12-24'],
  ['/products/two-component-polyurethane-waterproof-coating/', '2026-12-24']
]);

const blogDirectory = new URL('./src/content/blog/', import.meta.url);
let latestPublication = '';
for (const file of readdirSync(blogDirectory).filter(name => name.endsWith('.md'))) {
  const source = readFileSync(new URL(file, blogDirectory), 'utf8');
  const frontmatter = source.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)?.[1];
  const updated = frontmatter?.match(/^updatedDate:\s*["']?(\d{4}-\d{2}-\d{2})/m)?.[1];
  const published = frontmatter?.match(/^publishDate:\s*["']?(\d{4}-\d{2}-\d{2})/m)?.[1];
  if (/^draft:\s*true\b/m.test(frontmatter ?? '')) continue;
  if (published && published > latestPublication) latestPublication = published;
  const date = updated || published;
  if (date) lastModified.set(`/blog/${file.slice(0, -3)}/`, date);
}

// A newly published guide shifts the entries on every paginated archive.
// Editing an older guide alone does not change the order of the listings.
for (const path of localizedPaths) {
  if (path === '/sitemap/' || /^\/blog\/(?:page\/\d+\/)?$/.test(path)) {
    if (latestPublication > (lastModified.get(path) || '')) lastModified.set(path, latestPublication);
  }
}

export default defineConfig({
  site: 'https://www.tyuanwaterproof.com',
  base: '/',
  trailingSlash: 'always',
  output: 'static',
  // The local acceptance reports can contain very large workspaces. Only watch development inputs.
  vite: {
    server: { watch: { ignored: ['**/outputs/**', '**/reports/**', '**/.vercel/**', '**/temp_gallery/**'] } },
  },
  adapter: vercel(),
  i18n: { defaultLocale: 'en', locales: ['en', 'th', 'vi', 'es', 'pt-br', 'fr', 'ar'], routing: { prefixDefaultLocale: false } },
  // Legacy URL redirects live in vercel.json, not here: a static build can only
  // emit meta-refresh HTML for a redirect, which returns 200 and passes no link
  // equity. vercel.json serves a real 308. See /categories/asphalt-membranes.
  build: {
    inlineStylesheets: 'auto',
  },
  integrations: [tailwind(), sitemap({
    filter: page => !new URL(page).pathname.includes('/visitor-dashboard'),
    // Dates represent substantive page edits, not the date of every deployment.
    serialize(item) {
      const path = new URL(item.url).pathname;
      const date = lastModified.get(basePath(path));
      if (date) item.lastmod = date;
      const alternates = languageAlternates(path);
      if (alternates.length) item.links = alternates.map(link => ({ lang: link.hreflang, url: new URL(link.href, 'https://www.tyuanwaterproof.com').href }));
      return item;
    }
  }), fullPageLocalization()]
});
