import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { describe, it } from 'node:test';
import { gzipSync } from 'node:zlib';
import tar from 'tar-stream';
import { detectLanguage } from '../src/server/github/languages.ts';
import { countTarball, globToRegExp } from '../src/server/github/loc.ts';

async function tarball(files: Record<string, string | Buffer>): Promise<Readable> {
  const pack = tar.pack();
  pack.entry({ name: 'octo-repo-abc123/', type: 'directory' });
  for (const [name, content] of Object.entries(files)) pack.entry({ name: `octo-repo-abc123/${name}` }, content);
  pack.finalize();
  const chunks: Buffer[] = [];
  for await (const chunk of pack) chunks.push(chunk as Buffer);
  return Readable.from([gzipSync(Buffer.concat(chunks))]);
}

const base = { sha: 'abc123', hints: [], hiddenLanguages: [], ignore: [], includeData: false };

describe('detectLanguage', () => {
  it('uses Linguist names and settles ambiguous extensions sensibly', () => {
    assert.equal(detectLanguage('src/main.rs')?.name, 'Rust');
    assert.equal(detectLanguage('README.md')?.name, 'Markdown');
    assert.equal(detectLanguage('index.ts')?.name, 'TypeScript');
    assert.equal(detectLanguage('Makefile')?.name, 'Makefile');
    assert.equal(detectLanguage('lib.h')?.name, 'C');
    assert.equal(detectLanguage('lib.h', new Set(['C++']))?.name, 'C++');
    assert.equal(detectLanguage('photo.jpg'), undefined);
  });
});

describe('globToRegExp', () => {
  const matches = (glob: string, path: string) => globToRegExp(glob).test(path);
  it('matches like .gitignore', () => {
    assert.ok(matches('*.generated.ts', 'src/a.generated.ts'));
    assert.ok(matches('docs/', 'docs/guide/intro.md'));
    assert.ok(matches('docs/**', 'docs/a.md'));
    assert.ok(!matches('docs/**', 'src/docs.ts'));
    assert.ok(matches('src/**/*.test.ts', 'src/a/b/c.test.ts'));
    assert.ok(matches('src/**/*.test.ts', 'src/c.test.ts'));
    assert.ok(matches('fixtures', 'test/fixtures/a.json'));
    assert.ok(!matches('/fixtures', 'test/fixtures/a.json'));
  });
});

describe('countTarball', () => {
  it('counts lines and non-blank lines per language', async () => {
    const result = await countTarball(
      await tarball({
        'src/main.rs': 'fn main() {\n\n    println!("hi");\n}\n',
        'src/lib.rs': 'pub fn x() {}',
        'web/app.ts': 'export const a = 1;\n  \nexport const b = 2;\n',
      }),
      base,
    );
    assert.equal(result.files, 3);
    const rust = result.languages.find((l) => l.name === 'Rust')!;
    assert.deepEqual({ files: rust.files, lines: rust.lines, code: rust.code }, { files: 2, lines: 5, code: 4 });
    const ts = result.languages.find((l) => l.name === 'TypeScript')!;
    assert.deepEqual({ lines: ts.lines, code: ts.code }, { lines: 3, code: 2 });
    assert.equal(result.code, 6);
    assert.equal(result.languages[0]!.name, 'Rust', 'biggest language first');
  });

  it('skips vendored folders, lock files, minified bundles, binaries and data files', async () => {
    const result = await countTarball(
      await tarball({
        'index.js': 'a\nb\n',
        'node_modules/dep/index.js': 'x\n'.repeat(100),
        'vendor/lib.go': 'package x\n',
        'dist/app.min.js': 'x',
        'package-lock.json': '{}\n',
        'config.json': '{\n"a": 1\n}\n',
        'blob.c': Buffer.from([0x69, 0x6e, 0x74, 0x00, 0x01]),
      }),
      base,
    );
    assert.deepEqual(
      result.languages.map((l) => [l.name, l.lines]),
      [['JavaScript', 2]],
    );
    assert.ok(result.skippedFiles >= 3);
  });

  it('honours ignore patterns, hidden languages and the data option', async () => {
    const files = { 'a.py': 'x = 1\n', 'docs/gen.py': 'y = 2\n', 'b.sh': 'echo\n', 'c.yml': 'a: 1\n' };
    const result = await countTarball(await tarball(files), { ...base, ignore: ['docs/'], hiddenLanguages: ['shell'], includeData: true });
    assert.deepEqual(result.languages.map((l) => [l.name, l.files]).sort(), [
      ['Python', 1],
      ['YAML', 1],
    ]);
  });
});
