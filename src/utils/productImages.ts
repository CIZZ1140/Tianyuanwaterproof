import manifest from '../data/product-images.json';
import inlinePreviews from '../data/inline-previews.json';

type Variant = { src: string; width: number; height: number; bytes: number };
type ImageEntry = { width: number; height: number; variants: Record<string, Variant> };
const images = manifest as Record<string, ImageEntry>;
const previews = inlinePreviews as Record<string, ImageEntry>;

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

// The generic product gallery uses object-contain. The image can occupy less
// than the width of the frame, especially for square packaging photographs.
// Keep these limits paired with the small/large frame heights in [slug].astro.
export function productGalleryImage(url: string) {
  const entry = images[url];
  if (!entry) {
    // Unscaled local photos use their own dimensions, never a thumbnail as the main image.
    const original = previews[url];
    return { src: url, enlarged: url, width: original?.width, height: original?.height };
  }
  const primary = entry.variants['800'];
  const ratios = [480, 800, 1200].map(size => {
    const v = entry.variants[String(size)];
    return v.width / v.height;
  });
  const ratio = Math.ceil(Math.max(...ratios) * 1000) / 1000;
  const sizes = [
    '(min-width: 1024px) min(684px, calc(46vw - 5.5rem), calc(clamp(20rem, 29vw, 30rem) * ' + ratio + '))',
    'min(calc(100vw - 4rem), calc(clamp(13rem, 63vw, 22rem) * ' + ratio + '))',
  ].join(', ');
  return { src: primary.src, enlarged: entry.variants['1200'].src, width: primary.width, height: primary.height, srcset: productImageSet(url), sizes };
}

// Intrinsic dimensions of single-size covers outside the generated manifest.
const covers: Record<string, [number, number]> = {
  '/assets/images/optimized/commercial-roof.webp': [800, 450],
  '/assets/images/optimized/basement-application.webp': [800, 600],
  '/assets/images/optimized/bathroom-application.webp': [800, 600],
  '/assets/images/optimized/tunnel.webp': [800, 450],
  '/images/coatings/factory.webp': [560, 420],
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

// These derivatives are for small placements only. Never use them to select
// a gallery's main image or the full-resolution image behind the zoom control.
export function previewImage(src: string, sizes?: string) {
  const image = previews[src] ?? images[src];
  if (!image) return cardImage(src);
  // Standard related cards fit inside a 280px, 4:3 frame with a 1px border.
  // Account for object-contain and the 5% hover zoom when sizing square packs.
  const slot = Math.ceil(Math.min(278, 208 * image.width / image.height) * 1.05);
  // Keep fixed 280px cards within the previous 480px asset budget.
  // Wider layouts pass a sizes attribute. The local preview set is already capped.
  const maxWidth = sizes ? 800 : 480;
  const variants = Object.values(image.variants).filter(v => previews[src] || v.width <= maxWidth);
  const candidates = new Map(variants.map(v => [v.width, v.src]));
  const srcset = [...candidates].map(([width, file]) => `${file} ${width}w`).join(', ');
  return { src, width: image.width, height: image.height, srcset, sizes: sizes ?? slot + 'px' };
}

export function thumbnail(src: string, index: number) {
  if (index === 0 && previews[src]) return cardImage(src);
  if (previews[src]) return previewImage(src, 'auto, 96px');
  const thumb = productImage(src, 160);
  return thumb ? { src: thumb.src, width: thumb.width, height: thumb.height } : cardImage(src);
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
