import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { assessRoutedFeedFreshness, FEED_PATH } from './check-routed-feed-freshness.mjs'

const site = "Kol's Korner"
const digestName = /^(?:digest-(\d{4}-\d{2}-\d{2})|(\d{4}-\d{2}-\d{2})-digest)\.md$/

export function importMacRoutedFeed({
  source,
  repo = path.dirname(path.dirname(FEED_PATH)),
  now = new Date(),
}) {
  const [, prefixDate, suffixDate] = digestName.exec(path.basename(source)) || []
  const date = prefixDate || suffixDate
  if (!date) throw new Error('Expected a date-keyed routed Markdown export from the central Mac pipeline.')

  const filename = `${date}-digest.md`
  const exportBytes = readFileSync(source)
  const exportedAt = statSync(source).mtime
  const canonical = path.join(repo, 'news-digests', filename)
  if (!exportBytes.equals(readFileSync(canonical))) {
    throw new Error(`Canonical digest does not match central export: ${filename}.`)
  }

  const { articles: built } = JSON.parse(readFileSync(path.join(repo, 'site/data/news-articles.json'), 'utf8'))
  const articles = []
  const seen = new Set()
  for (const story of built.filter(item => item.filename === filename)) {
    const url = new URL(story.url)
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error(`Unsafe public source URL in ${filename}.`)
    }
    if (seen.has(url.href)) continue
    seen.add(url.href)
    const { title, source, summary, date, tags, category } = story
    articles.push({ title, source, url: url.href, summary, date, tags, category })
  }
  if (!articles.length) throw new Error(`No built stories for central issue ${date}.`)

  if (now - exportedAt >= 86_400_000 || exportedAt - now > 300_000) {
    throw new Error(`Central export timestamp is outside the 24-hour publication window: ${exportedAt.toISOString()}.`)
  }
  const feed = {
    generated: exportedAt.toISOString(),
    site,
    article_count: articles.length,
    articles,
    issue_date: date,
    provenance: 'rooms-os-central-news',
  }
  assessRoutedFeedFreshness(feed, now)

  const destination = path.join(repo, 'news-digests/news-feed-latest.json')
  const previous = JSON.parse(readFileSync(destination, 'utf8'))
  if (previous.issue_date > date || new Date(previous.generated) > exportedAt) {
    return { imported: false, reason: 'newer snapshot already committed' }
  }

  const next = `${JSON.stringify(feed, null, 2)}\n`
  if (next === readFileSync(destination, 'utf8')) {
    return { imported: false, reason: 'snapshot unchanged' }
  }
  const temporary = `${destination}.${randomUUID()}.tmp`
  try {
    writeFileSync(temporary, next, { flag: 'wx' })
    renameSync(temporary, destination)
  } finally {
    rmSync(temporary, { force: true })
  }
  return { imported: true, articleCount: articles.length, date }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [source, ...extra] = process.argv.slice(2)
    if (!source || extra.length) {
      throw new Error('Usage: node scripts/import-mac-routed-feed.mjs /path/to/digest-YYYY-MM-DD.md')
    }
    console.log(JSON.stringify(importMacRoutedFeed({ source })))
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
