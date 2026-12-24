import { Motifs } from './motifs.js';
import { Layouts } from './strokes.js';

// A variation chooses a pair, its direction, a station on the curve and a
// size relationship. There is no independent random x/y or arbitrary tilt.
export const ShapePair = (() => {
  const pairs = [['triangle','square'], ['circle','triangle'], ['square','circle']]
  const sizes = [[29,8], [17,6], [40,10], [23,6], [34,13], [15,5]]
  const total = 6 * 4 * sizes.length
  const clean = n => Number.isInteger(n) && n >= 0 && n < total ? n : 0
  const shapes = n => pairs[clean(n) % 3]
  const label = n => shapes(n).map(k => k[0].toUpperCase() + k.slice(1)).join(' + ')
  const round = n => +n.toFixed(3)

  // Use the same outline for the stroke and its clearance in the linework.
  // A curve ends just before each symbol instead of running through its centre.
  function outline(type, x, y, r) {
    const pt = (dx,dy) => round(x+dx) + ' ' + round(y+dy)
    if (type === 'circle') {
      const a = round(r)
      return `M${pt(-a,0)}a${a} ${a} 0 1 0 ${a*2} 0a${a} ${a} 0 1 0 ${-a*2} 0Z`
    }
    if (type === 'square') {
      const a = .9*r
      return `M${pt(-a,-a)}L${pt(a,-a)} ${pt(a,a)} ${pt(-a,a)}Z`
    }
    return `M${pt(0,-1.22*r)}L${pt(1.057*r,.61*r)} ${pt(-1.057*r,.61*r)}Z`
  }

  function bind(s, anchors, width, height) {
    const n = clean(s.variation)
    const parent = s.path === 'none' ? 'axis' : 'path'
    if (s[parent] === 'none') return []
    const [ox,oy,scale,turn] = anchors[parent]
    const station = Math.floor(n / 6) % 4
    const radii = sizes[Math.floor(n / 24)]
    const reversed = n % 6 >= 3
    return shapes(n).map((type,index) => {
      const end = (index === 1) !== reversed
      const [a,b] = Motifs.byId[s[parent]].site(end,station)
      // The station follows its path through a quarter turn. The symbol stays upright.
      const [px,py] = turn === -90 ? [b,-a] : [a,b]
      const x = round(ox + px * scale), y = round(oy + py * scale)
      const margin = Math.min(x,width-x,y,height-y)
      const r = round(Math.min(radii[index]*scale, (margin-15)/1.28))
      const gap = index === 0 ? 3.6 : 2.5
      return {
        type, x, y, r,
        cut: outline(type,x,y,r + gap*(type === 'triangle' ? 1.55 : 1)),
        mark: `<path data-shape="${type}" data-anchor="${parent}" d="${outline(type,x,y,r)}" fill="none" stroke="currentColor" stroke-width="${index === 0 ? 1.06 : 1.26}"/>`,
      }
    })
  }

  function randomizer(random = Math.random) {
    const sample = list => list[Math.floor(random()*list.length)]
    const other = (list,value) => sample(list.filter(item => item !== value))
    const pattern = current => 1 + (current + Math.floor(random()*9998)) % 9999
    let recent = [], remaining = []
    return function next(s, scope = 'pair') {
      if (scope === 'pattern') return {...s, variant:pattern(s.variant)}
      const out = {...s}
      if (scope === 'all') {
        out.layout = other(Object.keys(Layouts),s.layout)
        out.variant = pattern(s.variant)
        if (!s.brand) out.seed = 1 + (s.seed + Math.floor(random()*999998)) % 999999
        out.count = sample([2,3])
        out.dots = sample(['round','round','diamonds','staggered'])
        out.pitch = sample([5,6.6,6.6,8.6])
        out.texture = sample(['paper','paper','grain'])
      }
      if (scope === 'all' || scope === 'linework') {
        out.path = other(Motifs.family('B').map(m => m.id),s.path)
        const path = Motifs.byId[out.path]
        const axes = Motifs.family('C').filter(axis => (!path.layered || axis.quiet) && !path.avoid?.includes(axis.id))
        out.axis = other(axes.map(axis => axis.id),s.axis)
        if (scope === 'linework') return out
      }
      if (out.path === 'none' && out.axis === 'none') out.path = 'B1'
      // Rotate through all three pairings without repeating the last station
      // or size. The shared shape changes its prominence on the next print.
      const old = clean(s.variation)
      if (!remaining.some(i => i !== old % 3)) remaining = [0,1,2]
      const pair = other(remaining,old % 3)
      remaining = remaining.filter(i => i !== pair)
      const choices = []
      for (let n=pair;n<total;n+=3) {
        if (Math.floor(n/24) === Math.floor(old/24) || Math.floor(n/6)%4 === Math.floor(old/6)%4) continue
        if (!recent.includes(n)) choices.push(n)
      }
      out.variation = sample(choices)
      recent = [...recent.slice(-11),out.variation]
      return out
    }
  }
  return {bind,clean,label,randomizer,total}
})()
