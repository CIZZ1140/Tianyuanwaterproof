import { getCollection } from 'astro:content';
import { productCategories } from '../data/site';
import { byProductPriority } from './product-order';

// Use one set of public entries for the catalog and the plain-text directory.
export async function getCatalog() {
  const published = await getCollection('products', ({ data }) => !data.draft);
  return published.map(product => {
    const { data, slug } = product;
    const id = data.category === 'asphalt-membranes' ? 'bitumen-membranes' : data.category;
    const category = productCategories.find(c => c.slug === id);
    if (!category) throw new Error('Missing product category for ' + slug);
    if (!data.catalog_summary?.trim()) throw new Error('Missing catalog summary for ' + slug);
    return {
      ...product,
      categoryLabel: category.title,
      categoryId: category.slug,
      href: `/products/${slug}/`,
    };
  }).sort(byProductPriority);
}
