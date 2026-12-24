/** Offline comparison only. Run from the repository root with node --import tsx. */
import fs from 'node:fs'
import { AllusionFinder } from '../../electron/engine/allusionFinder'
import { SemanticMatcher, loadEmbedder, loadJudge, type SemanticCandidate } from '../../electron/engine/semanticMatcher'
import fixtures from '../recognition/allusions.json'
import extra from './context-cases.json'

type Hit = SemanticCandidate | null
type Case = { group: string; before: string; said: string; expected: (string | number)[][] }
const margin = 0.10

// Preserve the production model, judge and name handling. Observe the second
// distinct section in the same search and reuse identical model inputs.
class MeasuredSearch extends SemanticMatcher {
  private cache = new Map<string, SemanticCandidate[]>()
  readonly leads = new WeakMap<SemanticCandidate, number>()

  override async search(text: string, limit = 4, boost?: (book: string, chapter: number) => number) {
    if (![1, 2].includes(limit) || boost) throw Error('Automatic search changed. Check the experiment.')
    let hits = this.cache.get(text)
    if (!hits) {
      hits = await super.search(text, 2)
      this.cache.set(text, hits)
      if (hits[0]) this.leads.set(hits[0], hits[1] ? hits[0].score - hits[1].score : Infinity)
    }
    return hits.slice(0, limit)
  }
}

function cases(): Case[] {
  const names = ['David', 'Paul', 'Peter', 'Mary', 'Joseph', 'Moses', 'John', 'Abraham']
  const named = fixtures.afterAName
  return [
    ...named.map(c => ({ ...c, group: 'Earlier name' })),
    ...named.map((c, i) => ({ ...c, before: named[(i + 7) % named.length].before, group: 'Unrelated earlier name' })),
    ...fixtures.everydayStories.flatMap(said => names.map(before => ({ before, said, expected: [], group: 'Everyday after name' }))),
    ...extra.pairs.flatMap(([name, biblical, ordinary, book, chapter]) => [
      { before: String(name), said: String(biblical), expected: [[book, chapter]], group: 'New retellings' },
      { before: String(name), said: String(ordinary), expected: [], group: 'New everyday echoes' }
    ])
  ]
}

async function compare() {
  const search = new MeasuredSearch()
  if (!search.loadVectors('electron/data/passages/bsb-vectors.bin')) throw Error('Missing or incompatible passage vectors')
  const embedder = await loadEmbedder('data/models/all-MiniLM-L6-v2')
  try {
    search.setEmbedder(embedder)
    const judge = await loadJudge('data/models/ms-marco-MiniLM-L-6-v2')
    try { await measure(search, judge) } finally { await judge.release() }
  } finally { await embedder.release() }
}

async function measure(search: MeasuredSearch, judge: Awaited<ReturnType<typeof loadJudge>>) {
  const scores = new Map<string, number>()
  const finder = new AllusionFinder({
    semantic: search, detectStory: () => null,
    async judge(heard, text) {
      const key = JSON.stringify([heard, text])
      if (!scores.has(key)) scores.set(key, await judge(heard, text))
      return scores.get(key)!
    }
  })
  const totals = new Map<string, number[][]>()
  const changes = []
  for (const c of cases()) {
    finder.names.reset()
    finder.sermon.reset()
    const direct = await finder.suggest(c.said, 1_000)
    finder.names.note(c.before, 0)
    const current = await finder.suggest(c.said, 1_000)
    const lead = current ? search.leads.get(current)! : null
    const uncertain = lead !== null && lead < margin && current?.ref !== direct?.ref
    // Dropping a winner can resurrect a different, weaker reference.
    // Compare that fallback to saying nothing until more speech arrives.
    const choices = [direct, current, uncertain ? direct : current, uncertain ? null : current]
    const score = (hit: Hit) => !hit ? 2 : c.expected.some(([b, ch]) => hit.book === b && hit.chapter === ch) ? 0 : 1
    const counts = totals.get(c.group) ?? choices.map(() => [0, 0, 0])
    choices.forEach((hit, i) => counts[i][score(hit)]++)
    totals.set(c.group, counts)
    if (uncertain) changes.push({ ...c, lead, direct: direct?.ref ?? null, current: current?.ref })
  }
  console.log('Correct chapter / wrong / silent. An everyday sentence should be silent.')
  console.table([...totals].map(([group, counts]) => {
    const [noName, current, fallback, wait] = counts.map(c => c.join('/'))
    return { group, noName, current, fallback, wait }
  }))
  if (process.argv.includes('--details')) console.log(JSON.stringify(changes, null, 2))
  const dest = process.argv.indexOf('--save')
  if (dest > -1) fs.writeFileSync(process.argv[dest + 1], JSON.stringify({
    margin, columns: ['noName', 'current', 'fallback', 'wait'], outcomes: ['correctChapter', 'wrong', 'silent'],
    counts: Object.fromEntries(totals), changes,
  }, null, 2) + '\n', { flag: 'wx' })
}
void compare()
