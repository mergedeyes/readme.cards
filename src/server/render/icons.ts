import { esc } from './svg.ts';

// Outline icons drawn on a 16×16 grid. They are drawn here rather than copied
// from an icon set so the stroke style matches across every widget.

export type IconName =
  | 'star' | 'commit' | 'pr' | 'issue' | 'review' | 'repo' | 'people' | 'branch' | 'fork' | 'eye' | 'tag' | 'law'
  | 'clock' | 'flame' | 'calendar' | 'location' | 'link' | 'org' | 'check' | 'cross' | 'dot' | 'play' | 'server'
  | 'code' | 'file' | 'history' | 'award' | 'pulse';

function starPoints(): string {
  const pts: string[] = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 6.9 : 2.9;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(8 + r * Math.cos(a)).toFixed(2)},${(8.6 + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

const STAR = starPoints();

const SHAPES: Record<IconName, (fill: string) => string> = {
  star: () => `<polygon points="${STAR}"/>`,
  commit: () => '<circle cx="8" cy="8" r="2.75"/><path d="M1.5 8h3.75M10.75 8h3.75"/>',
  pr: () => '<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="12.5" r="1.75"/><path d="M4 5.25v5.5M12 10.75V6.5a2 2 0 0 0-2-2H7.5M9 3 7.5 4.5 9 6"/>',
  issue: (fill) => `<circle cx="8" cy="8" r="6.25"/><circle cx="8" cy="8" r="1.1" fill="${fill}" stroke="none"/>`,
  review: () => '<path d="M2 3.5A1.5 1.5 0 0 1 3.5 2h9A1.5 1.5 0 0 1 14 3.5v6a1.5 1.5 0 0 1-1.5 1.5H7l-3 3v-3h-.5A1.5 1.5 0 0 1 2 9.5z"/><path d="m5.5 6.5 1.5 1.5 3-3"/>',
  repo: () => '<path d="M3 12.5V3a1.5 1.5 0 0 1 1.5-1.5H13v10H4.5A1.5 1.5 0 0 0 3 13a1.5 1.5 0 0 0 1.5 1.5H13"/>',
  people: () => '<circle cx="6" cy="5" r="2.5"/><path d="M1.5 14c0-2.5 2-4.5 4.5-4.5s4.5 2 4.5 4.5"/><path d="M10.5 2.8a2.5 2.5 0 0 1 0 4.4M12 9.8c1.5.6 2.5 2.2 2.5 4.2"/>',
  branch: () => '<circle cx="4" cy="3.5" r="1.75"/><circle cx="12" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><path d="M4 5.25v5.5M12 5.25V6a3 3 0 0 1-3 3H4"/>',
  fork: () => '<circle cx="4" cy="3" r="1.6"/><circle cx="12" cy="3" r="1.6"/><circle cx="8" cy="13" r="1.6"/><path d="M4 4.6V6a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V4.6M8 8v3.4"/>',
  eye: () => '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
  tag: (fill) => `<path d="M1.75 1.75h5.5l7 7-5.5 5.5-7-7z"/><circle cx="5" cy="5" r="1.1" fill="${fill}" stroke="none"/>`,
  law: () => '<path d="M8 2v12M4.5 14h7M2.5 4.5h11M8 2.5l-5.5 2M8 2.5l5.5 2M2.5 4.5 1 9a1.75 1.75 0 0 0 3 0zM13.5 4.5 12 9a1.75 1.75 0 0 0 3 0z"/>',
  clock: () => '<circle cx="8" cy="8" r="6.25"/><path d="M8 4.5V8l2.5 1.5"/>',
  flame: () => '<path d="M8 14.5c2.8 0 4.75-1.9 4.75-4.6 0-3.4-3-4.4-3.4-7.9C7 3.5 5.6 5.6 6 8 5 7.5 4.5 6.6 4.5 6 3.7 7 3.25 8.3 3.25 9.9c0 2.7 2 4.6 4.75 4.6z"/>',
  calendar: () => '<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/>',
  location: () => '<path d="M8 14.5s4.75-4.2 4.75-8A4.75 4.75 0 0 0 3.25 6.5c0 3.8 4.75 8 4.75 8z"/><circle cx="8" cy="6.5" r="1.75"/>',
  link: () => '<path d="M6.75 9.25a3 3 0 0 0 4.24 0l2-2a3 3 0 0 0-4.24-4.24l-.75.75M9.25 6.75a3 3 0 0 0-4.24 0l-2 2a3 3 0 0 0 4.24 4.24l.75-.75"/>',
  org: () => '<rect x="2.5" y="2" width="7" height="12" rx="1"/><path d="M9.5 6.5h3a1 1 0 0 1 1 1V14M1.5 14h13M5 5h2M5 8h2M5 11h2"/>',
  check: () => '<circle cx="8" cy="8" r="6.25"/><path d="m5.25 8.25 1.9 1.9 3.6-3.9"/>',
  cross: () => '<circle cx="8" cy="8" r="6.25"/><path d="m5.75 5.75 4.5 4.5m0-4.5-4.5 4.5"/>',
  dot: (fill) => `<circle cx="8" cy="8" r="6.25"/><circle cx="8" cy="8" r="2.2" fill="${fill}" stroke="none"/>`,
  play: () => '<circle cx="8" cy="8" r="6.25"/><path d="M6.75 5.5v5l4-2.5z"/>',
  server: () => '<rect x="2" y="2.5" width="12" height="4.5" rx="1"/><rect x="2" y="9" width="12" height="4.5" rx="1"/><path d="M4.5 4.75h.01M4.5 11.25h.01"/>',
  code: () => '<path d="m5.5 4.5-3.5 3.5 3.5 3.5M10.5 4.5l3.5 3.5-3.5 3.5"/>',
  file: () => '<path d="M4 1.75h5l3.25 3.25v9.25H4z"/><path d="M9 1.75V5h3.25"/>',
  history: () => '<path d="M2.5 8a5.5 5.5 0 1 0 1.6-3.9M2 2.5V5h2.5"/><path d="M8 5v3l2 1.25"/>',
  award: () => '<circle cx="8" cy="6" r="4"/><path d="M5.75 9.5 5 14.5l3-1.75 3 1.75-.75-5"/>',
  pulse: () => '<path d="M1.5 8.5h3l2-5 3 9 2-4h3"/>',
};

export function icon(name: IconName, x: number, y: number, color: string, size = 16): string {
  const scale = size / 16;
  const transform = scale === 1 ? `translate(${x} ${y})` : `translate(${x} ${y}) scale(${scale})`;
  return `<g transform="${transform}" fill="none" stroke="${esc(color)}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${SHAPES[name](esc(color))}</g>`;
}
