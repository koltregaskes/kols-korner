import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const monthPattern = months.map(month =>
  month.length > 3 ? `${month.slice(0, 3)}(?:${month.slice(3)})?` : month,
).join('|')
const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(${monthPattern})[.,]?\\s+(20\\d{2})\\b`, 'gi')
const monthFirst = new RegExp(`\\b(${monthPattern})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(20\\d{2})\\b`, 'gi')
const iso = /\b20\d{2}-\d{2}-\d{2}\b/g
const london = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' })

// Each entry identifies wording that describes an announcement, proposal or
// deadline already known on the issue date, rather than a later event as fact.
const archivedProjections = {
  'daily-digest-2026-04-26.md': ['2027-11-01', 'would have imposed the country’s first statewide moratorium'],
  'daily-digest-2026-05-22.md': ['2026-05-31', 'beyond the prior May 31, 2026 cutoff'],
  'daily-digest-2026-07-29.md': ['2026-10-27', 'scheduled for 23-27 October 2026'],
  'daily-digest-2026-10-03.md': ['2027-04-01', 'Schedules Three GPT-5 API Models for Shutdown on April 1, 2027'],
  'daily-digest-2026-10-24.md': ['2026-11-04', 'Full model weights will be released by Nov 4, 2026'],
  'daily-digest-2026-12-07.md': ['2027-03-01', 'accepting benchmark tasks through March 1, 2027'],
}

function dateKey(value) {
  const parsed = new Date(value)
  const date = Number.isFinite(parsed.getTime()) ? parsed.toISOString().slice(0, 10) : ''
  return date === value ? date : ''
}

function namedDate(day, month, year) {
  const index = months.findIndex(name => name.toLowerCase().startsWith(month.toLowerCase()))
  return dateKey(`${year}-${String(index + 1).padStart(2, '0')}-${day.padStart(2, '0')}`)
}

function explicitDates(line) {
  const prose = line.replace(/https?:\/\/[^\s)]+/gi, '')
  return [
    ...Array.from(prose.matchAll(iso), match => dateKey(match[0])),
    ...Array.from(prose.matchAll(dayFirst), ([, day, month, year]) => namedDate(day, month, year)),
    ...Array.from(prose.matchAll(monthFirst), ([, month, day, year]) => namedDate(day, month, year)),
  ].filter(Boolean)
}

export function inspectChronology(root = process.cwd()) {
  const errors = []
  const forwardReferences = []
  const content = path.join(root, 'content')
  let articles = 0
  let reviewedProjections = 0
  for (const file of readdirSync(content, { recursive: true }).sort()) {
    if (!file.endsWith('.md') || /^(?:pages|templates|queue)[\\/]/.test(file) || file.toUpperCase().includes('CLAUDE.MD')) continue
    const raw = readFileSync(path.join(content, file), 'utf8')
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(raw)
    const fields = new Map(Array.from(
      (match?.[1] || '').matchAll(/^([\w-]+):[ \t]*(.*?)\r?$/gm),
      ([, key, value]) => [key, value.replace(/^['"]|['"]$/g, '')],
    ))
    if (fields.get('publish') === 'false') continue
    articles += 1
    const published = dateKey(fields.get('date'))
    if (!published) {
      errors.push(`${file}: missing or invalid publication date`)
      continue
    }
    const firstBodyLine = match[0].split(/\r?\n/).length
    for (const [index, line] of raw.slice(match[0].length).split(/\r?\n/).entries()) {
      for (const date of new Set(explicitDates(line))) {
        if (date <= published) continue
        const projection = archivedProjections[file]
        if (projection?.[0] === date && line.includes(projection[1])) {
          reviewedProjections += 1
          continue
        }
        forwardReferences.push(`${file}:${firstBodyLine + index}: ${date} follows publication on ${published}`)
      }
    }
  }

  const archive = JSON.parse(readFileSync(path.join(root, 'site/data/news-articles.json'), 'utf8')).articles
  for (const item of archive) {
    const issue = dateKey(item.filename?.replace(/-digest\.md$/, ''))
    const published = new Date(item.date)
    if (!issue || !Number.isFinite(published.getTime())) {
      errors.push(`${item.filename}: invalid issue or source timestamp for ${item.title}`)
      continue
    }
    const sourceDay = london.format(published)
    if (sourceDay > issue) {
      errors.push(`${item.filename}: source date ${sourceDay} is after its issue date for ${item.title}`)
    }
  }
  return { articles, stories: archive.length, reviewedProjections, errors, forwardReferences }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { articles, stories, reviewedProjections, errors, forwardReferences } = inspectChronology()
  console.log(`Chronology checked ${articles} published Markdown files and ${stories} routed stories. ${errors.length} date errors and ${forwardReferences.length} forward references for editorial review. ${reviewedProjections} reviewed projections.`)
  for (const error of errors) console.error(error)
  for (const reference of forwardReferences) console.log(reference)
  if (errors.length || forwardReferences.length) process.exitCode = 1
}
