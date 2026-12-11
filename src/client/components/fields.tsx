import { useState } from 'preact/hooks';
import type { Field, Values } from '../../shared/fields.ts';

// Form controls generated from the shared field descriptions, so every widget
// option shows up in the editor without page-specific code.

function Help({ text }: { text?: string }) {
  return text ? <span class="help">{text}</span> : null;
}

export function TagsInput(props: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; suggestions?: string[]; maxItems: number }) {
  const [draft, setDraft] = useState('');
  const [listId] = useState(() => `tags-${Math.random().toString(36).slice(2, 8)}`);
  const add = (raw: string) => {
    const v = raw.trim();
    if (!v || props.value.includes(v) || props.value.length >= props.maxItems) return;
    props.onChange([...props.value, v]);
    setDraft('');
  };
  return (
    <div class="tags">
      {props.value.map((t) => (
        <span class="tag" key={t}>
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => props.onChange(props.value.filter((x) => x !== t))}>
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        value={draft}
        list={props.suggestions?.length ? listId : undefined}
        placeholder={props.value.length ? '' : props.placeholder}
        onInput={(e) => {
          const v = e.currentTarget.value;
          // Picking a suggestion fills the whole value at once; take it as a tag.
          if (props.suggestions?.includes(v)) add(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add(draft);
          } else if (e.key === 'Backspace' && !draft && props.value.length) {
            props.onChange(props.value.slice(0, -1));
          }
        }}
        onBlur={() => add(draft)}
      />
      {props.suggestions?.length ? (
        <datalist id={listId}>
          {props.suggestions
            .filter((s) => !props.value.includes(s))
            .map((s) => (
              <option value={s} key={s} />
            ))}
        </datalist>
      ) : null}
    </div>
  );
}

export function ColorInput(props: { value: string; fallback: string; onChange: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <div class="color-row">
      <input type="color" value={props.value || props.fallback} onInput={(e) => props.onChange(e.currentTarget.value)} />
      <input
        type="text"
        value={draft ?? props.value}
        placeholder={props.fallback}
        maxLength={7}
        onInput={(e) => {
          const v = e.currentTarget.value.trim();
          setDraft(v);
          if (v === '' || /^#[0-9a-fA-F]{6}$/.test(v)) props.onChange(v.toLowerCase());
        }}
        onBlur={() => setDraft(null)}
      />
      {props.value ? (
        <button type="button" class="btn ghost small" onClick={() => props.onChange('')} title="Use the theme colour">
          Reset
        </button>
      ) : null}
    </div>
  );
}

export function NumberInput(props: { value: number; min: number; max: number; step?: number; onChange: (v: number) => void }) {
  const clamp = (v: number) => Math.min(props.max, Math.max(props.min, v));
  return (
    <div class="number-row">
      <input type="range" min={props.min} max={props.max} step={props.step ?? 1} value={props.value} onInput={(e) => props.onChange(Number(e.currentTarget.value))} />
      <input
        type="number"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={props.value}
        onChange={(e) => {
          const v = Number(e.currentTarget.value);
          if (Number.isFinite(v)) props.onChange(clamp(Math.round(v)));
        }}
      />
    </div>
  );
}

export function FieldInput(props: { field: Field; value: unknown; onChange: (v: unknown) => void; suggestions?: string[]; colorFallback?: string }) {
  const { field: f, value, onChange } = props;
  switch (f.kind) {
    case 'toggle':
      return (
        <div class="field">
          <label class="check">
            <input type="checkbox" checked={Boolean(value)} onChange={(e) => onChange(e.currentTarget.checked)} />
            {f.label}
          </label>
          <Help text={f.help} />
        </div>
      );
    case 'select':
      // Few choices show as a segmented control. It is not wrapped in a <label>:
      // clicking the label text would press the first button.
      return f.choices.length <= 3 ? (
        <div class="field">
          <span class="label">{f.label}</span>
          <div class="segmented" role="group" aria-label={f.label}>
            {f.choices.map((c) => (
              <button type="button" key={c.value} class={value === c.value ? 'on' : ''} aria-pressed={value === c.value} onClick={() => onChange(c.value)}>
                {c.label}
              </button>
            ))}
          </div>
          <Help text={f.help} />
        </div>
      ) : (
        <label class="field">
          <span class="label">{f.label}</span>
          <select value={String(value)} onChange={(e) => onChange(e.currentTarget.value)}>
            {f.choices.map((c) => (
              <option value={c.value} key={c.value}>
                {c.label}
              </option>
            ))}
          </select>
          <Help text={f.help} />
        </label>
      );
    case 'number':
      return (
        <div class="field">
          <span class="label">{f.label}</span>
          <NumberInput value={Number(value)} min={f.min} max={f.max} step={f.step} onChange={onChange} />
          <Help text={f.help} />
        </div>
      );
    case 'checklist': {
      const chosen = new Set(value as string[]);
      return (
        <fieldset class="field" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend class="label" style={{ padding: 0, marginBottom: '6px', fontSize: '13px', fontWeight: 600 }}>
            {f.label}
          </legend>
          <div class="checklist">
            {f.choices.map((c) => (
              <label class="check small" key={c.value}>
                <input
                  type="checkbox"
                  checked={chosen.has(c.value)}
                  onChange={(e) => {
                    const next = new Set(chosen);
                    if (e.currentTarget.checked) next.add(c.value);
                    else next.delete(c.value);
                    onChange(f.choices.map((x) => x.value).filter((v) => next.has(v)));
                  }}
                />
                {c.label}
              </label>
            ))}
          </div>
          <Help text={f.help} />
        </fieldset>
      );
    }
    case 'text':
      return (
        <label class="field">
          <span class="label">{f.label}</span>
          <input type="text" value={String(value ?? '')} maxLength={f.maxLength} placeholder={f.placeholder} onInput={(e) => onChange(e.currentTarget.value)} />
          <Help text={f.help} />
        </label>
      );
    case 'textarea':
      return (
        <label class="field">
          <span class="label">{f.label}</span>
          <textarea value={String(value ?? '')} maxLength={f.maxLength} placeholder={f.placeholder} onInput={(e) => onChange(e.currentTarget.value)} />
          <Help text={f.help} />
        </label>
      );
    case 'tags':
      return (
        <div class="field">
          <span class="label">{f.label}</span>
          <TagsInput value={(value as string[]) ?? []} onChange={onChange} placeholder={f.placeholder} suggestions={props.suggestions} maxItems={f.maxItems} />
          <Help text={f.help} />
        </div>
      );
    case 'color':
      return (
        <div class="field">
          <span class="label">{f.label}</span>
          <ColorInput value={String(value ?? '')} fallback={props.colorFallback ?? '#888888'} onChange={onChange} />
          <Help text={f.help} />
        </div>
      );
  }
}

export function FieldsForm(props: { fields: Field[]; values: Values; onChange: (key: string, value: unknown) => void; suggestions?: Record<string, string[]>; colorFallbacks?: Record<string, string> }) {
  return (
    <div class="fields">
      {props.fields.map((f) => (
        <FieldInput
          key={f.key}
          field={f}
          value={props.values[f.key]}
          onChange={(v) => props.onChange(f.key, v)}
          suggestions={props.suggestions?.[f.key]}
          colorFallback={props.colorFallbacks?.[f.key]}
        />
      ))}
    </div>
  );
}
