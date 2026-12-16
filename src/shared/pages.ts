// Titles, descriptions and search-engine rules of the pages the app serves.
// The server writes them into the HTML it sends, so search engines and link
// previews get them without running the app; the app uses the same titles
// when it switches pages.

export const SITE_NAME = 'README.cards';

export interface PageMeta {
  title: string;
  description: string;
  // Whether search engines may list the page.
  index: boolean;
}

const HOME: PageMeta = {
  title: 'README.cards: GitHub stats cards for your profile and repos',
  description:
    'Build GitHub stats cards for your profile and every repo: languages, lines of code, contributors, GitHub Actions, streaks and more, as live SVG links for your README.',
  index: true,
};

// The legal pages bring no visitors from search, and the imprint holds the
// operator's name and address, so they are kept out of search results.
const PAGES: Record<string, PageMeta> = {
  '/': HOME,
  '/stats': {
    title: `Stats · ${SITE_NAME}`,
    description: `Live totals of ${SITE_NAME}: users, cards and widgets, new cards per day, and the most used widgets, themes and fonts.`,
    index: true,
  },
  '/imprint': { title: `Imprint · ${SITE_NAME}`, description: `Who runs ${SITE_NAME}.`, index: false },
  '/privacy': { title: `Privacy policy · ${SITE_NAME}`, description: `What ${SITE_NAME} stores about you, and why.`, index: false },
  '/terms': { title: `Terms of service · ${SITE_NAME}`, description: `The rules for using ${SITE_NAME}.`, index: false },
};

/**
 * The details of a page. Every other path belongs to the signed-in app, which
 * shows signed-out visitors (and so every crawler) the landing page: those get
 * the landing page's details but are not listed, so the landing page does not
 * turn up once for every app address.
 */
export function pageMeta(path: string): PageMeta {
  return PAGES[path] ?? { ...HOME, index: false };
}

/** The paths search engines may list, for the sitemap. */
export const INDEXED_PATHS = Object.keys(PAGES).filter((path) => PAGES[path]!.index);
