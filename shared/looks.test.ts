import { describe, expect, it } from 'vitest'
import { lookOverrides, pickLook, sanitizeLooks } from './looks'

describe('looks', () => {
  it('picks only the wall’s appearance keys out of the settings', () => {
    expect(pickLook({ defaultTextColor: '#fff', textOutline: 30, deepgramApiKey: 'secret', displayVersion: 'KJV', backgroundBlur: Number.NaN }))
      .toEqual({ defaultTextColor: '#fff', textOutline: 30 })
    expect(pickLook(null)).toEqual({})
  })
  it('keeps well-formed looks and drops the rest', () => {
    const looks = sanitizeLooks([
      { id: 'a', name: '  Evening  ', settings: { defaultFontSize: 1.2, hfToken: 'x' } },
      { id: 'a', name: 'Duplicate id' },
      { id: '', name: 'No id' },
      { id: 'b', name: '   ' },
      'junk', null,
      { id: 'c', name: 'Plain' },
    ])
    expect(looks).toEqual([{ id: 'a', name: 'Evening', settings: { defaultFontSize: 1.2 } }, { id: 'c', name: 'Plain', settings: {} }])
    expect(sanitizeLooks('nope')).toEqual([])
  })
  it('lays a row’s background over the look, and says nothing when there is nothing', () => {
    expect(lookOverrides(undefined)).toBeUndefined()
    expect(lookOverrides(undefined, 'file:///a.jpg')).toEqual({ defaultBackgroundUrl: 'file:///a.jpg' })
    expect(lookOverrides({ id: 'a', name: 'A', settings: { textOutline: 10, defaultBackgroundUrl: 'file:///look.jpg' } }, 'file:///row.jpg'))
      .toEqual({ textOutline: 10, defaultBackgroundUrl: 'file:///row.jpg' })
  })
})
