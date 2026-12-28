import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLinks } from './check-links.mjs';

const script = fileURLToPath(new URL('./check-links.mjs', import.meta.url));

function repository(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'check-links-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    writeFileSync(path.join(root, name), text);
  }
  return root;
}

const run = (root) => spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8', timeout: 30_000 });

test('a broken relative link fails the run and is named', (t) => {
  const root = repository(t, {
    'README.md': '[ok](docs/a.md)\n[gone](docs/missing.md)\n[outside](../elsewhere.md)\n[ref]: nowhere.md\n',
    'docs/a.md': '[up](../README.md#top) [bad](b.md "title")\n',
  });
  assert.deepEqual(checkLinks(root).broken, [
    'README.md:2 -> docs/missing.md',
    'README.md:3 -> ../elsewhere.md',
    'README.md:4 -> nowhere.md',
    'docs/a.md:1 -> b.md',
  ]);
  const result = run(root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /docs\/missing\.md/);
});

test('URLs, fragments, code, encoded and root-relative links pass', (t) => {
  const root = repository(t, {
    'README.md': [
      '[web](https://example.com/x.md) [mail](mailto:a@example.com) [here](#part)',
      '[folder](docs/) [spaced](docs/a%20b.md) [rooted](/docs/a%20b.md) [angled](<docs/a b.md>)',
      '`[inline](gone.md)`',
      '```',
      '[fenced](gone.md)',
      '```',
    ].join('\n'),
    'docs/a b.md': 'text\n',
  });
  assert.deepEqual(checkLinks(root).broken, []);
  assert.equal(run(root).status, 0);
});
