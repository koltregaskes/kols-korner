import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const check = fileURLToPath(new URL('../scripts/check-news-freshness.mjs', import.meta.url));

test('a routed issue can contain only stories published before the issue date', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'kk-digest-freshness-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  for (const dir of ['site/data', 'content', 'news-digests']) {
    mkdirSync(join(cwd, dir), { recursive: true });
  }
  const filename = '2026-12-02-digest.md';
  writeFileSync(join(cwd, 'content/daily-digest-2026-12-02.md'), '# Issue');
  writeFileSync(join(cwd, 'news-digests', filename), '# Routed issue');
  const run = (articles) => {
    writeFileSync(join(cwd, 'site/data/news-articles.json'), JSON.stringify({ articles }));
    return spawnSync(process.execPath, [check, '--required-date', '2026-12-02'], {
      cwd, encoding: 'utf8',
    });
  };
  const valid = run([{ filename, date: '2026-12-01T18:43:00Z' }]);
  assert.equal(valid.status, 0, valid.stderr);
  assert.match(valid.stdout, /latest source article date 2026-12-01/);

  const missing = run([{ filename: '2026-12-03-digest.md', date: '2026-12-03T18:43:00Z' }]);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /no generated articles found for 2026-12-02-digest.md/);
});
