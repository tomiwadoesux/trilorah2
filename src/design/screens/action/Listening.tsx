import { MaskedSpeech } from '../../../ui/MaskedSpeech'
import { maskSpeech } from '../../../lib/speechMask'
import { ActionMenu, ChevronDownIcon, MicIcon, MicOffIcon, MoreIcon, PauseIcon, PlayIcon, SearchIcon } from '../../../ui'
import { Panel } from '../parts'
import type { Library, Reading } from './readings'

export const examples = [
  { before: 'Turn with me to John, chapter ten. Listen to what Jesus says here. ', phrase: 'I am the good shepherd', after: '.', ref: [42, 10, 11], kind: 'Quote' },
  { before: 'Now compare that with ', phrase: 'Isaiah forty, verse eleven', after: '. Look at how he gathers the lambs.', ref: [22, 40, 11], kind: 'Reference' },
  { before: 'In the next verse David says, ', phrase: 'He restoreth my soul', after: '. I want to pause there.', ref: [18, 23, 3], kind: 'Quote' },
  { before: '', phrase: 'The Lord is my shepherd', after: '. Open with me to Psalm twenty-three.', ref: [18, 23, 1], kind: 'Quote' },
  { before: 'Look at ', phrase: 'John ten, fourteen', after: '. Do you see the relationship he describes?', ref: [42, 10, 14], kind: 'Reference' },
  { before: 'Paul asks, ', phrase: 'If God be for us, who can be against us', after: '?', ref: [44, 8, 31], kind: 'Quote' },
  { before: 'Let’s turn to ', phrase: 'First Kings eighteen, forty-one through forty-six', after: '. We’ll read the whole passage.', ref: [10, 18, 41, 46], kind: 'Reference' },
  { before: 'What does it mean to ', phrase: 'walk by faith, not by sight', after: '?', ref: [46, 5, 7], kind: 'Quote' },
  { before: 'I almost said ****. Then I remembered the words of ', phrase: 'James one, verse nineteen', after: '.', ref: [58, 1, 19], kind: 'Reference' },
]

export function matches(library: Library, version: string, latest: number) {
  return Array.from({ length: Math.min(4 + latest, examples.length) }, (_, i) => {
    const example = examples[i < latest ? (latest - i + 3) % examples.length : i - latest]
    const [book, chapter, first, last] = example.ref
    return { ...example, item: library.read({ book, chapter, version }, first, last)! }
  })
}

const bars = Array.from({ length: 62 }, (_, i) =>
  Math.round(2 + (2.7 + Math.sin(i * .65) + Math.sin(i * .33) * 1.67) * (2.5 + Math.sin(i * 11.9))))

interface Props {
  heard: ReturnType<typeof matches>
  listening: boolean
  pause: () => void
  simulate: () => void
  transcript: () => void
  find: () => void
  prepare: (item: Reading) => void
}

export function Listening({ heard, listening, pause, simulate, transcript, find, prepare }: Props) {
  const top = heard[0]
  return <Panel bare className="ad-card ad-listening" bodyClass="ad-speech">
    <div className="ad-speech-header">
      <ActionMenu guideId="speech" trigger={<button className={listening ? 'ad-mint' : 'ad-muted'} aria-label="Listening options">
        {listening ? <MicIcon size={18} /> : <MicOffIcon size={18} />}{listening ? 'Listening' : 'Paused'}<ChevronDownIcon size={12} />
      </button>} groups={[{ items: [
        { id: 'pause', label: listening ? 'Pause listening' : 'Resume listening', icon: listening ? <PauseIcon /> : <PlayIcon /> },
        ...(listening ? [{ id: 'simulate', label: 'Simulate next match' }] : []),
        { id: 'transcript', label: 'View transcript' },
      ] }]} onSelect={({ id }) => id === 'pause' ? pause() : id === 'simulate' ? simulate() : transcript()} />
      <div className="ad-wave" aria-hidden="true">
        {bars.map((h, i) => <i key={i} style={{ height: listening ? h : 2, animationDelay: -i * .153 + 's' }} />)}
      </div>
      <button className="ad-quiet ad-find" onClick={find}><SearchIcon size={15} />Find reference</button>
      <button className="ad-quiet" aria-label="View transcript" title="View transcript" onClick={transcript}><MoreIcon size={19} /></button>
    </div>
    <p className="ad-transcript">“<MaskedSpeech text={top.before} /><button onClick={() => prepare(top.item)} title={'Prepare ' + top.item.range}><MaskedSpeech text={top.phrase} /></button><MaskedSpeech text={top.after} />”</p>
    <div className="ad-catches">
      <span>Recent matches</span>
      {heard.slice(0, 3).map(({ item, kind, phrase }, index) =>
        <button key={item.range} title={'“' + maskSpeech(phrase) + '” • Prepare ' + item.range + ' · ' + item.version} onClick={() => prepare(item)}>
          {index === 0 && <small>{kind}</small>}{item.range}
        </button>)}
    </div>
  </Panel>
}

