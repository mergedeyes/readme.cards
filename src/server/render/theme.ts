import type { CardConfig } from '../../shared/card.ts';
import { findTheme, type ThemeColors } from '../../shared/themes.ts';
import { luminance, mix } from './svg.ts';

export interface ResolvedTheme extends ThemeColors {
  light: boolean;
  heat: string[];
  panel: string;
  track: string;
  good: string;
  bad: string;
  warn: string;
}

/**
 * The card's colours: its theme with the card's own colour overrides on top.
 * `override` is a theme id from the card URL (?theme=…); it replaces the
 * overrides too, so a light/dark pair of links always looks consistent.
 */
export function resolveTheme(card: CardConfig, override?: string): ResolvedTheme {
  const theme = findTheme(override ?? card.theme);
  const custom = override ? {} : card.colors;
  const colors: ThemeColors = { ...theme.colors, ...custom };
  const light = luminance(colors.bg) > 0.4;
  const ownScale = theme.heat && !custom.bg && !custom.accent;
  const track = mix(colors.bg, colors.text, light ? 0.09 : 0.12);
  const scale = ownScale
    ? theme.heat!
    : [mix(colors.bg, colors.accent, 0.3), mix(colors.bg, colors.accent, 0.55), mix(colors.bg, colors.accent, 0.8), colors.accent];
  return {
    ...colors,
    light,
    // Empty days use the track colour, so they stay visible on widget panels,
    // which are a shade lighter than the card background.
    heat: [track, ...scale],
    panel: mix(colors.bg, colors.text, light ? 0.03 : 0.045),
    track,
    good: light ? '#1a7f37' : '#3fb950',
    bad: light ? '#cf222e' : '#f85149',
    warn: light ? '#9a6700' : '#d29922',
  };
}
