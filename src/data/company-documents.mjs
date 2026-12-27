// The named scans are public originals. Local copies generate previews only.
// Keep sample certificate and report IDs together, as printed on each scan.
const host = 'https://img.tyuanwaterproof.com/certs/';
export const companyDocuments = [
  {
    title: 'ISO 9001:2015',
    label: 'Quality management',
    alt: 'ISO 9001:2015 certificate',
    src: host + 'iso-9001-2015-en.webp?v=5',
    local: '/certs/iso-9001-2015-en.webp',
  },
  {
    title: 'ISO 14001:2015',
    label: 'Environmental management',
    alt: 'ISO 14001:2015 certificate',
    src: host + 'iso-14001-2015.webp?v=4',
    local: '/certs/iso-14001-2015.webp',
  },
  {
    title: 'ISO 45001:2018',
    label: 'Occupational health and safety',
    alt: 'ISO 45001:2018 certificate',
    src: host + 'iso-45001-2018.webp?v=4',
    local: '/certs/iso-45001-2018.webp',
  },
  {
    title: 'RoHS',
    label: 'Membrane sample',
    alt: 'RoHS certificate for the membrane sample',
    src: host + 'ce-membrane-cert.webp',
    local: '/certs/ce-rohs-membrane.webp',
    certificate: 'NB202412932',
    report: 'NB20241216876',
  },
  {
    title: 'RoHS',
    label: 'Coating sample',
    alt: 'RoHS certificate for the coating sample',
    src: host + 'ce-rohs-coating.webp',
    local: '/certs/ce-rohs-coating.webp',
    certificate: 'NB202412931',
    report: 'NB20241216877',
  },
];
