import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { importMacRoutedFeed } from '../scripts/import-mac-routed-feed.mjs'

test('central digest import preserves provenance and the last valid snapshot', (t) => {
  const repo = mkdtempSync(path.join(tmpdir(), 'kk-central-feed-'))
  t.after(() => rmSync(repo, { recursive: true, force: true }))
  for (const folder of ['export', 'news-digests', 'site/data']) {
    mkdirSync(path.join(repo, folder), { recursive: true })
  }
  const date = '2026-12-05'
  const filename = `${date}-digest.md`
  const source = path.join(repo, `export/digest-${date}.md`)
  const canonical = path.join(repo, 'news-digests', filename)
  const snapshot = path.join(repo, 'news-digests/news-feed-latest.json')
  const generatedData = path.join(repo, 'site/data/news-articles.json')
  const now = new Date(`${date}T23:30:00Z`)
  const generated = new Date(`${date}T23:20:00Z`)
  writeFileSync(source, '# Central digest')
  utimesSync(source, generated, generated)
  writeFileSync(canonical, '# Central digest')
  const old = JSON.stringify({ generated: `${date}T16:00:00Z`, articles: [] })
  writeFileSync(snapshot, old)
  const story = {
    filename, title: 'Example release', source: 'Example',
    url: 'https://example.com/news', date: '2026-12-04T10:00:00Z', tags: ['Release'],
  }
  const setArticles = (...articles) => writeFileSync(generatedData, JSON.stringify({ articles }))
  const run = () => importMacRoutedFeed({ source, repo, now })
  setArticles({ ...story, filename: '2026-12-04-digest.md' })
  assert.throws(run, /No built stories/)
  assert.equal(readFileSync(snapshot, 'utf8'), old)

  setArticles(story, story, { ...story, filename: '2026-12-04-digest.md' })
  assert.deepEqual(run(), { imported: true, articleCount: 1, date })
  assert.deepEqual(run(), { imported: false, reason: 'snapshot unchanged' })
  const fresh = readFileSync(snapshot, 'utf8')
  const feed = JSON.parse(fresh)
  assert.equal(feed.provenance, 'rooms-os-central-news')
  assert.equal(feed.generated, generated.toISOString())
  assert.equal(feed.issue_date, date)
  assert.equal(feed.articles[0].date, story.date)

  const earlier = new Date(`${date}T20:00:00Z`)
  utimesSync(source, earlier, earlier)
  assert.deepEqual(run(), { imported: false, reason: 'newer snapshot already committed' })
  const stale = new Date('2026-12-03T10:00:00Z')
  utimesSync(source, stale, stale)
  assert.throws(run, /outside the 24-hour publication window/)
  utimesSync(source, generated, generated)
  setArticles({ ...story, url: 'http://example.com/news' })
  assert.throws(run, /Unsafe public source URL/)
  writeFileSync(canonical, '# Different bytes')
  assert.throws(run, /does not match central export/)
  assert.equal(readFileSync(snapshot, 'utf8'), fresh)
})
