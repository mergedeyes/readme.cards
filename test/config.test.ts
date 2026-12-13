import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { describe, it } from 'node:test';
import { ConfigError, loadConfig } from '../src/server/config.ts';

const BASE_ENV = { BASE_URL: 'http://localhost:3000', GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'secret', SECRET_KEY: 's'.repeat(32) };
const rsaPem = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs1', format: 'pem' }).toString();

describe('GitHub App settings', () => {
  it('are optional', () => {
    assert.equal(loadConfig(BASE_ENV).githubApp, null);
  });

  it('take the private key as PEM, with \\n escapes, or as base64', () => {
    for (const key of [rsaPem, rsaPem.trim().replace(/\n/g, '\\n'), Buffer.from(rsaPem).toString('base64')]) {
      const { githubApp } = loadConfig({ ...BASE_ENV, GITHUB_APP_ID: ' 123 ', GITHUB_APP_PRIVATE_KEY: key });
      assert.equal(githubApp?.id, '123');
      assert.equal(githubApp?.privateKey.trim(), rsaPem.trim());
    }
  });

  it('must be set together', () => {
    assert.throws(() => loadConfig({ ...BASE_ENV, GITHUB_APP_ID: '123' }), ConfigError);
    assert.throws(() => loadConfig({ ...BASE_ENV, GITHUB_APP_PRIVATE_KEY: rsaPem }), ConfigError);
  });

  it('refuse something that is not an RSA private key', () => {
    const ecPem = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
    for (const key of ['not a key', ecPem]) {
      assert.throws(() => loadConfig({ ...BASE_ENV, GITHUB_APP_ID: '123', GITHUB_APP_PRIVATE_KEY: key }), /not the private key of a GitHub App/);
    }
  });
});
