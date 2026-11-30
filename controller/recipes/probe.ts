import { DOORS, type Ability, type Door } from './schema'

/**
 * The probe: a minute with an app nobody has taught, answering "which doors
 * does it open?" before anyone records a click. It reads the app's whole
 * accessibility tree once, knocks on the ports its process listens on, and
 * adds what we already know about the vendor; from that it proposes a rung of
 * the ladder (schema.ts `DOORS`) per ability and says what to try first.
 *
 * It is advice, not proof: the recipe that follows is still taught and
 * rehearsed against the real app (cli/rehearse.ts).
 */
export interface SeenElement {
  role?: string
  title?: string
  help?: string
  id?: string
  class?: string
  actions?: string[]
  /** Windows: the control is a window of its own and can be sent messages. */
  windowed?: boolean
}

export interface PortKnock {
  port: number
  /** What answered an HTTP GET on it, if anything: status and the Server header or the first words of the body. */
  answered?: { status: number; says: string }
}

export type Toolkit = 'delphi' | 'wpf' | 'winforms' | 'web' | 'qt' | 'cocoa' | 'unknown'

export interface TreeFacts {
  elements: number
  truncated: boolean
  named: number
  withId: number
  withAction: number
  windowed: number
  toolkit: Toolkit
  /** The commonest window classes, for a human eye. */
  classes: Array<{ class: string; count: number }>
}

export interface VendorNote {
  /** Which abilities the known door covers. */
  abilities: Ability[]
  door: Door
  note: string
}

/**
 * What we know about vendors' own doors, by executable (Windows) or bundle
 * id (macOS), from reading their documentation and the companion modules.
 * Each is a lead to check, not a promise.
 */
export const VENDOR_NOTES: Record<string, VendorNote[]> = {
  'propresenter.exe': [{ abilities: ['findVerse', 'findSong', 'show', 'clear', 'next', 'previous'], door: 'api', note: 'ProPresenter has an HTTP API (controller/propresenter); Trilorah drives it with no recipe once Network is enabled in its preferences.' }],
  'com.renewedvision.propresenter': [{ abilities: ['findVerse', 'findSong', 'show', 'clear', 'next', 'previous'], door: 'api', note: 'ProPresenter has an HTTP API (controller/propresenter); Trilorah drives it with no recipe once Network is enabled in its preferences.' }],
  'openlp.exe': [{ abilities: ['findVerse', 'findSong', 'show', 'clear', 'next', 'previous'], door: 'api', note: 'OpenLP has a Remote API on port 4316 (controller/openlp); Trilorah drives it with no recipe. Its accessibility tree took 40–80 s a look, so do not go that way.' }],
  'easyworship.exe': [
    { abilities: ['next', 'previous', 'show', 'clear'], door: 'api', note: 'EasyWorship 7 has a Remote TCP protocol (the one its phone remote uses) that can step slides and go live, but it needs pairing in EasyWorship and cannot search the library. Not used yet.' },
    { abilities: ['findVerse', 'findSong', 'show', 'clear', 'next', 'previous', 'restore'], door: 'message', note: 'Delphi: every control is a window of its own and answers a posted click; its arrows ignore a synthetic pointer. The shipped recipe is all `via: message`.' },
  ],
  'pewbeam.exe': [{ abilities: ['show', 'clear'], door: 'api', note: 'Pewbeam has an HTTP API on port 8080 (/api/status, /api/control) that reports state and steps its queue, but cannot pick a verse; its OSC next/prev were "still being wired through" when read (2026-11).' }],
  'presenter.exe': [{ abilities: ['next', 'previous'], door: 'api', note: 'Presenter (WorshipTools) lists OSC with next/prev only.' }],
  'mediashout 7.exe': [{ abilities: ['findVerse'], door: 'pointer', note: 'The Bibles toolbar button answers an accessibility press with "pressed" and opens nothing; only a real click opens its panel. Everything else is reached by name or id.' }],
}

/** Which toolkit drew the app, read off its window classes: it decides which doors can open at all. */
export function toolkitOf(elements: SeenElement[], platform: NodeJS.Platform): Toolkit {
  if (platform === 'darwin') return 'cocoa'
  const classes = elements.map((e) => e.class ?? '')
  const n = Math.max(1, classes.filter(Boolean).length)
  const share = (test: (c: string) => boolean) => classes.filter((c) => c && test(c)).length / n
  if (share((c) => /^Chrome_|^Intermediate D3D|RenderWidgetHost|^CefBrowserWindow/i.test(c)) > 0.2) return 'web'
  if (share((c) => /^Qt\d|^QWidget|^Qt5|^Qt6/i.test(c)) > 0.3) return 'qt'
  if (share((c) => /^WindowsForms/i.test(c)) > 0.3) return 'winforms'
  // Delphi/VCL: classes named after their component type (TPanel, TsdSpeedButton, TAdvGlowButton),
  // and every control a window of its own. EasyWorship 7 on the owner's PC: 207 controls, 187 windowed.
  const windowed = elements.filter((e) => e.windowed).length / Math.max(1, elements.length)
  if (share((c) => /^T[A-Za-z][A-Za-z0-9_]{2,}$/.test(c)) > 0.3 && windowed > 0.5) return 'delphi'
  // WPF controls carry no window class of their own (only the hosting HwndWrapper does); the tree is mostly classless.
  if (classes.filter((c) => !c).length / Math.max(1, classes.length) > 0.6 && classes.some((c) => /HwndWrapper/.test(c))) return 'wpf'
  return 'unknown'
}

export function treeFacts(elements: SeenElement[], truncated: boolean, platform: NodeJS.Platform): TreeFacts {
  const counts = new Map<string, number>()
  for (const e of elements) if (e.class) counts.set(e.class, (counts.get(e.class) ?? 0) + 1)
  return {
    elements: elements.length,
    truncated,
    named: elements.filter((e) => (e.title && e.title.trim()) || (e.help && e.help.trim())).length,
    withId: elements.filter((e) => e.id && e.id.trim()).length,
    withAction: elements.filter((e) => e.actions && e.actions.length > 0).length,
    windowed: elements.filter((e) => e.windowed).length,
    toolkit: toolkitOf(elements, platform),
    classes: [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c, count]) => ({ class: c, count })),
  }
}

export interface Proposal {
  ability: Ability
  door: Door
  why: string
}

export interface ProbeReport {
  app: { id: string; name: string; version?: string }
  platform: 'windows' | 'macos'
  tree: TreeFacts
  ports: PortKnock[]
  vendor: VendorNote[]
  proposals: Proposal[]
  /** Things the probe cannot see and a person must look up. */
  toCheck: string[]
}

const ALL: Ability[] = ['findVerse', 'findSong', 'show', 'clear', 'next', 'previous', 'restore']

/** From what was seen, the rung to try first for each ability, and why. */
export function propose(tree: TreeFacts, ports: PortKnock[], vendor: VendorNote[]): Proposal[] {
  const answered = ports.filter((p) => p.answered)
  const n = Math.max(1, tree.elements)
  const named = tree.named / n, acting = tree.withAction / n, windowed = tree.windowed / n
  const screen = ((): { door: Door; why: string } => {
    if (tree.elements === 0) return { door: 'pointer', why: 'the accessibility tree is empty: nothing to aim at but places on the screen — check the app is not running as administrator, and whether it draws its own controls (a game-style canvas)' }
    if (tree.toolkit === 'delphi' || (windowed > 0.6 && acting < 0.1)) return { door: 'message', why: `${tree.toolkit === 'delphi' ? 'Delphi/VCL' : 'per-control windows'}: ${Math.round(windowed * 100)}% of controls are windows of their own and ${Math.round(acting * 100)}% offer an accessibility action — post clicks and keys to the control's window (via: message), as EasyWorship's recipe does` }
    if (named > 0.3 && acting > 0.1) return { door: 'accessible', why: `${Math.round(named * 100)}% of controls carry a name and ${Math.round(acting * 100)}% an action — aim by name or id` }
    if (tree.withId > 0 || named > 0.1) return { door: 'structural', why: `few named controls (${Math.round(named * 100)}%) — aim by id, class and place; expect to re-teach after updates` }
    return { door: 'pointer', why: `almost nothing is named or actionable (${Math.round(named * 100)}% named) — a real click at the control's place, the brittlest door` }
  })()
  const out: Proposal[] = []
  for (const ability of ALL) {
    const vendorDoor = vendor.filter((v) => v.abilities.includes(ability)).sort((a, b) => DOORS.indexOf(a.door) - DOORS.indexOf(b.door))[0]
    if (vendorDoor && vendorDoor.door === 'api') {
      out.push({ ability, door: 'api', why: `${vendorDoor.note}${answered.length ? ` Something answers on ${answered.map((p) => p.port).join(', ')}.` : ' Nothing answered an HTTP knock on its ports; enable or pair it first.'}` })
      continue
    }
    if (ability === 'next' || ability === 'previous' || ability === 'clear') {
      out.push({ ability, door: screen.door === 'message' ? 'message' : 'hotkey', why: screen.door === 'message'
        ? `${screen.why}; a posted key may do, once rehearsed`
        : `most presentation apps step and clear from the keyboard (arrows, space, Escape, F-keys, B) — read the vendor's shortcuts and prefer a key over a button; else ${screen.door} (${screen.why})` })
      continue
    }
    out.push({ ability, door: vendorDoor ? vendorDoor.door : screen.door, why: vendorDoor ? vendorDoor.note : screen.why })
  }
  return out
}

export function assess(input: { app: ProbeReport['app']; platform: NodeJS.Platform; elements: SeenElement[]; truncated: boolean; ports: PortKnock[] }): ProbeReport {
  const tree = treeFacts(input.elements, input.truncated, input.platform)
  const vendor = VENDOR_NOTES[input.app.id.toLowerCase()] ?? []
  const toCheck = [
    "the vendor's keyboard shortcuts for next, previous, clear/blank and go live (the probe cannot see a hotkey)",
    'whether a remote-control protocol or companion module exists for it (bitfocus/companion-module-*)',
  ]
  if (tree.truncated) toCheck.push('the tree was cut short: run see with --limit higher before trusting the percentages')
  if (input.platform === 'win32' && tree.elements === 0) toCheck.push('an app running as administrator is invisible to a normal process (UIPI): trilorah-inspect check says')
  return { app: input.app, platform: input.platform === 'win32' ? 'windows' : 'macos', tree, ports: input.ports, vendor, proposals: propose(tree, input.ports, vendor), toCheck }
}

/** The listening TCP ports owned by one process, from `netstat -ano -p tcp` (Windows) or `lsof -nP -iTCP -sTCP:LISTEN -p <pid>` (macOS). */
export function portsOfPid(listing: string, pid: number, platform: NodeJS.Platform): number[] {
  const ports = new Set<number>()
  for (const line of listing.split(/\r?\n/)) {
    const m = platform === 'win32'
      ? line.match(/^\s*TCP\s+\S+:(\d{1,5})\s+\S+\s+LISTENING\s+(\d+)\s*$/i)
      : line.match(/^\S+\s+(\d+)\s.*?:(\d{1,5})\s+\(LISTEN\)/)
    if (!m) continue
    const [port, owner] = platform === 'win32' ? [Number(m[1]), Number(m[2])] : [Number(m[2]), Number(m[1])]
    if (owner === pid && port > 0 && port < 65536) ports.add(port)
  }
  return [...ports].sort((a, b) => a - b)
}

export function formatReport(r: ProbeReport): string {
  const lines: string[] = []
  lines.push(`${r.app.name}${r.app.version ? ` ${r.app.version}` : ''} (${r.app.id}, ${r.platform})`)
  const t = r.tree
  lines.push(`  tree: ${t.elements} controls${t.truncated ? ' (cut short)' : ''}; ${t.named} named, ${t.withId} with an id, ${t.withAction} with an action${r.platform === 'windows' ? `, ${t.windowed} windows of their own` : ''}; toolkit ${t.toolkit}`)
  if (t.classes.length) lines.push(`  classes: ${t.classes.map((c) => `${c.class} ×${c.count}`).join(', ')}`)
  lines.push(r.ports.length ? `  ports: ${r.ports.map((p) => `${p.port}${p.answered ? ` (HTTP ${p.answered.status}: ${p.answered.says})` : ' (no HTTP)'}`).join(', ')}` : '  ports: none listening')
  for (const v of r.vendor) lines.push(`  known: ${v.door} for ${v.abilities.join(', ')} — ${v.note}`)
  lines.push('  try first:')
  for (const p of r.proposals) lines.push(`    ${p.ability.padEnd(10)} ${p.door.padEnd(11)} ${p.why}`)
  lines.push('  still to check by hand:')
  for (const c of r.toCheck) lines.push(`    - ${c}`)
  return lines.join('\n')
}
