import { INDEXED_PATHS, pageMeta, SITE_NAME } from '../shared/pages.ts';
import { esc } from './render/svg.ts';

// What search engines and link previews read. The app draws its pages with
// JavaScript, which most crawlers and every link preview skip, so everything
// they need is written into the HTML the server sends.

// The preview image for shared links, in the size most sites show.
const PREVIEW_IMAGE = { path: '/og.png', width: 1200, height: 630, alt: 'The README.cards landing page with a sample stats card' };

/** The head tags of a page: title, description, search-engine rules and link previews. */
export function pageHead(path: string, baseUrl: string): string {
  const page = pageMeta(path);
  const url = `${baseUrl}${path}`;
  const tags = [
    `<title>${esc(page.title)}</title>`,
    `<meta name="description" content="${esc(page.description)}" />`,
    // A canonical link would contradict noindex, so a page gets one or the other.
    page.index ? `<link rel="canonical" href="${esc(url)}" />` : '<meta name="robots" content="noindex" />',
    '<meta property="og:type" content="website" />',
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${esc(page.title)}" />`,
    `<meta property="og:description" content="${esc(page.description)}" />`,
    `<meta property="og:url" content="${esc(url)}" />`,
    `<meta property="og:image" content="${esc(baseUrl + PREVIEW_IMAGE.path)}" />`,
    `<meta property="og:image:width" content="${PREVIEW_IMAGE.width}" />`,
    `<meta property="og:image:height" content="${PREVIEW_IMAGE.height}" />`,
    `<meta property="og:image:alt" content="${esc(PREVIEW_IMAGE.alt)}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
  ];
  if (path === '/') tags.push(structuredData(baseUrl, page.description));
  return tags.join('\n    ');
}

// Tells search engines the site's name and what it is. Google reads the
// WebSite part for the site name it shows above results; it has to be on the
// home page.
function structuredData(baseUrl: string, description: string): string {
  const home = `${baseUrl}/`;
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${home}#website`, name: SITE_NAME, alternateName: new URL(baseUrl).host, url: home },
      {
        '@type': 'WebApplication',
        name: SITE_NAME,
        url: home,
        description,
        applicationCategory: 'DeveloperApplication',
        operatingSystem: 'Any',
        browserRequirements: 'Requires JavaScript',
        isAccessibleForFree: true,
        image: baseUrl + PREVIEW_IMAGE.path,
      },
    ],
  };
  // JSON may hold "</script>"; escaping < keeps the browser from ending the
  // script early. Browsers never run this block, so the CSP does not apply.
  return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
}

/** Puts a page's head tags into the built index.html in place of its default title and description. */
export function withHead(html: string, head: string): string {
  // A function, so a "$" in the head is not read as a replacement pattern.
  return html.replace(/<meta name="description"[^>]*>\s*/, '').replace(/<title>[\s\S]*?<\/title>/, () => head);
}

// The API answers only scripts and the app, and sign-in leads to GitHub; the
// sample previews stay open because the landing page shows them. App pages are
// not blocked here: they carry noindex, which a crawler only sees if it may
// fetch them.
export function robotsTxt(baseUrl: string): string {
  return ['User-agent: *', 'Disallow: /api/', 'Allow: /api/samples/', 'Disallow: /auth/', '', `Sitemap: ${baseUrl}/sitemap.xml`, ''].join('\n');
}

export function sitemapXml(baseUrl: string): string {
  const urls = INDEXED_PATHS.map((path) => `  <url><loc>${esc(baseUrl + path)}</loc></url>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}
