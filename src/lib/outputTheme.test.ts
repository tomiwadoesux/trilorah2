import { describe, expect, it } from 'vitest'
import { PROJECTION_FACES } from '../../shared/displayFont'
import { lyricWeight } from '../../shared/textSpacing'
import { liveThemeFromSettings } from './backgroundDrop'
import { outputThemeSettings } from './outputTheme'

const theme = { backgroundId: 'selected-photo', dimness: 48, blur: 3, shadow: 65, font: 'default', size: 0, verseSize: 0, refGap: 0.45, layout: 'top', safeMargin: 7 }
describe('preview theme delivery', () => {
  it('keeps old video backgrounds muted at normal speed until adjusted', () => {
    expect(outputThemeSettings(theme, 'clip.webm')).toMatchObject({ backgroundVideoSpeed: 1, backgroundVideoBass: 0, backgroundVideoSound: false });
  })
  it('carries speed and real audio settings to the live output', () => {
    expect(outputThemeSettings({ ...theme, videoSpeed: .5, videoBass: 6, videoSound: true }, 'clip.webm')).toMatchObject({ backgroundVideoSpeed: .5, backgroundVideoBass: 6, backgroundVideoSound: true });
    expect(outputThemeSettings({ ...theme, videoSpeed: NaN, videoBass: 500 }, '')).toMatchObject({ backgroundVideoSpeed: 1, backgroundVideoBass: 12 });
  })
  it('sends both font choices to the projector instead of leaving its old preset active', () => {
    expect(outputThemeSettings({ ...theme, font: 'serif' }, '')).toMatchObject({
      scriptureFontPreset: 'display-serif', defaultFontFamily: 'Georgia, "Times New Roman", serif',
    })
    expect(outputThemeSettings(theme, '')).toMatchObject({
      scriptureFontPreset: 'modern-sans', defaultFontFamily: 'Roboto, Arial, sans-serif',
    })
  })
  it.each(PROJECTION_FACES)('delivers $family, even when Appearance had another face', (face) => {
    const font = face.kind === 'serif' ? 'serif' : 'default'
    const preview = { ...theme, font, facePreset: face.id, weight: face.projectionWeight }
    const output = outputThemeSettings(preview, '', 'inter')
    expect(output).toMatchObject({
      scriptureFontPreset: face.id, defaultFontFamily: face.stack, defaultFontWeight: face.projectionWeight,
    })
    // An external change within the same font kind still has to reach Live.
    const live = liveThemeFromSettings(output, { ...theme, font, facePreset: font === 'serif' ? 'playfair' : 'inter' }, theme.backgroundId)
    expect(live).toMatchObject({ font, facePreset: face.id, weight: face.projectionWeight })
    expect(outputThemeSettings({ ...preview, weight: 700 }, '').defaultFontWeight).toBe(700)
  })

  it('keeps the Appearance fallback on older themes and the 700 minimum for lyrics', () => {
    expect(outputThemeSettings(theme, '', 'inter').scriptureFontPreset).toBe('inter')
    expect([undefined, 400, 600, 700, 800, 900].map(lyricWeight)).toEqual([700, 700, 700, 700, 800, 900])
  })

  it('transfers the actual selected picture, dimness and blur to the output', () => {
    expect(outputThemeSettings(theme, 'local-media://file/photos/sanctuary.jpg')).toMatchObject({
      defaultBackgroundUrl: 'local-media://file/photos/sanctuary.jpg', overlayOpacity: 0.48, backgroundBlur: 3,
      verseLayout: 'top', safeMargin: 7,
    })
  })
  it('leaves the fit and position Settings chose alone', () => {
    const settings = outputThemeSettings(theme, '')
    expect(settings).not.toHaveProperty('backgroundFit')
    expect(settings).not.toHaveProperty('backgroundPosition')
  })
  it('preserves centered layout and reference spacing on the projector', () => {
    expect(outputThemeSettings({ ...theme, layout: 'center', safeMargin: 10, refGap: 0.9 }, '')).toMatchObject({
      verseLayout: 'center', safeMargin: 10, refGap: 0.9,
    })
  })
  it('keeps a procedural background when the selected card has no file', () => {
    const data = 'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'
    expect(outputThemeSettings(theme, data).defaultBackgroundUrl).toBe(data)
  })
  it('delivers text width independently of safe margin and font sizing', () => {
    expect(outputThemeSettings({ ...theme, textWidth: 65 }, '')).toMatchObject({ textWidth: 65, safeMargin: 7, refScale: 1 })
    expect(outputThemeSettings(theme, '').textWidth).toBe(86)
  })
  it('delivers case independently of the selected font and supports older uppercase themes', () => {
    expect(outputThemeSettings({ ...theme, font: 'serif', textCase: 'lowercase' }, '').textCase).toBe('lowercase')
    expect(outputThemeSettings({ ...theme, font: 'uppercase' }, '').textCase).toBe('uppercase')
    expect(outputThemeSettings(theme, '').textCase).toBe('none')
  })
  it.each(['normal', 'tight', 'airy'] as const)('delivers %s spacing without changing font size or reference spacing', (textSpacing) => {
    expect(outputThemeSettings({ ...theme, textSpacing }, '')).toMatchObject({ textSpacing, refScale: 1, refGap: 0.45 })
    expect(outputThemeSettings(theme, '').textSpacing).toBe('normal')
  })
  it.each(['top-left', 'top-right', 'middle-left', 'middle-right'])('delivers the %s preview position to the projector', (layout) => {
    expect(outputThemeSettings({ ...theme, layout }, '').verseLayout).toBe(layout)
  })
})
