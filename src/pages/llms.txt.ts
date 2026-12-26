import type { APIRoute } from 'astro';
import { site, productCategories } from '../data/site';
import { languages, languagePath } from '../i18n/routes.mjs';
import { getCatalog } from '../lib/catalog';

export const prerender = true;

function entry(label: string, path: string, summary?: string) {
  const text = label.replace(/\s+/g, ' ').trim().replace(/([\[\]\\])/g, '\\$1');
  const extra = summary ? ': ' + summary.replace(/\s+/g, ' ').trim() : '';
  return `- [${text}](${site.url}${path})${extra}`;
}

// Preserve the existing public URL. Product facts come from the visible catalog.
export const GET: APIRoute = async () => {
  const products = await getCatalog();
  const lines = [
    '# ' + site.name,
    '',
    `> ${site.title} manufactures waterproofing materials in ${site.address}.`,
    '',
    '## Company and product information',
    '',
    entry('About the manufacturer', '/about/'),
    entry('Product catalog', '/products/', 'Search by product, material or application.'),
    entry('Applications by project type', '/applications/'),
    entry('Project case studies', '/projects/'),
    entry('Technical documents', '/technical/', 'Find available PDFs or ask for documents for a specific product and configuration.'),
    entry('Installation planning', '/technical/installation-guide/', 'Checks to discuss with the project team before installation.'),
    entry('Request a quotation', '/contact/', 'Include the product, specification, quantity and destination.'),
    '',
    '## Buyer guides',
    '',
    entry('Compare costs per square metre and whole-roll quantities', '/blog/2026-bitumen-membrane-market-price-index/'),
    entry('SBS and APP roof membrane selection', '/blog/sbs-vs-app-modified-bitumen-membranes/'),
    entry('One- and two-component polyurethane coatings', '/blog/one-component-vs-two-component-polyurethane-waterproofing/'),
    entry('PVC roofing membrane data sheets', '/blog/pvc-roofing-membrane-specifications-tds-checklist/'),
    entry('TPO walkway pads and roof membranes', '/blog/tpo-walkway-pad-selection-guide/'),
    entry('All articles', '/blog/'),
  ];

  for (const category of productCategories) {
    const items = products.filter(p => p.categoryId === category.slug);
    if (!items.length) continue;
    lines.push('', '## ' + category.title, '', entry(category.title + ' overview', category.href));
    for (const { data, href } of items) {
      lines.push(entry(data.displayName || data.title, href, data.catalog_summary));
    }
  }

  lines.push('', '## Optional', '');
  for (const { label, code } of languages) {
    lines.push(entry(label, languagePath('/sitemap/', code)));
  }

  return new Response(lines.join('\n') + '\n', {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
