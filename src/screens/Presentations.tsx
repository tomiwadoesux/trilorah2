import { useEffect, useState } from 'react';
import { importAndSavePresentation, type ImportedPresentation } from '../lib/presentationImport';
import {
  Button,
  EmptyState,
  EngineNote,
  Panel,
  Pill,
  SectionLabel,
  TextButton,
  hasEngine,
} from '../components/ui';

/**
 * Presentations: import a presentation (converted to slide images by the engine,
 * OCR'd for media matching), browse slides, and push any slide to the
 * output windows. Slides land full-bleed on the output; CLEAR restores
 * the clean background.
 */

type Presentation = ImportedPresentation;

export function Presentations() {
  const [items, setItems] = useState<Presentation[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [note, setNote] = useState<string | null>(null);
  const [showing, setShowing] = useState<string | null>(null);

  useEffect(() => {
    void window.api?.loadPresentations()
      .then((loaded) => {
        if (Array.isArray(loaded)) setItems(loaded as Presentation[]);
      })
      .catch(() => undefined);
  }, []);

  const remove = async (deck: Presentation) => {
    try {
      const next = items.filter(item => item.id !== deck.id);
      const saved = await window.api?.savePresentations(next);
      if (!saved?.success) throw new Error(saved?.error || 'Could not save the slide library.');
      setItems(next);
      if (openId === deck.id) setOpenId(null);
      window.dispatchEvent(new Event('presentations-updated'));
      await window.api?.deletePresentation({ id: deck.id, slides: deck.slides });
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Could not remove this deck.');
    }
  };

  const importSlides = async () => {
    setNote('Preparing slides…');
    try {
      const deck = await importAndSavePresentation(window.api, setNote);
      if (!deck) return setNote(null);
      setItems(items => [...items, deck]);
      openPresentation(deck);
      setNote(`Imported ${deck.slides.length} slides`);
    } catch (error) {
      setNote(error instanceof Error ? error.message : 'Slide import failed.');
    }
  };

  const openPresentation = (p: Presentation) => {
    const next = openId === p.id ? null : p.id;
    setOpenId(next);
    if (next) {
      // Load thumbnails lazily, once per slide.
      for (const [i, slide] of p.slides.entries()) {
        if (!thumbs[slide]) {
          void window.api?.readImageDataUrl(p.thumbnailPaths?.[i] || slide).then((dataUrl) => {
            if (dataUrl) setThumbs((t) => ({ ...t, [slide]: dataUrl }));
          }).catch(() => undefined);
        }
      }
    }
  };

  const showSlide = (slide: string) => {
    void window.api?.showMedia?.(slide).then(() => setShowing(slide)).catch(() => undefined);
  };

  const clear = () => {
    void window.api?.clearMedia?.().then(() => setShowing(null)).catch(() => undefined);
  };

  if (!hasEngine()) {
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h2 className="text-xl font-semibold tracking-tight">Presentations</h2>
          <p className="text-sm text-neutral-500">
            Import a PowerPoint, OpenDocument presentation or PDF and preview its slides before going live.
          </p>
        </div>
        <EngineNote what="engine not connected — presentation import runs in the Electron main process" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">Presentations</h2>
        <p className="text-sm text-neutral-500">
          Import a PowerPoint, OpenDocument presentation or PDF and preview its slides before going live.
        </p>
      </div>

      <Panel>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button label="Import slides" variant="solid" onClick={() => void importSlides()} />
          {showing && <TextButton label="CLEAR OUTPUT" onClick={clear} />}
          {note && <span className="text-sm text-neutral-500">{note}</span>}
        </div>
        <p className="mt-3 text-xs text-neutral-400">
          Slides are saved as images on this computer. Animations and embedded videos won’t play.
        </p>
      </Panel>

      <Panel pad={false}>
        <div className="border-b border-hairline px-4 py-3">
          <SectionLabel>library</SectionLabel>
        </div>
        {items.length === 0 && (
          <div className="px-4 py-4">
            <EmptyState>nothing imported yet</EmptyState>
          </div>
        )}
        {items.map((p) => (
          <div key={p.id} className="border-b border-hairline last:border-b-0">
            <div className="flex flex-wrap items-baseline gap-x-4 px-4 py-3">
              <button
                type="button"
                onClick={() => openPresentation(p)}
                className={`text-sm underline-offset-4 hover:underline ${openId === p.id ? 'font-semibold' : ''}`}
              >
                {p.title}
              </button>
              <Pill>{p.slides.length} slides</Pill>
              <span className="ml-auto">
                <TextButton
                  label="REMOVE"
                  onClick={() => void remove(p)}
                />
              </span>
            </div>
            {openId === p.id && (
              <div className="grid grid-cols-3 gap-4 border-t border-hairline bg-paper px-4 py-4 sm:grid-cols-4 md:grid-cols-5">
                {p.slides.map((slide, i) => (
                  <button
                    key={slide}
                    type="button"
                    onClick={() => showSlide(slide)}
                    className={`group space-y-1 text-left ${showing === slide ? 'opacity-100' : ''}`}
                    title="show on output"
                  >
                    {thumbs[slide] ? (
                      <img
                        src={thumbs[slide]}
                        alt={`slide ${i + 1}`}
                        className={`w-full rounded-sm border ${showing === slide ? 'border-ink' : 'border-hairline'} group-hover:border-neutral-400`}
                      />
                    ) : (
                      <div className="flex aspect-video w-full items-center justify-center rounded-sm border border-hairline bg-surface text-xs text-neutral-400">
                        {i + 1}
                      </div>
                    )}
                    <span
                      className={`block text-[10px] uppercase tracking-widest ${
                        showing === slide ? 'font-bold text-accent' : 'text-neutral-400'
                      }`}
                    >
                      {showing === slide ? '● live' : `slide ${i + 1}`}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </Panel>
    </div>
  );
}
