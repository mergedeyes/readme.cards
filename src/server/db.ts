import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sanitizeCard, sanitizeRepoSettings, type CardConfig, type RepoSettings } from '../shared/card.ts';

export interface UserRow {
  id: number;
  login: string;
  name: string | null;
  avatar_url: string;
  token: string;
  token_valid: number;
}

export interface CardRow {
  id: string;
  user_id: number;
  config: CardConfig;
  created_at: number;
  updated_at: number;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  login TEXT NOT NULL,
  name TEXT,
  avatar_url TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL,
  token_valid INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  config TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS cards_by_user ON cards(user_id, updated_at);
CREATE TABLE IF NOT EXISTS repo_settings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  repo TEXT NOT NULL,
  settings TEXT NOT NULL,
  PRIMARY KEY (user_id, repo)
);
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  fresh_until INTEGER NOT NULL,
  keep_until INTEGER NOT NULL
);
`;

export type Db = ReturnType<typeof openDb>;

export function openDb(path: string) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  db.exec('PRAGMA user_version = 1');

  const now = () => Date.now();
  const parseCard = (row: Record<string, unknown>): CardRow => ({
    id: row.id as string,
    user_id: row.user_id as number,
    // Stored configs went through validation when saved; running them through
    // it again fills in options that were added to widgets since then.
    config: sanitizeCard(JSON.parse(row.config as string)).value,
    created_at: row.created_at as number,
    updated_at: row.updated_at as number,
  });

  const stmt = {
    upsertUser: db.prepare(`INSERT INTO users (id, login, name, avatar_url, token, token_valid, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET login = excluded.login, name = excluded.name, avatar_url = excluded.avatar_url,
        token = excluded.token, token_valid = 1, updated_at = excluded.updated_at`),
    getUser: db.prepare('SELECT id, login, name, avatar_url, token, token_valid FROM users WHERE id = ?'),
    markTokenInvalid: db.prepare('UPDATE users SET token_valid = 0, updated_at = ? WHERE id = ?'),
    deleteUser: db.prepare('DELETE FROM users WHERE id = ?'),
    insertSession: db.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)'),
    getSession: db.prepare(`SELECT u.id, u.login, u.name, u.avatar_url, u.token, u.token_valid FROM sessions s
      JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?`),
    deleteSession: db.prepare('DELETE FROM sessions WHERE id = ?'),
    listCards: db.prepare('SELECT * FROM cards WHERE user_id = ? ORDER BY updated_at DESC'),
    countCards: db.prepare('SELECT COUNT(*) AS n FROM cards WHERE user_id = ?'),
    getCard: db.prepare('SELECT * FROM cards WHERE id = ?'),
    insertCard: db.prepare('INSERT INTO cards (id, user_id, config, created_at, updated_at) VALUES (?, ?, ?, ?, ?)'),
    updateCard: db.prepare('UPDATE cards SET config = ?, updated_at = ? WHERE id = ? AND user_id = ?'),
    deleteCard: db.prepare('DELETE FROM cards WHERE id = ? AND user_id = ?'),
    getRepoSettings: db.prepare('SELECT settings FROM repo_settings WHERE user_id = ? AND repo = ?'),
    listRepoSettings: db.prepare('SELECT repo, settings FROM repo_settings WHERE user_id = ?'),
    putRepoSettings: db.prepare(`INSERT INTO repo_settings (user_id, repo, settings) VALUES (?, ?, ?)
      ON CONFLICT(user_id, repo) DO UPDATE SET settings = excluded.settings`),
    getCache: db.prepare('SELECT value, fresh_until, keep_until FROM cache WHERE key = ?'),
    putCache: db.prepare(`INSERT INTO cache (key, value, fresh_until, keep_until) VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, fresh_until = excluded.fresh_until, keep_until = excluded.keep_until`),
    deleteCache: db.prepare('DELETE FROM cache WHERE key = ?'),
    pruneCache: db.prepare('DELETE FROM cache WHERE keep_until < ?'),
    pruneSessions: db.prepare('DELETE FROM sessions WHERE expires_at < ?'),
    // Site-wide totals for the public stats page. Days are UTC.
    countAllUsers: db.prepare('SELECT COUNT(*) AS n FROM users'),
    countAllCards: db.prepare('SELECT COUNT(*) AS n FROM cards'),
    newUsersPerDay: db.prepare("SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM users WHERE created_at >= ? GROUP BY day"),
    newCardsPerDay: db.prepare("SELECT date(created_at / 1000, 'unixepoch') AS day, COUNT(*) AS n FROM cards WHERE created_at >= ? GROUP BY day"),
    allCardConfigs: db.prepare('SELECT config FROM cards'),
    // users.updated_at changes on every sign-in.
    activeUsers: db.prepare('SELECT COUNT(*) AS n FROM users WHERE updated_at >= ? OR id IN (SELECT user_id FROM cards WHERE updated_at >= ?)'),
    openSessions: db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?'),
    cardsEditedSince: db.prepare('SELECT COUNT(*) AS n FROM cards WHERE updated_at >= ?'),
  };

  return {
    raw: db,
    close: () => db.close(),

    upsertUser(user: { id: number; login: string; name: string | null; avatarUrl: string; token: string }) {
      const t = now();
      stmt.upsertUser.run(user.id, user.login, user.name, user.avatarUrl, user.token, t, t);
    },
    getUser: (id: number) => stmt.getUser.get(id) as UserRow | undefined,
    markTokenInvalid: (id: number) => void stmt.markTokenInvalid.run(now(), id),
    deleteUser: (id: number) => void stmt.deleteUser.run(id),

    createSession(idHash: string, userId: number, ttlMs: number) {
      const t = now();
      stmt.insertSession.run(idHash, userId, t, t + ttlMs);
    },
    sessionUser: (idHash: string) => stmt.getSession.get(idHash, now()) as UserRow | undefined,
    deleteSession: (idHash: string) => void stmt.deleteSession.run(idHash),

    listCards: (userId: number) => (stmt.listCards.all(userId) as Record<string, unknown>[]).map(parseCard),
    countCards: (userId: number) => (stmt.countCards.get(userId) as { n: number }).n,
    getCard(id: string): CardRow | undefined {
      const row = stmt.getCard.get(id) as Record<string, unknown> | undefined;
      return row ? parseCard(row) : undefined;
    },
    insertCards(userId: number, cards: { id: string; config: CardConfig }[]) {
      const t = now();
      db.exec('BEGIN');
      try {
        for (const c of cards) stmt.insertCard.run(c.id, userId, JSON.stringify(c.config), t, t);
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
      return t;
    },
    updateCard(id: string, userId: number, config: CardConfig): number | null {
      const t = now();
      const result = stmt.updateCard.run(JSON.stringify(config), t, id, userId);
      return result.changes > 0 ? t : null;
    },
    deleteCard: (id: string, userId: number) => stmt.deleteCard.run(id, userId).changes > 0,

    getRepoSettings(userId: number, repo: string): RepoSettings {
      const row = stmt.getRepoSettings.get(userId, repo.toLowerCase()) as { settings: string } | undefined;
      return sanitizeRepoSettings(row ? JSON.parse(row.settings) : {}).value;
    },
    listRepoSettings(userId: number): Map<string, RepoSettings> {
      const rows = stmt.listRepoSettings.all(userId) as { repo: string; settings: string }[];
      return new Map(rows.map((r) => [r.repo, sanitizeRepoSettings(JSON.parse(r.settings)).value]));
    },
    putRepoSettings: (userId: number, repo: string, settings: RepoSettings) =>
      void stmt.putRepoSettings.run(userId, repo.toLowerCase(), JSON.stringify(settings)),

    getCache: (key: string) => stmt.getCache.get(key) as { value: string; fresh_until: number; keep_until: number } | undefined,
    putCache: (key: string, value: string, freshUntil: number, keepUntil: number) => void stmt.putCache.run(key, value, freshUntil, keepUntil),
    deleteCache: (key: string) => void stmt.deleteCache.run(key),

    siteCounts() {
      return { users: (stmt.countAllUsers.get() as { n: number }).n, cards: (stmt.countAllCards.get() as { n: number }).n };
    },
    newPerDay(since: number) {
      return {
        users: stmt.newUsersPerDay.all(since) as { day: string; n: number }[],
        cards: stmt.newCardsPerDay.all(since) as { day: string; n: number }[],
      };
    },
    // Card configs one at a time, so counting widgets does not load every card at once.
    *cardConfigs(): Generator<string> {
      for (const row of stmt.allCardConfigs.iterate() as Iterable<{ config: string }>) yield row.config;
    },
    activeUsers: (since: number) => (stmt.activeUsers.get(since, since) as { n: number }).n,
    openSessions: () => (stmt.openSessions.get(now()) as { n: number }).n,
    cardsEditedSince: (since: number) => (stmt.cardsEditedSince.get(since) as { n: number }).n,

    prune() {
      const t = now();
      stmt.pruneCache.run(t);
      stmt.pruneSessions.run(t);
    },
  };
}
