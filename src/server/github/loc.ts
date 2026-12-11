import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip } from 'node:zlib';
import tar from 'tar-stream';
import { detectLanguage } from './languages.ts';
import type { LocLanguage, LocResult } from './types.ts';

// Counts lines of code in a repository tarball as GitHub serves it
// (gzip-compressed tar, every path prefixed with "owner-repo-sha/"). Files are
// streamed, never written to disk.

export interface LocOptions {
  sha: string;
  // Languages GitHub reports for the repo, to settle ambiguous extensions.
  hints: string[];
  hiddenLanguages: string[];
  ignore: string[];
  includeData: boolean;
}

// Dependency folders, build output, minified bundles and lock files: Linguist
// treats these as vendored or generated, and they would swamp the real code.
const SKIP_PATHS = [
  /(^|\/)(node_modules|bower_components|jspm_packages|vendor|vendors|third[_-]?party|Pods|Carthage|\.yarn|\.pnpm-store|__pycache__|\.venv|venv|site-packages|\.git)\//i,
  /(^|\/)dist\//,
  /\.min\.(js|css|mjs)$/i,
  /(^|\/)(package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|Cargo\.lock|composer\.lock|Gemfile\.lock|poetry\.lock|uv\.lock|go\.sum|flake\.lock)$/,
];

// Files this large are nearly always generated data rather than written code.
const MAX_FILE_BYTES = 1024 * 1024;
const SNIFF_BYTES = 8000;

export function globToRegExp(glob: string): RegExp {
  let pattern = glob.trim().replace(/^\.\//, '');
  const anchored = pattern.startsWith('/') || pattern.replace(/\/$/, '').includes('/');
  pattern = pattern.replace(/^\//, '');
  if (pattern.endsWith('/')) pattern += '**';
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i]!;
    if (ch === '*') {
      if (pattern[i + 1] === '*') {
        // "**/" matches any number of folders, including none.
        if (pattern[i + 2] === '/') {
          re += '(?:.*/)?';
          i += 2;
        } else {
          re += '.*';
          i += 1;
        }
      } else {
        re += '[^/]*';
      }
    } else if (ch === '?') {
      re += '[^/]';
    } else {
      re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  // Like .gitignore: a pattern without a slash matches at any depth, and a
  // folder pattern also matches everything inside it.
  return new RegExp(`${anchored ? '^' : '(^|/)'}${re}(/.*)?$`);
}

export async function countTarball(source: Readable, opts: LocOptions): Promise<LocResult> {
  const hints = new Set(opts.hints);
  const hidden = new Set(opts.hiddenLanguages.map((l) => l.toLowerCase()));
  const ignore = opts.ignore.map(globToRegExp);
  const perLanguage = new Map<string, LocLanguage>();
  let skippedFiles = 0;

  const extract = tar.extract();
  const piping = pipeline(source, createGunzip(), extract);
  // pipeline's own rejection is awaited below; this stops an early failure from
  // also being reported as unhandled.
  piping.catch(() => {});

  for await (const entry of extract) {
    const { header } = entry;
    const path = header.name.replace(/^[^/]*\//, '');
    const language = header.type === 'file' && path ? detectLanguage(path, hints) : undefined;
    const counted =
      language !== undefined &&
      (opts.includeData || language.type === 'programming' || language.type === 'markup') &&
      !hidden.has(language.name.toLowerCase()) &&
      !SKIP_PATHS.some((re) => re.test(path)) &&
      !ignore.some((re) => re.test(path));

    if (!counted || (header.size ?? 0) > MAX_FILE_BYTES) {
      if (header.type === 'file' && language) skippedFiles++;
      // The next entry only arrives once this one has been read to the end.
      for await (const _ of entry);
      continue;
    }

    let lines = 0;
    let code = 0;
    let sniffed = 0;
    let binary = false;
    let lineHasContent = false;
    let lastByte = 10;
    for await (const chunk of entry as AsyncIterable<Buffer>) {
      if (binary) continue;
      for (let i = 0; i < chunk.length; i++) {
        const b = chunk[i]!;
        if (sniffed < SNIFF_BYTES) {
          sniffed++;
          if (b === 0) {
            binary = true;
            break;
          }
        }
        if (b === 10) {
          lines++;
          if (lineHasContent) code++;
          lineHasContent = false;
        } else if (b !== 32 && b !== 9 && b !== 13) {
          lineHasContent = true;
        }
        lastByte = b;
      }
    }
    if (binary) {
      skippedFiles++;
      continue;
    }
    if (lastByte !== 10) {
      lines++;
      if (lineHasContent) code++;
    }
    const stats = perLanguage.get(language.name) ?? { name: language.name, color: language.color, files: 0, lines: 0, code: 0 };
    stats.files++;
    stats.lines += lines;
    stats.code += code;
    perLanguage.set(language.name, stats);
  }
  await piping;

  const languages = [...perLanguage.values()].sort((a, b) => b.code - a.code);
  return {
    sha: opts.sha,
    files: languages.reduce((n, l) => n + l.files, 0),
    lines: languages.reduce((n, l) => n + l.lines, 0),
    code: languages.reduce((n, l) => n + l.code, 0),
    skippedFiles,
    languages,
  };
}
