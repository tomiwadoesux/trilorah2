import { scopeLabel, type ScriptureScope } from '../../../shared/scriptureScope';
import { BOOKS, CHAPTER_COUNTS } from '../../lib/books';
import { maskSpeech } from '../../lib/speechMask';
import { useScriptureFindStore } from '../../stores/scriptureFindStore';
import { CloseIcon } from '../../ui/icons';

/** A broad lead never becomes a proposal. Its only action is browsing. */
export function ScriptureHint() {
  const hint = useScriptureFindStore(s => s.hint);
  const { open, browse, setHint } = useScriptureFindStore.getState();
  if (!hint) return null;
  const label = scopeLabel(hint);
  return <div className="scripture-hint" aria-live="polite">
    <button type="button" className="scripture-hint__browse" title={maskSpeech(hint.title)}
      onClick={() => hint.scope === 'chapter' ? browse(hint.book, hint.chapter) : open('', [], 'hint', undefined, hint)}>
      <span>possible {hint.scope}</span>
      <strong>{label}</strong>
      <span>{hint.scope === 'book' ? 'choose a chapter' : 'browse verses'}</span>
    </button>
    <button type="button" className="scripture-hint__dismiss" aria-label={`Dismiss ${label}`} onClick={() => setHint(null)}>
      <CloseIcon size={14} />
    </button>
  </div>;
}

/** This surface has no access to the projector or verse queue. */
export function BrowseScripture({ scope }: { scope: ScriptureScope }) {
  const browse = useScriptureFindStore(s => s.browse);
  const chapters = CHAPTER_COUNTS[BOOKS.indexOf(scope.book)] ?? 0;
  return <section className="find-scope">
    <h3 className="find-ref">{scopeLabel(scope)}</h3>
    {scope.title && scope.title !== scopeLabel(scope) && <p>{maskSpeech(scope.title)}</p>}
    {scope.scope === 'chapter'
      ? <button type="button" onClick={() => browse(scope.book, scope.chapter)}>browse verses</button>
      : <>
        <p>Choose a chapter to browse.</p>
        <div className="find-chapters">{Array.from({ length: chapters }, (_, i) =>
          <button type="button" key={i} aria-label={`Browse ${scope.book} ${i + 1}`} onClick={() => browse(scope.book, i + 1)}>{i + 1}</button>)}</div>
      </>}
  </section>;
}
