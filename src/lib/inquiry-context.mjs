import { basePath, languages, localizedPaths } from '../i18n/routes.mjs';

// Old, localized PDF addresses redirect to the contact page. Only keep a
// document source when the path and the selected catalog product agree.
const dataSheets = [
  ['sbs-waterproofing-membrane-tds.pdf', 'sbs-bitumen-waterproofing-membrane-manufacturer'],
  ['self-adhesive-bitumen-membrane-tds.pdf', 'self-adhesive-bitumen-waterproofing-membrane-wholesale'],
  ['tpo-walkway-pad-tds.pdf', 'tpo-walkway-pad-manufacturer'],
];
const documentProducts = new Map();
for (const { code } of languages) {
  const prefix = code === 'en' ? '/docs/' : '/docs/' + code + '/';
  for (const [filename, slug] of dataSheets) documentProducts.set(prefix + filename, slug);
}

const commonIntents = new Set([
  'quote', 'tds', 'sample', 'advice', 'guide', 'test', 'oem',
  'Project advice', 'Request TDS and Factory Quote', 'Request technical documents',
]);

/**
 * Resolve only published catalog values for form metadata and form events.
 * Some older links identify the product by its English name alone.
 * @param {URLSearchParams} params
 * @param {{slug:string, name:string, documents:string[]}[]} items
 */
export function resolveInquiry(params, items) {
  const path = params.get('source') || '';
  const source = path.startsWith('/') && localizedPaths.includes(basePath(path)) ? path : '';
  const slug = basePath(source).match(/^\/products\/([^/]+)\/$/)?.[1] || params.get('item');
  const product = params.get('product');
  const item = items.find(entry => slug ? entry.slug === slug : entry.name === product);
  const request = params.get('intent') || '';
  if (request === 'Request TDS' && item && product === item.name && documentProducts.get(path) === item.slug) {
    return { slug: item.slug, product: item.name, intent: 'tds', source: path };
  }
  const intent = commonIntents.has(request) || item?.documents.some(title => request === 'Request ' + title)
    ? request
    : '';
  return { slug: item?.slug || '', product: item?.name || '', intent, source };
}
