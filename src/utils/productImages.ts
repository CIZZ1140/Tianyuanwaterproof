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
  '/assets/images/optimized/commercial-roof.webp': [800, 450],
  '/assets/images/optimized/basement-application.webp': [800, 600],
  '/assets/images/optimized/bathroom-application.webp': [800, 600],
  '/assets/images/optimized/tunnel.webp': [800, 450],
  '/assets/images/optimized/js-polymer-cement-coating-v2.webp': [1254, 1254],
  '/assets/images/optimized/spray-polyurea-coating-v3.webp': [1254, 1254],
  '/images/guide-APP.webp': [960, 442],
  '/images/guide-Felt.webp': [960, 442],
  '/images/guide-SBS.webp': [960, 442],
  '/images/guide-SelfAdhesive.webp': [960, 442],
  '/images/guide-Polyurethane.webp': [960, 442],
  'https://img.tyuanwaterproof.com/projects/thailand-flat-roof-sbs-waterproofing.webp': [1080, 608],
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

// The zoom and selection handlers read img.src. Keep that full-size original
// while the preview itself can use the existing 160px and 480px derivatives.
export function galleryPreview(src: string, index: number, count: number) {
  const base = cardImage(src);
  const entry = images[src];
  // The first preview already shares a request with the main image.
  if (!index || !entry) return base;
  const srcset = [160, 480].map(size => {
    const variant = entry.variants[String(size)];
    return `${variant.src} ${variant.width}w`;
  }).join(', ');
  const sizes = `auto, (max-width: 800px) ${Math.ceil(91 / count)}vw, ${Math.ceil(584 / count)}px`;
  return { ...base, srcset, sizes };
}
