import { site } from '../data/site';

// Pages have localized URLs. The manufacturer and publisher are one company.
export const organizationReference = {
  '@type': 'Organization',
  '@id': site.url + '/#organization',
  name: site.title,
  alternateName: site.brand,
  url: site.url + '/',
  logo: site.url + '/logo.png',
};

export const organization = {
  ...organizationReference,
  email: site.email,
  telephone: site.phone,
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Weifang',
    addressRegion: 'Shandong',
    addressCountry: 'CN',
  },
  contactPoint: [{
    '@type': 'ContactPoint',
    contactType: 'sales',
    email: site.email,
    telephone: site.phone,
    areaServed: 'Worldwide',
    availableLanguage: ['en', 'zh'],
    url: 'https://wa.me/' + site.whatsapp.replace(/\D/g, ''),
  }],
};
