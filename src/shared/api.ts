import type { CardConfig, RepoSettings } from './card.ts';

// Shapes of the JSON the server's /api routes return to the editor.

export interface Me {
  id: number;
  login: string;
  name: string | null;
  avatarUrl: string;
  // False once GitHub has rejected the stored token; cards then show cached data
  // until the owner signs in again.
  tokenValid: boolean;
  // The site's public address (BASE_URL), for the card links shown in the editor.
  baseUrl: string;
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
