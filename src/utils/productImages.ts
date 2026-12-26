import manifest from '../data/product-images.json';

type Variant = { src: string; width: number; height: number; bytes: number };
type ImageEntry = { width: number; height: number; variants: Record<string, Variant> };
const images = manifest as Record<string, ImageEntry>;

/** Only use derivatives actually generated; never guess remote variant URLs. */
export function productImage(url: string, size = 800) {
  return images[url]?.variants[String(size)];
}

export function productImageSet(url: string) {
  const image = images[url];
  if (!image) return undefined;
  const candidates = new Map<number, string>();
  for (const size of [480, 800, 1200]) {
    const variant = image.variants[String(size)];
    candidates.set(variant.width, variant.src);
  }
  return [...candidates].map(([width, src]) => `${src} ${width}w`).join(', ');
}

// Intrinsic dimensions of single-size covers outside the generated manifest.
const covers: Record<string, [number, number]> = {
  '/images/two-component-pu-packaging-v1.webp': [1254, 1254],
  '/images/pu-comparison.webp': [1200, 780],
  'https://img.tyuanwaterproof.com/blog/tpo-types/tpo-cover-v2.webp': [1600, 900],
  'https://img.tyuanwaterproof.com/cat-bitumen-membranes.webp': [592, 333],
  'https://img.tyuanwaterproof.com/cat-polymer-membranes.webp': [592, 333],
  'https://img.tyuanwaterproof.com/cat-waterproof-coatings-v2.webp': [592, 333],
  'https://img.tyuanwaterproof.com/cat-waterproof-tapes-v2.webp?v=2': [592, 333],
  'https://img.tyuanwaterproof.com/cat-asphalt-shingles.webp': [592, 333],
  'https://img.tyuanwaterproof.com/products/tpo-waterproof-membrane.webp': [588, 330],
};

/** Keep the canonical asset in src and offer only existing variants to browsers. */
export function cardImage(src: string, sizes?: string) {
  const image = images[src];
  const [width, height] = image ? [image.width, image.height] : covers[src] ?? [];
  const srcset = sizes ? productImageSet(src) : undefined;
  return { src, width, height, srcset, sizes: srcset ? sizes : undefined };
}
