import { describe, expect, it } from 'vitest'
import { resolveLook, songIdOf } from './songLook'
import type { LiveContent } from '../../shared/liveContent'

const looks = [
  { id: 'look-evening', name: 'Evening', settings: { defaultTextColor: '#ffe9b0', textOutline: 40, defaultBackgroundUrl: 'file:///looks/evening.jpg' } },
  { id: 'bad', name: '' },
]
const song: LiveContent = { kind: 'song', id: 'song-7/song-7:1/page-0', title: 'Abide', label: 'Chorus', lines: ['Abide with me'] }

describe('resolveLook', () => {
  it('finds the song by its card id prefix or its own songId', () => {
    expect(songIdOf(song)).toBe('song-7')
    expect(songIdOf({ ...song, id: 'Abide — Chorus', songId: 'song-9' })).toBe('song-9')
    expect(songIdOf({ kind: 'slide', title: 'Welcome' })).toBeUndefined()
  })
  it('spreads the song’s look over the content, with a row background on top', () => {
    const lookIdFor = (id: string) => (id === 'song-7' ? 'look-evening' : null)
    expect(resolveLook(song, { lookIdFor, looks }).look).toEqual({ defaultTextColor: '#ffe9b0', textOutline: 40, defaultBackgroundUrl: 'file:///looks/evening.jpg' })
    expect(resolveLook({ ...song, background: 'file:///rows/sea.mp4' }, { lookIdFor, looks }).look).toMatchObject({ defaultTextColor: '#ffe9b0', defaultBackgroundUrl: 'file:///rows/sea.mp4' })
    // A row background alone, with no look on the song.
    expect(resolveLook({ ...song, background: 'file:///rows/sea.mp4' }, { lookIdFor: () => null, looks }).look).toEqual({ defaultBackgroundUrl: 'file:///rows/sea.mp4' })
  })
  it('removes a stale look and copes with junk in the looks setting', () => {
    const resolved = resolveLook({ ...song, look: { defaultTextColor: '#000' } }, { lookIdFor: () => 'missing', looks: 'nonsense' })
    expect(resolved).not.toHaveProperty('look')
    expect(resolveLook(song, { lookIdFor: () => 'bad', looks })).not.toHaveProperty('look')
  })
})
