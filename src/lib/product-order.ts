import type { CollectionEntry } from 'astro:content';

type Product = CollectionEntry<'products'>;

// Use the same priority as the catalog. Collection order varies between builds.
export function byProductPriority(a: Product, b: Product) {
  const priority = (item: Product) => Number.isFinite(item.data.order) ? item.data.order : 0;
  return priority(b) - priority(a) || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0);
}

export function featuredProducts(products: Product[], limit: number) {
  const ranked = products
    .filter(item => item.data.featured && !item.data.draft)
    .sort(byProductPriority);
  // Include the leading product from each featured category before filling
  // the remaining slots with the next highest ranked products.
  const seen = new Set<string>();
  const primary: Product[] = [];
  const remaining: Product[] = [];
  for (const item of ranked) {
    (seen.has(item.data.category) ? remaining : primary).push(item);
    seen.add(item.data.category);
  }
  return [...primary, ...remaining].slice(0, limit);
}
