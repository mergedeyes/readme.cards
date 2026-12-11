import * as linguist from 'linguist-languages';

// Maps file names to languages using GitHub Linguist's data (the same names and
// colours GitHub shows), for counting lines of code.

export type LanguageType = 'programming' | 'markup' | 'data' | 'prose';

interface LanguageInfo {
  name: string;
  type: LanguageType;
  color: string | null;
}

interface LinguistEntry {
  name: string;
  type: LanguageType;
  color?: string;
  extensions?: string[];
  filenames?: string[];
}

const byName = new Map<string, LanguageInfo>();
const byExtension = new Map<string, string[]>();
const byFilename = new Map<string, string[]>();

for (const entry of Object.values(linguist) as unknown[]) {
  if (!entry || typeof entry !== 'object' || !('name' in entry)) continue;
  const lang = entry as LinguistEntry;
  byName.set(lang.name, { name: lang.name, type: lang.type, color: lang.color ?? null });
  for (const ext of lang.extensions ?? []) {
    const key = ext.toLowerCase();
    byExtension.set(key, [...(byExtension.get(key) ?? []), lang.name]);
  }
  for (const file of lang.filenames ?? []) byFilename.set(file, [...(byFilename.get(file) ?? []), lang.name]);
}

// When an extension belongs to several languages and the repo's own language
// list does not settle it, the first of these that matches wins. Without it
// every .md file would count as "GCC Machine Description".
const PREFERRED = [
  'Markdown', 'TypeScript', 'TSX', 'JavaScript', 'Rust', 'C', 'C++', 'Objective-C', 'Perl', 'C#', 'SQL', 'F#', 'R',
  'PHP', 'YAML', 'JSON', 'HTML', 'Text', 'INI', 'Verilog', 'GLSL', 'Python', 'Shell', 'XML',
];

export function languageInfo(name: string): LanguageInfo | undefined {
  return byName.get(name);
}

export function languageColor(name: string): string | null {
  return byName.get(name)?.color ?? null;
}

/**
 * The language of a file, or undefined if Linguist does not know it. `hints`
 * are the languages GitHub reports for the repo; they settle ambiguous
 * extensions such as .h (C or C++) the way GitHub does for that repo.
 */
export function detectLanguage(path: string, hints: ReadonlySet<string> = new Set()): LanguageInfo | undefined {
  const base = path.slice(path.lastIndexOf('/') + 1);
  let candidates = byFilename.get(base);
  if (!candidates) {
    const lower = base.toLowerCase();
    // Try the longest extension first, so "x.blade.php" finds Blade before PHP.
    for (let i = lower.indexOf('.', 1); i !== -1; i = lower.indexOf('.', i + 1)) {
      candidates = byExtension.get(lower.slice(i));
      if (candidates) break;
    }
  }
  if (!candidates?.length) return undefined;
  const pick =
    candidates.find((c) => hints.has(c)) ??
    PREFERRED.find((p) => candidates.includes(p)) ??
    candidates.find((c) => byName.get(c)?.type === 'programming') ??
    candidates[0]!;
  return byName.get(pick);
}
