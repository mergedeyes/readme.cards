import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { THEMES } from '../src/shared/themes.ts';
import { cardUrls, createBunnyPurger } from '../src/server/cdn.ts';

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

describe('CDN purging', () => {
  it('lists the plain card link and one per theme', () => {
    const urls = cardUrls('https://stats.test', 'abc');
    assert.equal(urls[0], 'https://stats.test/c/abc.svg');
    assert.equal(urls.length, 1 + THEMES.length);
    assert.ok(urls.includes('https://stats.test/c/abc.svg?theme=github-light'));
  });

  it('sends one purge request per address with the API key', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const purger = createBunnyPurger({
      apiKey: 'key',
      baseUrl: 'https://stats.test',
      fetch: async (url, init) => {
        calls.push({ url: String(url), init: init! });
        return new Response(null, { status: 200 });
      },
    });
    purger.purgeCards(['abc', 'def']);
    await settle();
    assert.equal(calls.length, 2 * (1 + THEMES.length));
    assert.equal(calls[0]!.url, `https://api.bunny.net/purge?url=${encodeURIComponent('https://stats.test/c/abc.svg')}&async=true`);
    assert.equal(calls[0]!.init.method, 'POST');
    assert.deepEqual(calls[0]!.init.headers, { AccessKey: 'key' });
  });

  it('does nothing without an API key', async () => {
    let called = false;
    createBunnyPurger({ apiKey: '', baseUrl: 'https://stats.test', fetch: async () => ((called = true), new Response()) }).purgeCards(['abc']);
    await settle();
    assert.equal(called, false);
  });

  it('logs a refused purge once and never throws', async (t) => {
    const errors = t.mock.method(console, 'error', () => {});
    const purger = createBunnyPurger({ apiKey: 'wrong', baseUrl: 'https://stats.test', fetch: async () => new Response(null, { status: 401 }) });
    purger.purgeCards(['abc']);
    await settle();
    assert.equal(errors.mock.callCount(), 1);
    assert.match(String(errors.mock.calls[0]!.arguments[0]), /HTTP 401/);
    assert.doesNotMatch(String(errors.mock.calls[0]!.arguments[0]), /wrong/);
  });
});
