import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { isRepoName, newCard, newWidget, sanitizeCard, sanitizeRepoSettings } from '../src/shared/card.ts';
import { sanitize, type Field } from '../src/shared/fields.ts';
import { WIDGETS } from '../src/shared/widgets.ts';

describe('sanitize', () => {
  const fields: Field[] = [
    { key: 'on', label: 'On', kind: 'toggle', default: true },
    { key: 'pick', label: 'Pick', kind: 'select', choices: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], default: 'a' },
    { key: 'n', label: 'N', kind: 'number', min: 1, max: 5, default: 2 },
    { key: 'list', label: 'List', kind: 'checklist', choices: [{ value: 'x', label: 'X' }, { value: 'y', label: 'Y' }], default: ['x'] },
    { key: 'tags', label: 'Tags', kind: 'tags', maxItems: 2, maxLength: 5, default: [] },
    { key: 'color', label: 'Colour', kind: 'color', default: '' },
    { key: 'title', label: 'Title', kind: 'text', maxLength: 10, default: '' },
  ];

  it('fills in defaults and drops unknown keys', () => {
    const r = sanitize(fields, { extra: 1 });
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.value, { on: true, pick: 'a', n: 2, list: ['x'], tags: [], color: '', title: '' });
  });

  it('reports invalid values and falls back to the default', () => {
    const r = sanitize(fields, { on: 'yes', pick: 'c', n: 9, list: ['z'], tags: ['toolong'], color: 'red', title: 'x'.repeat(11) });
    assert.equal(r.errors.length, 7);
    assert.equal(r.value.n, 2);
    assert.equal(r.value.color, '');
  });

  it('keeps checklist entries in catalogue order and dedupes tags', () => {
    const r = sanitize(fields, { list: ['y', 'x'], tags: [' a ', 'a', 'b'] });
    assert.deepEqual(r.value.list, ['x', 'y']);
    assert.deepEqual(r.value.tags, ['a', 'b']);
  });

  it('turns line breaks in single-line text into spaces', () => {
    assert.equal(sanitize(fields, { title: 'a\nb' }).value.title, 'a b');
  });
});

describe('sanitizeCard', () => {
  it('accepts a card made by the helpers for every widget type', () => {
    const card = newCard(WIDGETS.map((w) => newWidget(w.type, 'octo/repo')).slice(0, 16));
    const r = sanitizeCard(JSON.parse(JSON.stringify(card)));
    assert.deepEqual(r.errors, []);
    assert.equal(r.value.widgets.length, 16);
  });

  it('requires a repository for repo widgets', () => {
    const r = sanitizeCard(newCard([newWidget('repo-loc')]));
    assert.match(r.errors.join(), /repo: choose a repository/);
  });

  it('refuses more than 16 widgets and unknown widget types', () => {
    const many = Array.from({ length: 17 }, () => newWidget('text'));
    assert.match(sanitizeCard(newCard(many)).errors.join(), /at most 16/);
    assert.match(sanitizeCard({ ...newCard([]), widgets: [{ type: 'nope' }] }).errors.join(), /unknown widget type/);
  });

  it('replaces duplicate widget ids', () => {
    const r = sanitizeCard(newCard([newWidget('text', undefined, 'a'), newWidget('text', undefined, 'a')]));
    assert.notEqual(r.value.widgets[0]!.id, r.value.widgets[1]!.id);
  });

  it('keeps only valid colour overrides', () => {
    const r = sanitizeCard({ ...newCard([]), colors: { bg: '#112233', title: 'javascript:alert(1)' } });
    assert.deepEqual(r.value.colors, { bg: '#112233' });
    assert.equal(r.errors.length, 1);
  });

  it('accepts a widget text size of 0 or 80 to 150 and gives old cards the defaults', () => {
    const sized = (textSize: number) => sanitizeCard(newCard([{ ...newWidget('text', undefined, 'a'), textSize }]));
    assert.deepEqual(sized(0).errors, []);
    assert.deepEqual(sized(120).errors, []);
    assert.match(sized(50).errors.join(), /textSize: must be 0/);
    assert.equal(sized(50).value.widgets[0]!.textSize, 0);
    const { textSize: _card, ...old } = newCard([newWidget('text', undefined, 'a')]);
    const { textSize: _widget, ...oldWidget } = old.widgets[0]!;
    const r = sanitizeCard({ ...old, widgets: [oldWidget] });
    assert.deepEqual(r.errors, []);
    assert.equal(r.value.textSize, 100);
    assert.equal(r.value.widgets[0]!.textSize, 0);
  });
});

describe('repo names and settings', () => {
  it('accepts owner/name and refuses anything else', () => {
    assert.ok(isRepoName('octo-cat/my.repo_1'));
    for (const bad of ['octo', 'a/b/c', '../etc', 'octo/..', '-x/y', 'octo/ space', `${'a'.repeat(40)}/x`]) assert.ok(!isRepoName(bad), bad);
  });

  it('validates repo settings', () => {
    const r = sanitizeRepoSettings({ displayName: 'Nice', hiddenLanguages: ['Roff'], locIgnore: ['docs/**'] });
    assert.deepEqual(r.errors, []);
    assert.equal(r.value.locIncludeData, false);
  });
});
