/* eslint-disable no-console */
/**
 * Fails once the committed routed feed is a day old.
 *
 * The central Mac news publisher commits the site feed. The scheduled check
 * reports stale input without fetching sources or writing content.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const FEED_PATH = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'news-digests', 'news-feed-latest.json')
const WARN_AFTER_DAYS = 1
const HARD_MAX_DAYS = 3
const MISSING_SOURCE = 'Check the Rooms OS central export and Mac routed-news publisher receipt for Kol’s Korner. The publisher copies the central digest and imports the feed snapshot into news-digests/news-feed-latest.json.'

export function assessRoutedFeedFreshness(feed, now = new Date()) {
  if (!feed || typeof feed !== 'object' || !Array.isArray(feed.articles)) {
    throw new Error('Routed feed is missing articles.')
  }

  const nowMs = new Date(now).getTime()
  if (!Number.isFinite(nowMs)) {
    throw new Error('Routed feed freshness clock is invalid.')
  }

  const generatedMs = new Date(feed.generated).getTime()
  if (!Number.isFinite(generatedMs)) {
    throw new Error('Routed feed generated timestamp is missing or invalid.')
  }

  const itemTimes = feed.articles.map((article, index) => {
    const time = new Date(article?.date).getTime()
    if (!Number.isFinite(time)) {
      throw new Error(`Routed feed article ${index + 1} date is missing or invalid.`)
    }
    return time
  })
  if ([generatedMs, ...itemTimes].some(time => time > nowMs + 300000)) throw new Error('Routed feed timestamp is in the future.');
  const newestMs = itemTimes.length ? Math.max(...itemTimes) : generatedMs
  // Central issues contain date-only or older source stories. The export timestamp
  // measures delivery cadence; the story timestamps still detect future dates.
  const ageMs = feed.provenance === 'rooms-os-central-news'
    ? nowMs - generatedMs
    : Math.max(nowMs - generatedMs, nowMs - newestMs)
  const ageDays = ageMs / 86_400_000

  return {
    ageDays,
    generatedAt: new Date(generatedMs).toISOString(),
    newestItemAt: new Date(newestMs).toISOString(),
    warn: ageDays >= WARN_AFTER_DAYS,
    hardFail: ageDays > HARD_MAX_DAYS,
  }
}

export function formatReport(assessment) {
  return [
    `Routed feed is ${assessment.ageDays.toFixed(1)} days old (generated ${assessment.generatedAt}, newest item ${assessment.newestItemAt}).`,
    `This check fails at ${WARN_AFTER_DAYS} day so a missed refresh is visible before a ${HARD_MAX_DAYS}-day age.`,
    `Missing source: ${MISSING_SOURCE}`,
  ].join(' ')
}

function main() {
  const feed = JSON.parse(fs.readFileSync(FEED_PATH, 'utf8'))
  const assessment = assessRoutedFeedFreshness(feed)
  const report = formatReport(assessment)
  if (assessment.warn) {
    console.error(`::error title=Routed feed is going stale::${report}`)
    process.exitCode = 1
    return
  }
  console.log(report)
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) {
  try {
    main()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`::error title=Routed feed check failed::${message}`)
    process.exitCode = 1
  }
}

export { FEED_PATH, WARN_AFTER_DAYS, HARD_MAX_DAYS, MISSING_SOURCE }
