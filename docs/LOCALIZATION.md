# Full-page localization in six translated languages

English is the only layout/content source. Thai `/th/`, Vietnamese `/vi/`, Spanish `/es/` Brazilian Portuguese `/pt-br/`, French `/fr/` and Arabic `/ar/` each
mirror the published English pages for products, categories, applications, projects,
blog articles and pagination, technical resources, contact/about, policies and
the sitemap. `src/i18n/page-paths.json` is the full
manifest. The build rejects a newly published English page missing from it.

## Rendering contract

`src/i18n/localize-html.mjs`, registered last in `astro.config.mjs`, runs after
Astro renders the English pages. It parses each corresponding English document
and emits its localized counterpart, retaining layout classes, module IDs,
images/srcsets, tables/rows, data attributes and interaction scripts. It replaces
visible copy, accessibility labels, metadata and structured-data text; adjusts
canonical/OG URLs, supported internal links and language switchers; and adds
locale-specific inquiry messages and a hidden Language field. No client-side
translation service is loaded. The old simplified buyer-guide template is gone.

The locale catch-all registers routes and sitemap entries; it is not a separate
design. Use `npm run build` then `npm run preview` to inspect localized pages.
The English development server alone does not run the post-build localization.

## Translation sources

- `full-th.json`, `full-vi.json`, `full-es.json`, `full-pt-br.json`, `full-fr.json` and `full-ar.json`: checked-in full-copy dictionaries.
- `full-overrides.json`: curated UI/terminology and technical translations.
- `scripts/finalize-localization.mjs`: applies those overrides and terminology fixes.
- `scripts/extract-localization.mjs`: collects current English strings from `dist`.
- `scripts/translate-full-pages.py`: optional offline, resumable machine-translation
  preparation using Google's translation service. It sends public page text only;
  protects numbers, units and identifiers; never runs in production. This requires
  Python and requests only when refreshing dictionaries, not for deployment.
- `scripts/apply-translation-review.py`: applies saved Microsoft Translator
  browser review results during preparation. The expansion's initial offline
  machine drafts were replaced through the normal translation UI and curated
  overrides. Review caches and model files are not deployment dependencies.
- `scripts/audit-localization.mjs`: checks webpage and PDF dictionaries for
  missing strings, numeric/sign/unit parity and unintended writing systems.
- `scripts/localize-downloads.py`: builds Thai/Vietnamese/Spanish/Brazilian Portuguese/French/Arabic reading editions of all
  five first-party PDF resources. Full translated text appears first, followed
  by the complete unchanged English source appendix including original diagrams,
  tables and photographs. `pdf-th.json` / `pdf-vi.json` / `pdf-es.json` / `pdf-pt-br.json` / `pdf-fr.json` / `pdf-ar.json` hold their translated copy.
  Original English downloads remain available; localized pages link to
  `/docs/th/`, `/docs/vi/` `/docs/es/` `/docs/pt-br/`, `/docs/fr/` or `/docs/ar/`. Third-party reference PDFs retain their source URLs.
  Product photography, packaging print and original certificates are unchanged.

Initial full-copy translation is machine-assisted, with targeted terminology and
technical corrections. Native-language technical proofreading is still pending;
do not represent this as certified translation.

Builds fail on missing strings rather than silently publishing mixed-language
pages. For English content edits, render English output with the localization
integration temporarily disabled if needed, extract new strings, translate and
review them, finalize dictionaries, restore the integration, and build again.
Never remove modules or technical rows to work around missing translations.

## Verification

Use Node.js 24 (see `.nvmrc`). Run `npm ci`, `npm run check` and `npm run build`.
The build runs the parity check for every localized page. It covers
module IDs, layout classes, source image sets, table/row counts, technical numbers
and measurement units, interaction scripts, canonical/alternate URLs, supported
links and inquiry locale fields. The current result is written to
`.astro/validation/localization.json`. IndexNow submission requires
`INDEXNOW_ENABLED=1`. CI sets it to `0`. Browser QA also covers desktop/mobile home/product
layouts, gallery switching, catalog filtering, cross-language links and inquiry
preselection without submitting a production message.

Every language URL has its own canonical and reciprocal language alternates,
including `x-default`. Read the current sitemap URL count from the generated
`dist/sitemap-0.xml`. Keep the existing Formspree endpoint, Turnstile,
field names and option values compatible with the English inquiry flow.

Spanish uses broadly understood Latin American purchasing terminology (cotización), with generic `es` language targeting. The Spanish flag identifies the language picker; it does not restrict search targeting to Spain. Original English layout and technical data remain the source.

Brazilian Portuguese uses the `pt-br` route/language tag and Brazilian flag, with native purchasing vocabulary such as orçamento and manta asfáltica. Language tags are case-insensitive; `pt-br` denotes Brazilian Portuguese.

Arabic uses `dir="rtl"` with isolated Latin model codes, standards, dimensions and numeric values. Technical table cells without Arabic retain LTR direction. Download editions use Arabic shaping and direction isolation for technical values.
