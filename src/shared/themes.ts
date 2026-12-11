// Card themes. Colours follow the public palettes the themes are named after;
// `bg2` is only used when a card turns on its background gradient.

export interface ThemeColors {
  bg: string;
  bg2: string;
  border: string;
  title: string;
  text: string;
  muted: string;
  icon: string;
  accent: string;
}

export const COLOR_KEYS = ['bg', 'bg2', 'border', 'title', 'text', 'muted', 'icon', 'accent'] as const satisfies readonly (keyof ThemeColors)[];

export const COLOR_LABELS: Record<keyof ThemeColors, string> = {
  bg: 'Background',
  bg2: 'Gradient end',
  border: 'Border',
  title: 'Titles',
  text: 'Text',
  muted: 'Secondary text',
  icon: 'Icons',
  accent: 'Charts',
};

export interface Theme {
  id: string;
  label: string;
  light: boolean;
  colors: ThemeColors;
  // Contribution heatmap levels from "a few" to "most". Days without
  // contributions use a neutral shade; themes without their own scale get one
  // mixed from `accent`.
  heat?: [string, string, string, string];
}

export const THEMES: Theme[] = [
  {
    id: 'github-dark',
    label: 'GitHub Dark',
    light: false,
    colors: { bg: '#0d1117', bg2: '#161b22', border: '#30363d', title: '#58a6ff', text: '#e6edf3', muted: '#8b949e', icon: '#58a6ff', accent: '#3fb950' },
    heat: ['#0e4429', '#006d32', '#26a641', '#39d353'],
  },
  {
    id: 'github-light',
    label: 'GitHub Light',
    light: true,
    colors: { bg: '#ffffff', bg2: '#f6f8fa', border: '#d0d7de', title: '#0969da', text: '#1f2328', muted: '#656d76', icon: '#0969da', accent: '#1a7f37' },
    heat: ['#9be9a8', '#40c463', '#30a14e', '#216e39'],
  },
  {
    id: 'aurora',
    label: 'Aurora',
    light: false,
    colors: { bg: '#0f172a', bg2: '#312e81', border: '#334155', title: '#a5b4fc', text: '#e2e8f0', muted: '#94a3b8', icon: '#f0abfc', accent: '#818cf8' },
  },
  {
    id: 'dracula',
    label: 'Dracula',
    light: false,
    colors: { bg: '#282a36', bg2: '#44475a', border: '#44475a', title: '#ff79c6', text: '#f8f8f2', muted: '#9aa5ce', icon: '#bd93f9', accent: '#50fa7b' },
  },
  {
    id: 'tokyo-night',
    label: 'Tokyo Night',
    light: false,
    colors: { bg: '#1a1b26', bg2: '#24283b', border: '#292e42', title: '#7aa2f7', text: '#c0caf5', muted: '#7982a9', icon: '#bb9af7', accent: '#9ece6a' },
  },
  {
    id: 'catppuccin',
    label: 'Catppuccin Mocha',
    light: false,
    colors: { bg: '#1e1e2e', bg2: '#313244', border: '#313244', title: '#cba6f7', text: '#cdd6f4', muted: '#a6adc8', icon: '#f5c2e7', accent: '#a6e3a1' },
  },
  {
    id: 'nord',
    label: 'Nord',
    light: false,
    colors: { bg: '#2e3440', bg2: '#3b4252', border: '#434c5e', title: '#88c0d0', text: '#e5e9f0', muted: '#a3abba', icon: '#81a1c1', accent: '#a3be8c' },
  },
  {
    id: 'gruvbox',
    label: 'Gruvbox',
    light: false,
    colors: { bg: '#282828', bg2: '#3c3836', border: '#504945', title: '#fabd2f', text: '#ebdbb2', muted: '#a89984', icon: '#fe8019', accent: '#b8bb26' },
  },
  {
    id: 'rose-pine',
    label: 'Rosé Pine',
    light: false,
    colors: { bg: '#191724', bg2: '#26233a', border: '#26233a', title: '#ebbcba', text: '#e0def4', muted: '#908caa', icon: '#c4a7e7', accent: '#9ccfd8' },
  },
  {
    id: 'radical',
    label: 'Radical',
    light: false,
    colors: { bg: '#141321', bg2: '#2a1b3d', border: '#3b2a55', title: '#fe428e', text: '#a9fef7', muted: '#a6a3c4', icon: '#f8d847', accent: '#fe428e' },
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    light: true,
    colors: { bg: '#fdf6e3', bg2: '#eee8d5', border: '#e4dcc4', title: '#268bd2', text: '#586e75', muted: '#839496', icon: '#b58900', accent: '#2aa198' },
  },
  {
    id: 'sakura',
    label: 'Sakura',
    light: true,
    colors: { bg: '#fff7fa', bg2: '#fde4ee', border: '#f4c6d7', title: '#d6336c', text: '#4a3f45', muted: '#8c7a82', icon: '#f06595', accent: '#e75480' },
  },
];

export const DEFAULT_THEME = 'github-dark';

export function findTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}
