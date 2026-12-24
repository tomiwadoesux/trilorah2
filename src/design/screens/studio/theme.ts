import { ShapePair, Still, type PrintInks, type Recipe } from '../../../../web/src/app/brand/generators/field/print'
import hills from '../../../assets/backgrounds/valley.jpg'
import peaks from '../../../assets/backgrounds/mountains.jpg'
import bay from '../../../assets/backgrounds/bay.jpg'
import dusk from '../../../assets/backgrounds/sunset.jpg'

export const photos = { Valley: hills, Mountains: peaks, Shore: bay, Dusk: dusk }
export const fonts: Record<string, string> = { Georgia: 'Georgia, "Times New Roman", serif', Geist: 'Geist, sans-serif', Bitter: '"Bitter Variable", serif', 'Times New Roman': '"Times New Roman", serif', Arial: 'Arial, sans-serif' }
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))
export const night: PrintInks = {
  brand: true, paper: [18, 25, 24], ink: [151, 215, 193],
  body: [42, 139, 126], edge: [12, 74, 68],
  peak: [228, 216, 122], haze: [150, 129, 58],
  white: [247, 242, 224], black: [7, 39, 28],
}

export type Layer = 'verse' | 'reference' | 'image'
export type Box = { x: number; y: number; width: number }
export type Caption = Box & {
  size: number; font: string; color: string; align: 'left' | 'center' | 'right'
  spacing: number; tracking: number; bold: boolean; italic: boolean; caps: boolean
}
export type Art = { kind: 'Paper' | 'Gradient' | 'Solid' | 'Photo'; from: string; to: string; angle: number
  photo: string; paper: 'Dark' | 'Light'; recipe: Recipe; dim: number }
export type Picture = Box & { src: string; opacity: number; ratio: number }
export type Theme = { verse: Caption; reference: Caption; image: Picture | null; art: Art; shadow: number; showRef: boolean }
export type Change = (value: Partial<Theme>, continuous?: boolean) => void
const defaults: Caption = { x: 50, y: 45, width: 74, font: 'Georgia', size: 79, color: '#fffbed', align: 'center', tracking: -2, spacing: 116, bold: false, italic: false, caps: false }
export const initial: Theme = {
  verse: defaults, reference: { ...defaults, font: 'Geist', size: 23, color: '#f9f7e5', width: 42, y: 68, tracking: 15, caps: true, bold: true },
  image: null, shadow: 44, showRef: true,
  art: { kind: 'Paper', paper: 'Dark', recipe: { ...Still.initial(), orientation: 'landscape', pitch: 5 }, from: '#354e53', to: '#101922', angle: 138, dim: 18, photo: hills },
}
export const shuffle = ShapePair.randomizer()
export function newPrint(art: Art): Art {
  return { ...art, kind: 'Paper', recipe: { ...shuffle(art.recipe, 'all'), pitch: 5, orientation: 'landscape' } }
}
export const gradients = [
  ['#225c4a','#0b2026'], ['#4a4372','#101c2f'], ['#b76f50','#311d32'],
  ['#48637a','#061523'], ['#918046','#27231b'], ['#403843','#121019']
]
export const placements = {
  'Above': [55, 32], 'Below': [45, 68], 'Upper third': [25, 47], 'Lower third': [68, 89],
} as const
export function locate(t:Theme, name:keyof typeof placements): Partial<Theme> {
  const [y,ref] = placements[name]
  return {verse:{...t.verse,x:50,y},reference:{...t.reference,x:50,y:ref},showRef:true}
}
export function paperColors(t:Theme, paper:Art['paper']):Partial<Theme> {
  const light = paper === 'Light'
  return {
    art: { ...t.art, paper, kind:'Paper', dim:light?0:initial.art.dim },
    verse: { ...t.verse, color:light?'#102a24':initial.verse.color },
    reference: { ...t.reference, color:light?'#142f29':initial.reference.color },
    shadow: light?0:initial.shadow,
  }
}
export function fitBox<T extends Box>(box:T,aspect=16/9):T {
  const value='ratio' in box?{...box,width:Math.min(box.width,92,92*Number(box.ratio)/aspect)}:box
  const halfHeight='ratio' in value ? value.width*aspect/(2*Number(value.ratio)) : 4
  return {...value, x: clamp(value.x,value.width/2,100-value.width/2), y:clamp(value.y,halfHeight,100-halfHeight)}
}
const storage = 'trilorah.study.default-v1'
export function savedTheme():Theme {
  try {
    const source = localStorage.getItem(storage)
    if(source) {
      const item = JSON.parse(source)
      if(item.verse && item.art?.recipe && item.reference) return item
    }
  } catch { /* The default paper is also available offline. */ }
  return initial
}
export function saveTheme(t:Theme) {
  localStorage.setItem(storage,JSON.stringify(t))
}
