import type { CardConfig, RepoSettings } from './card.ts';

// Shapes of the JSON the server's /api routes return to the editor.

export interface Me {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
  // False once GitHub has rejected the stored token. Cards then keep updating
  // through the site's GitHub App when it has one (backupAccess), otherwise they
  // show cached data until the owner signs in again.
  tokenValid: boolean;
  backupAccess: boolean;
  // The site's public address (BASE_URL), for the card links shown in the editor.
  baseUrl: string;
}

// Who runs the site, for the imprint and privacy pages. Fields are empty when
// the operator has not set them.
export interface LegalInfo {
  name: string;
  address: string;
  email: string;
  hosting: string;
  // Whether the site has its own GitHub App to read public data with when
  // GitHub refuses an owner's token; the privacy page says so.
  backupAccess: boolean;
}

// Site-wide totals for the public stats page. Only counts, never anything about
// a single account. Deleted accounts and cards are not counted.
export interface SiteStats {
  generatedAt: number;
  totals: { users: number; cards: number; widgets: number };
  // The last 30 days, oldest first; days are UTC dates (YYYY-MM-DD).
  daily: { day: string; users: number; cards: number }[];
  // Most used first. Widgets are counted per widget, themes and fonts per card.
  widgets: { id: string; count: number }[];
  themes: { id: string; count: number }[];
  fonts: { id: string; count: number }[];
  activity: {
    // Accounts that signed in or changed a card in the last 7 or 30 days.
    active7: number;
    active30: number;
    // Sign-ins that have not expired or been ended.
    sessions: number;
    cardsEdited7: number;
  };
}

export interface RepoListItem {
  fullName: string;
  description: string | null;
  isFork: boolean;
  isArchived: boolean;
  stars: number;
  pushedAt: string;
  primaryLanguage: { name: string; color: string | null } | null;
  languages: string[];
  // True when the signed-in user owns the repo (not via an organisation).
  owned: boolean;
  settings: RepoSettings;
}

export interface CardRecord {
  id: string;
  config: CardConfig;
  createdAt: number;
  updatedAt: number;
}

export interface ApiError {
  error: string;
  details?: string[];
}
