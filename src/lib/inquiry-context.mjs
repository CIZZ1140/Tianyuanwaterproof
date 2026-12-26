import { basePath, localizedPaths } from '../i18n/routes.mjs';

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
  const intent = commonIntents.has(request) || item?.documents.some(title => request === 'Request ' + title)
    ? request
    : '';
  return { slug: item?.slug || '', product: item?.name || '', intent, source };
}
