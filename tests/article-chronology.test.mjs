import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { inspectChronology } from '../scripts/check-article-chronology.mjs'

test('published articles and routed issues pass the chronology check', () => {
  const result = inspectChronology()
  assert.ok(result.articles > 0 && result.stories > 0)
  assert.deepEqual([...result.errors, ...result.forwardReferences], [])
})

test('chronology flags later source and prose dates and ignores drafts and URL dates', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'kk-chronology-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const folder of ['content', 'content/queue', 'site/data']) {
    mkdirSync(path.join(root, folder), { recursive: true })
  }
  const publish = date => `---\ndate: ${date}\n---\n`
  writeFileSync(path.join(root, 'content/essay.md'),
    publish('2026-06-03') + 'Earlier on 2 June 2026.\nLater on June 4, 2026.\n[Archive](https://example.org/2027-01-01)\n')
  writeFileSync(path.join(root, 'content/draft.md'), '---\npublish: false\n---\n')
  writeFileSync(path.join(root, 'content/queue/README.md'), '# Queue')
  writeFileSync(path.join(root, 'site/data/news-articles.json'), JSON.stringify({
    articles: [
      { filename: '2026-06-03-digest.md', title: 'Earlier', date: '2026-06-02T20:00:00Z' },
      { filename: '2026-06-03-digest.md', title: 'After London midnight', date: '2026-06-03T23:30:00Z' },
    ],
  }))
  const result = inspectChronology(root)
  assert.equal(result.articles, 1)
  assert.deepEqual(result.forwardReferences, ['essay.md:5: 2026-06-04 follows publication on 2026-06-03'])
  assert.deepEqual(result.errors, ['2026-06-03-digest.md: source date 2026-06-04 is after its issue date for After London midnight'])
})
