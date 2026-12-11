// Option fields describe every setting a card or widget has. The editor builds
// its forms from them and the server validates incoming configs with them, so a
// new option only has to be declared once.

export interface Choice {
  value: string;
  label: string;
}

interface FieldBase {
  key: string;
  label: string;
  help?: string;
}

export type Field =
  | (FieldBase & { kind: 'toggle'; default: boolean })
  | (FieldBase & { kind: 'select'; choices: Choice[]; default: string })
  | (FieldBase & { kind: 'number'; min: number; max: number; step?: number; default: number })
  | (FieldBase & { kind: 'checklist'; choices: Choice[]; default: string[] })
  | (FieldBase & { kind: 'text'; maxLength: number; default: string; placeholder?: string })
  | (FieldBase & { kind: 'textarea'; maxLength: number; default: string; placeholder?: string })
  | (FieldBase & { kind: 'tags'; maxItems: number; maxLength: number; default: string[]; placeholder?: string })
  // An empty string means "use the theme's colour".
  | (FieldBase & { kind: 'color'; default: string });

export type Values = Record<string, unknown>;

export interface Sanitized<T> {
  value: T;
  errors: string[];
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

export function defaults(fields: Field[]): Values {
  const out: Values = {};
  for (const f of fields) out[f.key] = Array.isArray(f.default) ? [...f.default] : f.default;
  return out;
}

/**
 * Checks `input` against `fields`. Unknown keys are dropped and missing keys get
 * their default. An invalid value is reported in `errors` and replaced by the
 * default, so stored configs from older versions still load while the API can
 * still refuse bad requests.
 */
export function sanitize(fields: Field[], input: unknown, path = ''): Sanitized<Values> {
  const source = input !== null && typeof input === 'object' && !Array.isArray(input) ? (input as Values) : {};
  const value: Values = {};
  const errors: string[] = [];
  for (const f of fields) {
    const raw = source[f.key];
    const name = path + f.key;
    if (raw === undefined) {
      value[f.key] = Array.isArray(f.default) ? [...f.default] : f.default;
      continue;
    }
    const result = check(f, raw);
    if (result.ok) {
      value[f.key] = result.value;
    } else {
      errors.push(`${name}: ${result.error}`);
      value[f.key] = Array.isArray(f.default) ? [...f.default] : f.default;
    }
  }
  return { value, errors };
}

type Check = { ok: true; value: unknown } | { ok: false; error: string };

function check(f: Field, raw: unknown): Check {
  switch (f.kind) {
    case 'toggle':
      return typeof raw === 'boolean' ? { ok: true, value: raw } : { ok: false, error: 'must be true or false' };
    case 'select':
      return typeof raw === 'string' && f.choices.some((c) => c.value === raw)
        ? { ok: true, value: raw }
        : { ok: false, error: `must be one of ${f.choices.map((c) => c.value).join(', ')}` };
    case 'number': {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return { ok: false, error: 'must be a number' };
      if (raw < f.min || raw > f.max) return { ok: false, error: `must be between ${f.min} and ${f.max}` };
      return { ok: true, value: raw };
    }
    case 'checklist': {
      if (!Array.isArray(raw)) return { ok: false, error: 'must be a list' };
      const allowed = new Set(f.choices.map((c) => c.value));
      if (!raw.every((v) => typeof v === 'string' && allowed.has(v))) {
        return { ok: false, error: `may only contain ${[...allowed].join(', ')}` };
      }
      // Keep the catalogue's order so the card does not depend on click order.
      const chosen = new Set(raw as string[]);
      return { ok: true, value: f.choices.map((c) => c.value).filter((v) => chosen.has(v)) };
    }
    case 'text':
    case 'textarea':
      if (typeof raw !== 'string') return { ok: false, error: 'must be text' };
      if (raw.length > f.maxLength) return { ok: false, error: `must be at most ${f.maxLength} characters` };
      return { ok: true, value: f.kind === 'text' ? raw.replace(/[\r\n]+/g, ' ') : raw.replace(/\r\n?/g, '\n') };
    case 'tags': {
      if (!Array.isArray(raw) || !raw.every((v) => typeof v === 'string')) return { ok: false, error: 'must be a list of text' };
      const items = [...new Set((raw as string[]).map((v) => v.trim()).filter(Boolean))];
      if (items.length > f.maxItems) return { ok: false, error: `may have at most ${f.maxItems} entries` };
      if (items.some((v) => v.length > f.maxLength)) return { ok: false, error: `entries must be at most ${f.maxLength} characters` };
      return { ok: true, value: items };
    }
    case 'color':
      return raw === '' || isHexColor(raw) ? { ok: true, value: raw } : { ok: false, error: 'must be a colour like #1f6feb' };
  }
}
