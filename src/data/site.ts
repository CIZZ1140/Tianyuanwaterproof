export const site = {
  name: 'Tianyuan Waterproof',
  shortName: 'Tianyuan',
  brand: 'Tianyuan Waterproof',
  title: 'Weifang Tianyuan Waterproof Material Co., Ltd.',
  description: 'Professional manufacturer of high-quality modified bitumen waterproofing membranes, polymer membranes, and coatings.',
  url: 'https://www.tyuanwaterproof.com',
  address: 'Weifang City, Shandong Province, China',
  phone: '+86 15263640998',
  email: 'sales@tyuanwaterproof.com',
  whatsapp: '+86 15263640998',
  socials: {
    facebook: 'https://www.facebook.com/people/Tianyuan-Waterproof-Materials-Manufacturer/61568156258850/',
    linkedIn: 'https://www.linkedin.com/company/tianyuan-waterproof/',
    youtube: 'https://www.youtube.com/@TianyuanWaterproof'
  }
};

export const nav = [
  { label: 'Home', href: '/' },
  { 
    label: 'Products', 
    href: '/products/',
    children: [
      { label: 'All Categories', href: '/categories/' },
      { label: 'Bitumen Membranes', href: '/categories/bitumen-membranes/' },
      { label: 'Polymer Membranes', href: '/categories/polymer-membranes/' },
      { label: 'Waterproof Coatings', href: '/categories/waterproof-coatings/' },
      { label: 'Waterproof Tapes', href: '/categories/waterproof-tapes/' },
      { label: 'Asphalt Shingles', href: '/categories/asphalt-shingles/' },
      { label: 'Geosynthetics', href: '/categories/geosynthetics/' },
      { label: 'Roofing Accessories', href: '/categories/roofing-accessories/' }
    ]
  },
  { label: 'Solutions', href: '/applications/' },
  { 
    label: 'Resources', 
    href: '/technical/',
    children: [
      { label: 'Technical Data', href: '/technical/' },
      { label: 'Case Studies', href: '/projects/' },
      { label: 'Installation Guide', href: '/technical/installation-guide/' },
      { label: 'Blog', href: '/blog/' },
      { label: 'FAQ', href: '/technical/faq/' }
    ]
  },
  { label: 'About Us', href: '/about/' },
  { label: 'Contact', href: '/contact/' }
];

export const productCategories = [
  {
    title: 'Bitumen Membranes',
    slug: 'bitumen-membranes',
    href: '/categories/bitumen-membranes/',
    image: 'https://img.tyuanwaterproof.com/cat-bitumen-membranes.webp',
    description: 'SBS/APP modified bitumen and self-adhesive waterproofing membranes for durable roofing and underground projects.',
    items: [
      { title: 'SBS Bitumen Membrane', href: '/products/sbs-bitumen-waterproofing-membrane-manufacturer/' },
      { title: 'Self-Adhesive Membrane', href: '/products/self-adhesive-bitumen-waterproofing-membrane-wholesale/' },
      { title: 'APP Modified Bitumen', href: '/products/app-modified-bitumen-waterproofing-membrane-manufacturer/' },
      { title: 'Asphalt Roofing Felt', href: '/products/asphalt-roofing-felt-manufacturer/' }
    ]
  },
  {
    title: 'Polymer Membranes',
    slug: 'polymer-membranes',
    href: '/categories/polymer-membranes/',
    image: 'https://img.tyuanwaterproof.com/cat-polymer-membranes.webp',
    description: 'Advanced PVC, TPO, and HDPE membranes for high-end engineering.',
    items: [
      { title: 'TPO Membrane', href: '/products/tpo-waterproofing-membrane-manufacturer/' },
      { title: 'PVC Membrane', href: '/products/pvc-waterproofing-membrane-manufacturer/' },
      { title: 'EPDM Membrane', href: '/products/epdm-waterproofing-membrane-wholesale/' },
      { title: 'PP-PE Composite Membrane', href: '/products/pp-pe-composite-membrane-factory/' },
      { title: 'Pre-applied HDPE Membrane', href: '/products/pre-applied-hdpe-membrane-supplier/' }
    ]
  },
  {
    title: 'Waterproof Coatings',
    slug: 'waterproof-coatings',
    href: '/categories/waterproof-coatings/',
    image: 'https://img.tyuanwaterproof.com/cat-waterproof-coatings-v2.webp',
    description: 'Polyurethane liquid-applied coatings for complex structures.',
    items: [
      { title: 'Polyurethane Coating', href: '/products/polyurethane-waterproof-coating-factory/' },
      { title: 'JS Cementitious Coating', href: '/products/polymer-cement-js-waterproof-coating-factory/' }
    ]
  },
  {
    title: 'Waterproof Tapes',
    slug: 'waterproof-tapes',
    href: '/categories/waterproof-tapes/',
    image: 'https://img.tyuanwaterproof.com/cat-waterproof-tapes-v2.webp?v=2',
    description: 'Butyl and bitumen self-adhesive tapes for joints and repairs.',
    items: [
      { title: 'Butyl Tape', href: '/products/butyl-waterproof-sealing-tape-supplier/' },
      { title: 'Bitumen Tape', href: '/products/self-adhesive-bitumen-tape-wholesale/' }
    ]
  },
  {
    title: 'Asphalt Shingles',
    slug: 'asphalt-shingles',
    href: '/categories/asphalt-shingles/',
    image: 'https://img.tyuanwaterproof.com/cat-asphalt-shingles.webp',
    description: 'Artistic and durable roofing shingles for residential buildings.',
    items: [
      { title: 'Laminated Asphalt Shingles', href: '/products/laminated-asphalt-shingles-manufacturer/' },
      { title: '3-Tab Asphalt Shingles', href: '/products/3-tab-asphalt-shingles-wholesale/' },
      { title: 'Artistic Asphalt Shingles', href: '/products/artistic-asphalt-shingles-supplier/' }
    ]
  },
  {
    title: 'Geosynthetics',
    slug: 'geosynthetics',
    href: '/categories/geosynthetics/',
    image: 'https://img.tyuanwaterproof.com/products/hdpe-geomembrane-liner-roll.webp?v=2',
    description: 'Geomembranes and geotextiles for environmental and infrastructure projects.',
    items: [
      { title: 'Geomembrane', href: '/products/hdpe-geomembrane-liner-manufacturer/' },
      { title: 'Geotextile', href: '/products/geotextile-fabric-manufacturer/' }
    ]
  },
  {
    title: 'Roofing Accessories',
    slug: 'roofing-accessories',
    href: '/categories/roofing-accessories/',
    image: 'https://img.tyuanwaterproof.com/products/tpo-walkway-pad-main.webp',
    description: 'TPO walkway pads and protective accessories for single-ply membrane roofing systems.',
    items: [
      { title: 'TPO Walkway Pad', href: '/products/tpo-walkway-pad-manufacturer/' }
    ]
  }
];

// The quote forms use stable English values, with localized option labels.
export const inquiryCategories = [
  ...productCategories.map(({ slug, title }) => ({ slug, title })),
  { slug: 'other', title: 'Other Waterproof Products' },
];

export const applications = [
  {
    title: 'Roof Waterproofing',
    slug: 'roof-waterproofing',
    image: 'https://img.tyuanwaterproof.com/app-roof-waterproofing.webp',
    summary: 'Solutions for flat, pitched, industrial and civil roofs.',
    products: ['SBS Modified Bitumen', 'TPO Membrane', 'PVC Membrane']
  },
  {
    title: 'Underground Waterproofing',
    slug: 'underground-waterproofing',
    image: 'https://img.tyuanwaterproof.com/app-underground-waterproofing.webp',
    summary: 'Heavy-duty protection for foundations, underground walls and basements.',
    products: ['Self-Adhesive Bitumen', 'Pre-applied HDPE', 'Polyurethane Coating']
  },
  {
    title: 'Tunnel Waterproofing',
    slug: 'tunnel-waterproofing',
    image: 'https://img.tyuanwaterproof.com/app-tunnel-waterproofing.webp',
    summary: 'High-pressure resistant membranes for subway and infrastructure projects.',
    products: ['PVC Membrane', 'HDPE Membrane', 'SBS Membrane']
  },
  {
    title: 'Bridge & Infrastructure',
    slug: 'bridge-infrastructure',
    image: 'https://img.tyuanwaterproof.com/app-bridge-infrastructure.webp',
    summary: 'Waterproofing systems for highway bridges, railways and municipal engineering.',
    products: ['Bitumen Tape', 'Polyurethane Coating', 'SBS Membrane']
  },
  {
    title: 'Industrial Building',
    slug: 'industrial-building',
    image: 'https://img.tyuanwaterproof.com/app-industrial-building.webp',
    summary: 'Comprehensive waterproofing for warehouses, logistics centers and steel structures.',
    products: ['TPO Membrane', 'PVC Membrane', 'Self-Adhesive Tape']
  },
  {
    title: 'Joint & Detail Sealing',
    slug: 'joint-detail-sealing',
    image: 'https://img.tyuanwaterproof.com/app-joint-detail-sealing.webp',
    summary: 'Professional sealing for expansion joints, structural cracks and laps.',
    products: ['Butyl Tape', 'Bitumen Tape', 'TPE Tape']
  },
  {
    title: 'Bathroom Waterproofing',
    slug: 'bathroom-waterproofing',
    image: 'https://img.tyuanwaterproof.com/app-bathroom-waterproofing.webp',
    summary: 'Liquid-applied coatings for wet areas, shower rooms and balconies.',
    products: ['JS Coating', 'PU Coating', 'Butyl Tape']
  }
];

export const stats = [
  { value: '30+', label: 'Years Experience' },
  { value: '5', label: 'Production Lines' },
  { value: '50+', label: 'Countries Exported' },
  { value: 'OEM/ODM', label: 'Service' },
  { value: 'Within 1', label: 'Business Day Reply' }
];
;
