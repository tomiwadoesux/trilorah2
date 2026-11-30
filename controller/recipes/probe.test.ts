import { describe, expect, it } from 'vitest'
import { assess, formatReport, portsOfPid, propose, toolkitOf, treeFacts, type SeenElement } from './probe'

const delphi: SeenElement[] = [
  // As EasyWorship 7 looks: lower-case vendor prefixes in the class names, every control a window.
  ...Array.from({ length: 40 }, (_, i) => ({ role: 'Pane', class: i % 2 ? 'TsdSpeedButton' : 'TsdPanel', title: i % 4 === 0 ? 'Go Live' : undefined, windowed: true })),
]
const wpf: SeenElement[] = [
  { role: 'Window', class: 'HwndWrapper[MediaShout 7.exe;;abc]', title: 'MediaShout' },
  ...Array.from({ length: 30 }, (_, i) => ({ role: 'Button', title: `Button ${i}`, actions: ['press'], ...(i % 3 === 0 ? { id: `PART_${i}` } : {}) })),
]
const web: SeenElement[] = [
  { role: 'Pane', class: 'Chrome_WidgetWin_1' }, { role: 'Document', class: 'Chrome_RenderWidgetHostHWND' },
  ...Array.from({ length: 20 }, (_, i) => ({ role: 'Button', title: `btn ${i}`, actions: ['press'] })),
]

describe('toolkit', () => {
  it('reads Delphi, WPF and web apps off their window classes', () => {
    expect(toolkitOf(delphi, 'win32')).toBe('delphi')
    expect(toolkitOf(wpf, 'win32')).toBe('wpf')
    expect(toolkitOf(web, 'win32')).toBe('web')
    expect(toolkitOf(wpf, 'darwin')).toBe('cocoa')
  })
})

describe('proposals', () => {
  it('sends a Delphi app through the message door, with posted keys for stepping', () => {
    const p = propose(treeFacts(delphi, false, 'win32'), [], [])
    expect(p.find((x) => x.ability === 'show')?.door).toBe('message')
    expect(p.find((x) => x.ability === 'next')?.door).toBe('message')
    expect(p.find((x) => x.ability === 'show')?.why).toMatch(/Delphi/)
  })

  it('sends a named, actionable app through accessibility, and stepping through hotkeys', () => {
    const p = propose(treeFacts(wpf, false, 'win32'), [], [])
    expect(p.find((x) => x.ability === 'findVerse')?.door).toBe('accessible')
    expect(p.find((x) => x.ability === 'next')?.door).toBe('hotkey')
    expect(p.find((x) => x.ability === 'clear')?.why).toMatch(/shortcuts/)
  })

  it("puts the vendor's own API first wherever we know of one, and says whether anything answered", () => {
    const r = assess({ app: { id: 'EasyWorship.exe', name: 'EasyWorship', version: '7.4.2.12' }, platform: 'win32', elements: delphi, truncated: false, ports: [{ port: 50001 }] })
    const next = r.proposals.find((x) => x.ability === 'next')!
    expect(next.door).toBe('api')
    expect(next.why).toMatch(/Remote TCP/)
    expect(next.why).toMatch(/Nothing answered/)
    expect(r.proposals.find((x) => x.ability === 'findVerse')?.door).toBe('message')
    expect(r.vendor.length).toBe(2)
    const text = formatReport(r)
    expect(text).toContain('EasyWorship 7.4.2.12 (EasyWorship.exe, windows)')
    expect(text).toContain('toolkit delphi')
    expect(text).toContain('50001 (no HTTP)')
  })

  it('an empty tree is the pointer door and a warning about administrator', () => {
    const r = assess({ app: { id: 'Mystery.exe', name: 'Mystery' }, platform: 'win32', elements: [], truncated: false, ports: [] })
    expect(r.proposals.find((x) => x.ability === 'show')?.door).toBe('pointer')
    expect(r.toCheck.some((c) => /administrator/.test(c))).toBe(true)
  })
})

describe('ports of a process', () => {
  it('reads the listening ports a pid owns from netstat and lsof', () => {
    const netstat = [
      '  Proto  Local Address          Foreign Address        State           PID',
      '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1234',
      '  TCP    0.0.0.0:8080           0.0.0.0:0              LISTENING       4242',
      '  TCP    127.0.0.1:52273        0.0.0.0:0              LISTENING       4242',
      '  TCP    127.0.0.1:52273        127.0.0.1:60000        ESTABLISHED     4242',
    ].join('\n')
    expect(portsOfPid(netstat, 4242, 'win32')).toEqual([8080, 52273])
    const lsof = 'ProPresen 4242 ayo   12u  IPv4 0x1  0t0  TCP *:52273 (LISTEN)\nnode      99   ayo   20u  IPv4 0x2  0t0  TCP 127.0.0.1:3000 (LISTEN)'
    expect(portsOfPid(lsof, 4242, 'darwin')).toEqual([52273])
  })
})
