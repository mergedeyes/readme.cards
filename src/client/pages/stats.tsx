import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { SiteStats } from '../../shared/api.ts';
import { pageMeta } from '../../shared/pages.ts';
import { findTheme } from '../../shared/themes.ts';
import { widgetSpec, type WidgetType } from '../../shared/widgets.ts';
import { api } from '../api.ts';
import { copyText, PageLoading } from '../components/ui.tsx';

// The public stats page: site-wide totals in three sections, and the code for
// the stats card. Everything here is a count; nothing names an account.

const FONT_LABELS: Record<string, string> = { sans: 'Sans serif', mono: 'Monospace', serif: 'Serif' };

const number = (n: number) => n.toLocaleString('en-US');

function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function Tile({ label, value, hint }: { label: string; value: number; hint?: string }) {
  return (
    <div class="panel stat-tile">
      <div class="stat-value">{number(value)}</div>
      <div class="stat-label">{label}</div>
      {hint ? <div class="stat-hint">{hint}</div> : null}
    </div>
  );
}

/**
 * Bars for the last 30 days. Hovering a bar shows its day and value in the
 * readout line; the table below holds the same numbers for screen readers and
 * keyboard users.
 */
function DailyChart({ title, unit, days }: { title: string; unit: string; days: { day: string; value: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...days.map((d) => d.value));
  const total = days.reduce((sum, d) => sum + d.value, 0);
  const shown = hover === null ? null : days[hover]!;
  return (
    <div class="panel daily-chart">
      <div class="daily-head">
        <h3>{title}</h3>
        <span class="muted small" aria-live="polite">
          {shown ? `${shortDay(shown.day)}: ${number(shown.value)} ${unit}` : `${number(total)} in 30 days`}
        </span>
      </div>
      <div class="bars" aria-hidden="true" onMouseLeave={() => setHover(null)}>
        <span class="bars-max">{number(max)}</span>
        {days.map((d, i) => (
          <div class={`bar-slot ${hover === i ? 'on' : ''}`} key={d.day} onMouseEnter={() => setHover(i)}>
            {d.value > 0 ? <div class="bar" style={{ height: `${Math.max(3, (d.value / max) * 100)}%` }} /> : null}
          </div>
        ))}
      </div>
      <div class="bars-axis muted small" aria-hidden="true">
        <span>{shortDay(days[0]!.day)}</span>
        <span>{shortDay(days.at(-1)!.day)}</span>
      </div>
      <details class="small">
        <summary>Show as table</summary>
        <table class="data-table">
          <thead>
            <tr>
              <th>Day</th>
              <th>{unit[0]!.toUpperCase() + unit.slice(1)}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.day}>
                <td>{d.day}</td>
                <td>{number(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

// A ranked list with a bar per entry, the name and the count written next to it.
function RankList({ title, items, empty }: { title: string; items: { label: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...items.map((i) => i.count));
  const total = items.reduce((sum, i) => sum + i.count, 0);
  return (
    <div class="panel rank-list">
      <h3>{title}</h3>
      {items.length ? (
        <ol>
          {items.map((item) => (
            <li key={item.label}>
              <div class="rank-row">
                <span>{item.label}</span>
                <span class="muted">
                  {number(item.count)} · {Math.round((item.count / total) * 100)}%
                </span>
              </div>
              <div class="rank-track">
                <div class="rank-bar" style={{ width: `${(item.count / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p class="muted small">{empty}</p>
      )}
    </div>
  );
}

function Section(props: { num: string; title: string; children: ComponentChildren }) {
  return (
    <section class="stats-section">
      <div class="eyebrow">
        <span class="num">{props.num}</span> {props.title}
      </div>
      {props.children}
    </section>
  );
}

export function StatsPage() {
  const [stats, setStats] = useState<SiteStats | null | 'error'>(null);
  useEffect(() => {
    document.title = pageMeta('/stats').title;
    api.stats().then(setStats, () => setStats('error'));
    return () => {
      document.title = pageMeta('/').title;
    };
  }, []);

  if (stats === null) return <PageLoading />;
  if (stats === 'error') {
    return (
      <div class="page">
        <div class="banner error">The stats could not be loaded. Please try again in a moment.</div>
      </div>
    );
  }

  // The page is public, so there may be no account to read BASE_URL from; the
  // page is served from BASE_URL anyway.
  const baseUrl = location.origin;
  const cardUrl = `${baseUrl}/stats.svg`;
  const snippet = `[![README.cards in numbers](${cardUrl})](${baseUrl})`;
  return (
    <div class="page stats-page">
      <div class="page-head">
        <div>
          <h1>README.cards in numbers</h1>
          <p>Live totals, updated every few minutes. Deleted accounts and cards are not counted.</p>
        </div>
      </div>

      <Section num="01" title="Totals">
        <div class="tile-row">
          <Tile label="Users" value={stats.totals.users} />
          <Tile label="Cards" value={stats.totals.cards} />
          <Tile label="Widgets on cards" value={stats.totals.widgets} />
        </div>
        <div class="chart-row">
          <DailyChart title="New users per day" unit="new users" days={stats.daily.map((d) => ({ day: d.day, value: d.users }))} />
          <DailyChart title="New cards per day" unit="new cards" days={stats.daily.map((d) => ({ day: d.day, value: d.cards }))} />
        </div>
      </Section>

      <Section num="02" title="Widgets">
        <RankList
          title="Widgets used"
          empty="No widgets yet."
          items={stats.widgets.map((w) => ({ label: widgetSpec(w.id as WidgetType)?.label ?? w.id, count: w.count }))}
        />
        <div class="chart-row">
          <RankList title="Themes" empty="No cards yet." items={stats.themes.map((t) => ({ label: findTheme(t.id).label, count: t.count }))} />
          <RankList title="Fonts" empty="No cards yet." items={stats.fonts.map((f) => ({ label: FONT_LABELS[f.id] ?? f.id, count: f.count }))} />
        </div>
      </Section>

      <Section num="03" title="Activity">
        <div class="tile-row four">
          <Tile label="Active in the last 7 days" value={stats.activity.active7} hint="Signed in or changed a card" />
          <Tile label="Active in the last 30 days" value={stats.activity.active30} hint="Signed in or changed a card" />
          <Tile label="Signed-in sessions" value={stats.activity.sessions} hint="Not signed out or expired yet" />
          <Tile label="Cards changed in the last 7 days" value={stats.activity.cardsEdited7} />
        </div>
      </Section>

      <Section num="04" title="As a card">
        <p class="muted">These numbers are also available as a card, for example for a README.</p>
        <picture>
          <source media="(prefers-color-scheme: light)" srcset={`${cardUrl}?theme=github-light`} />
          <img class="stats-card" src={cardUrl} alt="README.cards in numbers" />
        </picture>
        <div class="panel snippet-row">
          <pre class="snippet">{snippet}</pre>
          <button class="btn small" onClick={() => copyText(snippet)}>
            Copy
          </button>
        </div>
        <p class="muted small">
          Add <code>?theme=</code> and a theme name to the image address for another theme, for example <code>?theme=github-light</code>.
        </p>
      </Section>
    </div>
  );
}
