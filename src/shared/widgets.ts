import type { Choice, Field } from './fields.ts';

// The catalogue of widgets. A card is a grid of these; a card with one widget is
// a small card, a card with several is a big one. Profile widgets read the card
// owner's account, repo widgets read one repository.

export type WidgetScope = 'profile' | 'repo' | 'any';

export const WIDGET_TYPES = [
  'profile-header',
  'profile-stats',
  'streak',
  'heatmap',
  'activity',
  'top-languages',
  'top-repos',
  'repo-overview',
  'repo-languages',
  'repo-loc',
  'repo-contributors',
  'repo-commits',
  'repo-code-frequency',
  'repo-stars',
  'repo-actions',
  'text',
] as const;

export type WidgetType = (typeof WIDGET_TYPES)[number];

export interface WidgetSpec {
  type: WidgetType;
  label: string;
  scope: WidgetScope;
  description: string;
  // Shown above the widget unless the card hides it. {repo} is the repo's display
  // name and {user} the owner's name. An empty title means no heading.
  defaultTitle: string;
  // How many grid columns the widget takes by default on a multi-column card.
  defaultSpan: number;
  fields: Field[];
}

const languageLayouts: Choice[] = [
  { value: 'bars', label: 'Ranked bars' },
  { value: 'compact', label: 'One bar with legend' },
  { value: 'donut', label: 'Donut' },
  { value: 'list', label: 'List' },
];

const weekChoices = (values: number[]): Choice[] => values.map((v) => ({ value: String(v), label: `${v} weeks` }));

export const WIDGETS: WidgetSpec[] = [
  {
    type: 'profile-header',
    label: 'Profile details',
    scope: 'profile',
    description: 'Your avatar, name, bio and where to find you.',
    defaultTitle: '',
    defaultSpan: 2,
    fields: [
      { key: 'showAvatar', label: 'Avatar', kind: 'toggle', default: true },
      { key: 'showBio', label: 'Bio', kind: 'toggle', default: true },
      {
        key: 'items',
        label: 'Details',
        kind: 'checklist',
        choices: [
          { value: 'location', label: 'Location' },
          { value: 'company', label: 'Company' },
          { value: 'website', label: 'Website' },
          { value: 'joined', label: 'Joined' },
          { value: 'followers', label: 'Followers' },
        ],
        default: ['location', 'company', 'website', 'joined', 'followers'],
      },
    ],
  },
  {
    type: 'profile-stats',
    label: 'Profile stats',
    scope: 'profile',
    description: 'Stars, commits, pull requests, issues and more, each with an icon.',
    defaultTitle: "{user}'s GitHub stats",
    defaultSpan: 1,
    fields: [
      {
        key: 'items',
        label: 'Stats',
        kind: 'checklist',
        choices: [
          { value: 'stars', label: 'Total stars' },
          { value: 'commits', label: 'Commits (past year)' },
          { value: 'prs', label: 'Pull requests' },
          { value: 'issues', label: 'Issues' },
          { value: 'reviews', label: 'Reviews (past year)' },
          { value: 'contributed', label: 'Contributed to (past year)' },
          { value: 'repos', label: 'Public repos' },
          { value: 'followers', label: 'Followers' },
        ],
        default: ['stars', 'commits', 'prs', 'issues', 'contributed'],
      },
      { key: 'showIcons', label: 'Icons', kind: 'toggle', default: true },
      {
        key: 'columns',
        label: 'Columns',
        kind: 'select',
        choices: [
          { value: '1', label: 'One' },
          { value: '2', label: 'Two' },
        ],
        default: '1',
      },
    ],
  },
  {
    type: 'streak',
    label: 'Streak stats',
    scope: 'profile',
    description: 'Total contributions, your current streak and your longest streak since you joined.',
    defaultTitle: '',
    defaultSpan: 2,
    fields: [
      {
        key: 'items',
        label: 'Show',
        kind: 'checklist',
        choices: [
          { value: 'total', label: 'Total contributions' },
          { value: 'current', label: 'Current streak' },
          { value: 'longest', label: 'Longest streak' },
        ],
        default: ['total', 'current', 'longest'],
      },
    ],
  },
  {
    type: 'heatmap',
    label: 'Contributions heatmap',
    scope: 'profile',
    description: 'The green squares from your profile, in the card theme.',
    defaultTitle: 'Contributions',
    defaultSpan: 2,
    fields: [
      { key: 'weeks', label: 'Weeks', kind: 'number', min: 4, max: 53, default: 53, help: 'Older weeks are left out if the widget is too narrow.' },
      { key: 'showTotal', label: 'Total', kind: 'toggle', default: true },
      { key: 'showLegend', label: 'Legend', kind: 'toggle', default: true },
    ],
  },
  {
    type: 'activity',
    label: 'Activity graph',
    scope: 'profile',
    description: 'Contributions per day as a line or bar chart.',
    defaultTitle: 'Contribution activity',
    defaultSpan: 2,
    fields: [
      {
        key: 'range',
        label: 'Range',
        kind: 'select',
        choices: [
          { value: '30', label: 'Last 30 days' },
          { value: '90', label: 'Last 90 days' },
          { value: '365', label: 'Last year (per week)' },
        ],
        default: '90',
      },
      {
        key: 'style',
        label: 'Style',
        kind: 'select',
        choices: [
          { value: 'area', label: 'Area' },
          { value: 'bars', label: 'Bars' },
        ],
        default: 'area',
      },
    ],
  },
  {
    type: 'top-languages',
    label: 'Top languages',
    scope: 'profile',
    description: 'Languages across all your public repos, by amount of code.',
    defaultTitle: 'Most used languages',
    defaultSpan: 1,
    fields: [
      { key: 'layout', label: 'Layout', kind: 'select', choices: languageLayouts, default: 'bars' },
      { key: 'max', label: 'Languages shown', kind: 'number', min: 1, max: 12, default: 6, help: 'The rest is grouped as "Other".' },
      { key: 'excludeForks', label: 'Leave out forks', kind: 'toggle', default: true },
      { key: 'hide', label: 'Hide languages', kind: 'tags', maxItems: 30, maxLength: 60, default: [], placeholder: 'e.g. HTML' },
    ],
  },
  {
    type: 'top-repos',
    label: 'Top repositories',
    scope: 'profile',
    description: 'Your most starred or most recently updated repos.',
    defaultTitle: 'Top repositories',
    defaultSpan: 1,
    fields: [
      { key: 'count', label: 'Repos shown', kind: 'number', min: 1, max: 10, default: 4 },
      {
        key: 'sort',
        label: 'Sort by',
        kind: 'select',
        choices: [
          { value: 'stars', label: 'Stars' },
          { value: 'pushed', label: 'Last push' },
        ],
        default: 'stars',
      },
      { key: 'excludeForks', label: 'Leave out forks', kind: 'toggle', default: true },
      { key: 'showDescription', label: 'Descriptions', kind: 'toggle', default: true },
    ],
  },
  {
    type: 'repo-overview',
    label: 'Repo overview',
    scope: 'repo',
    description: 'Name, description, topics and the key numbers of one repo.',
    defaultTitle: '{repo}',
    defaultSpan: 2,
    fields: [
      { key: 'showDescription', label: 'Description', kind: 'toggle', default: true },
      { key: 'showTopics', label: 'Topics', kind: 'toggle', default: true },
      { key: 'showLanguageBar', label: 'Language bar', kind: 'toggle', default: true },
      {
        key: 'items',
        label: 'Numbers',
        kind: 'checklist',
        choices: [
          { value: 'stars', label: 'Stars' },
          { value: 'forks', label: 'Forks' },
          { value: 'watchers', label: 'Watchers' },
          { value: 'issues', label: 'Open issues' },
          { value: 'prs', label: 'Open pull requests' },
          { value: 'commits', label: 'Commits' },
          { value: 'license', label: 'License' },
          { value: 'release', label: 'Latest release' },
          { value: 'updated', label: 'Last push' },
        ],
        default: ['stars', 'forks', 'issues', 'license', 'release'],
      },
    ],
  },
  {
    type: 'repo-languages',
    label: 'Repo languages',
    scope: 'repo',
    description: 'The language breakdown GitHub shows on the repo page.',
    defaultTitle: '{repo} · Languages',
    defaultSpan: 1,
    fields: [
      { key: 'layout', label: 'Layout', kind: 'select', choices: languageLayouts, default: 'compact' },
      { key: 'max', label: 'Languages shown', kind: 'number', min: 1, max: 12, default: 6, help: 'The rest is grouped as "Other".' },
    ],
  },
  {
    type: 'repo-loc',
    label: 'Lines of code',
    scope: 'repo',
    description: 'Lines of code per language, counted from the default branch.',
    defaultTitle: '{repo} · Lines of code',
    defaultSpan: 1,
    fields: [
      {
        key: 'count',
        label: 'Count',
        kind: 'select',
        choices: [
          { value: 'code', label: 'Non-blank lines' },
          { value: 'all', label: 'All lines' },
        ],
        default: 'code',
      },
      {
        key: 'layout',
        label: 'Layout',
        kind: 'select',
        choices: [
          { value: 'bars', label: 'Ranked bars' },
          { value: 'compact', label: 'One bar with legend' },
        ],
        default: 'bars',
      },
      { key: 'max', label: 'Languages shown', kind: 'number', min: 1, max: 12, default: 5 },
      { key: 'showFiles', label: 'Number of files', kind: 'toggle', default: true },
    ],
  },
  {
    type: 'repo-contributors',
    label: 'Contributors',
    scope: 'repo',
    description: 'The people with the most commits, with their avatars.',
    defaultTitle: '{repo} · Contributors',
    defaultSpan: 1,
    fields: [
      { key: 'max', label: 'People shown', kind: 'number', min: 1, max: 24, default: 8 },
      {
        key: 'layout',
        label: 'Layout',
        kind: 'select',
        choices: [
          { value: 'grid', label: 'Avatar grid' },
          { value: 'list', label: 'List with bars' },
        ],
        default: 'grid',
      },
      { key: 'showCounts', label: 'Commit counts', kind: 'toggle', default: true },
      { key: 'excludeBots', label: 'Leave out bots', kind: 'toggle', default: true },
    ],
  },
  {
    type: 'repo-commits',
    label: 'Commits per week',
    scope: 'repo',
    description: 'Weekly commits on the default branch.',
    defaultTitle: '{repo} · Commits per week',
    defaultSpan: 1,
    fields: [
      { key: 'weeks', label: 'Range', kind: 'select', choices: weekChoices([12, 26, 52]), default: '52' },
      { key: 'showTotal', label: 'Total', kind: 'toggle', default: true },
    ],
  },
  {
    type: 'repo-code-frequency',
    label: 'Code frequency',
    scope: 'repo',
    description: 'Lines added and removed per week.',
    defaultTitle: '{repo} · Code frequency',
    defaultSpan: 1,
    fields: [{ key: 'weeks', label: 'Range', kind: 'select', choices: weekChoices([12, 26, 52, 104]), default: '52' }],
  },
  {
    type: 'repo-stars',
    label: 'Star history',
    scope: 'repo',
    description: 'How the star count grew over time.',
    defaultTitle: '{repo} · Star history',
    defaultSpan: 1,
    fields: [{ key: 'showTotal', label: 'Total', kind: 'toggle', default: true }],
  },
  {
    type: 'repo-actions',
    label: 'GitHub Actions',
    scope: 'repo',
    description: 'Workflows with their last result, success rate, run time and runners.',
    defaultTitle: '{repo} · GitHub Actions',
    defaultSpan: 1,
    fields: [
      { key: 'maxWorkflows', label: 'Workflows shown', kind: 'number', min: 1, max: 10, default: 4 },
      { key: 'runs', label: 'Runs to average', kind: 'number', min: 5, max: 100, default: 20, help: 'Success rate and run time use this many recent runs per workflow.' },
      {
        key: 'items',
        label: 'Show',
        kind: 'checklist',
        choices: [
          { value: 'rate', label: 'Success rate' },
          { value: 'duration', label: 'Average run time' },
          { value: 'lastRun', label: 'Last run' },
          { value: 'runners', label: 'Runners' },
        ],
        default: ['rate', 'duration', 'lastRun', 'runners'],
      },
      { key: 'includeDynamic', label: 'GitHub-managed workflows', kind: 'toggle', default: false, help: 'Workflows such as Dependabot updates and CodeQL default setup.' },
    ],
  },
  {
    type: 'text',
    label: 'Custom text',
    scope: 'any',
    description: 'Your own words: a tagline, release notes, a call to action.',
    defaultTitle: '',
    defaultSpan: 2,
    fields: [
      { key: 'text', label: 'Text', kind: 'textarea', maxLength: 600, default: 'Thanks for stopping by!', placeholder: 'One or more lines' },
      {
        key: 'size',
        label: 'Size',
        kind: 'select',
        choices: [
          { value: 'sm', label: 'Small' },
          { value: 'md', label: 'Medium' },
          { value: 'lg', label: 'Large' },
        ],
        default: 'md',
      },
      {
        key: 'align',
        label: 'Alignment',
        kind: 'select',
        choices: [
          { value: 'start', label: 'Left' },
          { value: 'middle', label: 'Centre' },
          { value: 'end', label: 'Right' },
        ],
        default: 'start',
      },
      { key: 'bold', label: 'Bold first line', kind: 'toggle', default: false },
      { key: 'color', label: 'Colour', kind: 'color', default: '' },
    ],
  },
];

export function widgetSpec(type: string): WidgetSpec | undefined {
  return WIDGETS.find((w) => w.type === type);
}

export function isWidgetType(value: unknown): value is WidgetType {
  return typeof value === 'string' && (WIDGET_TYPES as readonly string[]).includes(value);
}
