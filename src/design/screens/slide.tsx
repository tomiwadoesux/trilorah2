import { BackgroundVideo } from '../../components/BackgroundVideo';
import { Fragment, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { splitVerseNumbers, type VerseSlide } from '../../../shared/verseDisplay';
import type { TextTransition } from '../../../shared/textTransitions';
import { resolveTextPosition, type TextAlignOption } from '../../../shared/textPosition';
import { textWidthFrame } from '../../../shared/textWidth';
import { formatDisplayText, resolveTextCase, type TextCase } from '../../../shared/textCase';
import { LYRIC_TYPE, lyricLetterSpacing, lyricWeight, resolveTextSpacing, TEXT_SPACING, type TextSpacing } from '../../../shared/textSpacing';
import { useMediaLibrary, mediaSrc } from './mediaLibrary';
import { displayFontFamily, scriptureFaceForKind, verseTextShadow } from '../../../shared/displayFont';
import { useFitText } from '../../lib/useFitText';
import { backgroundFor, backgroundSrc } from '../../lib/backgroundDrop';

/*
 * D-23 — the one renderer.
 *
 * The O-01 sheet has been saying this is the target for a while: "one
 * renderer shared by this sheet, the Preview monitor, the Program monitor,
 * and the actual projector window — so preview can never disagree with
 * live." This is that component, and the reason it matters is not tidiness.
 *
 * The shipping app's operator preview is a `line-clamp-5` blob while the
 * projector slices the reading into slides with buildVerseSlides. Those two
 * cannot agree by construction: the operator is looking at a paragraph and
 * the congregation is reading slide 2 of 3. Here the preview box and the
 * live box are the SAME component fed different content, so agreeing is not
 * something anyone has to remember to do.
 *
 * Everything below the content is lifted verbatim out of ThemePreview,
 * comments included — the concentric-corner arithmetic, the frame sized by
 * its own contents, the blur's scale(1.04) edge fix. Those notes explain
 * decisions that were expensive to reach and would be re-litigated if they
 * arrived at their new home stripped.
 *
 * Two things are NOT lifted verbatim:
 *   - The hardcoded John 3:16 is a prop now. That is the whole extraction.
 *   - The dashed safe-area rectangle is behind `guide`, off by default. It
 *     was marked editor-only where it stood, and a renderer that draws it
 *     unasked puts a dashed box in front of a congregation.
 */

/** What a screen is showing, borrowed from the app's own ScreenState. */
export type StageScreen = 'live' | 'clear' | 'black' | 'logo';

/**
 * A part of the slide the editor can be pointed at.
 *
 * 'background' is the picture behind everything, and is what a press on
 * empty canvas selects — there is always something selected, so the control
 * panel never has to render an "in between" state.
 */
export type SlidePart = 'verse' | 'reference' | 'margin' | 'background';

export interface SlideCanvasProps {
  theme: SlideTheme;
  /** The slide to draw. Null draws the background and whatever `empty` says. */
  slide?: VerseSlide | null;
  /** Shown centred when there is no slide — "nothing staged", and so on. */
  empty?: ReactNode;
  /** The dashed safe-area rectangle. Editor only; never on a stage box. */
  guide?: boolean;
  /**
   * Blacked, cleared or showing the logo. `clear` keeps the background and
   * drops the words, which is what the app's own 'clear' means; `black` and
   * `logo` cover everything, because that is what they are for.
   */
  screen?: StageScreen;
  /** Sits over the picture, bottom-left — the "2 / 3" pager and the like. */
  chrome?: ReactNode;
  /**
   * Draw the screen alone, filling whatever box the caller gives it.
   *
   * The framed form sizes itself — a 16/9 screen plus --tri-card-gap of card
   * all round — which is right for the themes editor, where the canvas is an
   * object sitting in a column. On the stage the PANEL is the frame: a card
   * inside it put two outlines and two insets between the panel's edge and
   * the picture, and the picture paid for both. Seated, the caller owns the
   * size and the inset (--tri-gap, the same gutter the bento uses), and the
   * corner is drawn concentric to the panel's at that inset.
   */
  seated?: boolean;
  /**
   * Makes the guide's corners draggable. Called with the new margin, already
   * snapped and clamped to `safeRange`. Only meaningful with `guide`.
   */
  onSafeMargin?: (next: number) => void;
  /** Reports a corner being held, so the slider beside the picture can stop
   *  easing toward each value and simply be where the hand is. */
  onSafeDrag?: (dragging: boolean) => void;
  /** The same bounds the slider has, so neither control can reach a value
   *  the other cannot show. */
  safeRange?: { min: number; max: number; step: number };
  /**
   * Makes the reference line itself draggable, away from or toward the verse.
   * Called with the new gap, snapped and clamped to `refGapRange`. Like the
   * corners, this is the canvas's way of setting a value the themes bar also
   * has a slider for — drag here and that slider follows.
   */
  onRefGap?: (next: number) => void;
  /** Reports the reference being held, for the same reason onSafeDrag does. */
  onRefGapDrag?: (dragging: boolean) => void;
  /** The gap's bounds, shared with its slider. */
  refGapRange?: { min: number; max: number; step: number };
  /**
   * Which part of the slide the editor is working on, and how it is picked.
   *
   * The canvas is the thing being edited, so it is also the thing you point
   * at: press the verse to work on the verse, the reference to work on the
   * reference, the dashed guide's edge to work on the margin. The editor
   * then shows that part's controls instead of all of them at once. Without
   * a `selected` prop the canvas is inert and draws no outlines, which is
   * what every caller but the editor wants.
   */
  selected?: SlidePart | null;
  onSelect?: (part: SlidePart | null) => void;
  /**
   * How the words arrive, played HERE. `play` is a counter: bump it and the
   * text block re-mounts and runs the entrance once — which is how the
   * editor shows a transition the moment it is picked. Absent, words simply
   * appear, as they always have on the stage boxes.
   */
  transition?: { id: TextTransition; ms: number; play: number };
}

/*
 * The projector's entrances (src/output.css, `.tx-*`), at this canvas's size.
 *
 * Same keyframes, same easing, same "opacity plus one thing" — but the wall's
 * numbers are in ITS units and have to be restated in ours, or a preview a
 * quarter the size would rise four times as far and blur four times as hard
 * as the thing it is previewing. The picture is a size container, so:
 *   rise  1.6vh on the wall is 1.6% of the screen's height → 1.6cqh
 *   blur  14px on a 1080-line wall is 14/1080 of its height → 1.3cqh
 *   zoom  a ratio, so it is the same number
 * Keep these three in step with output.css; nothing else can.
 */
const TX_CSS = `
  .tri-words-visibility { width: 100%; opacity: 0; transform: scale(.98); transition: opacity var(--tri-tx-ms, 250ms) cubic-bezier(.23,1,.32,1), transform var(--tri-tx-ms, 250ms) cubic-bezier(.23,1,.32,1); pointer-events: none; }
  .tri-words-visibility.is-visible { opacity: 1; transform: none; pointer-events: auto; }
  @media (prefers-reduced-motion: reduce) { .tri-words-visibility { transform: none; transition-duration: 150ms; } }
  .tri-slide-words :where(*) { font-family: inherit; }
  .tri-tx { animation-duration: var(--tri-tx-ms, 450ms); animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1); animation-fill-mode: both; }
  .tri-tx-fade { animation-name: tri-tx-fade; }
  .tri-tx-rise { animation-name: tri-tx-rise; }
  .tri-tx-blur { animation-name: tri-tx-blur; }
  .tri-tx-zoom { animation-name: tri-tx-zoom; }
  .tri-tx-cut { animation: none; }
  @keyframes tri-tx-fade { from { opacity: 0; } }
  @keyframes tri-tx-rise { from { opacity: 0; transform: translateY(.22em); } }
  @keyframes tri-tx-blur { from { opacity: 0; filter: blur(.2em); } }
  @keyframes tri-tx-zoom { from { opacity: 0; transform: scale(.92); } }
  @media (prefers-reduced-motion: reduce) { .tri-tx { animation-name: tri-tx-fade !important; } }
`;

/*
 * The four corners of the guide, as things to grab.
 *
 * sx / sy say which way is INWARD for that corner: from the top-left, right
 * and down close the rectangle; from the bottom-right, left and up do.
 * The cursor is the diagonal the corner actually travels along.
 */
const CORNERS = [
  { id: 'tl', sx: 1, sy: 1, at: 'top-0 left-0', tick: 'border-t-2 border-l-2', cursor: 'nwse-resize' },
  { id: 'tr', sx: -1, sy: 1, at: 'top-0 right-0', tick: 'border-t-2 border-r-2', cursor: 'nesw-resize' },
  { id: 'bl', sx: 1, sy: -1, at: 'bottom-0 left-0', tick: 'border-b-2 border-l-2', cursor: 'nesw-resize' },
  { id: 'br', sx: -1, sy: -1, at: 'bottom-0 right-0', tick: 'border-b-2 border-r-2', cursor: 'nwse-resize' },
] as const;

/* Big enough to hit without aiming. The tick it sits over is 8px; this is the
   target, centred on the corner, and it draws nothing. */
const CORNER_HIT = 28;

/** 7, 7.5 — never 7.0. */
const pctLabel = (v: number) => String(Math.round(v * 10) / 10);

/*
 * The nine fields the themes editor writes. Declared here rather than
 * imported from the screen, because the renderer is the thing that decides
 * what it can be told — the editor is one caller of it, not its owner.
 */
export interface SlideTheme {
  videoSpeed?: number;
  videoBass?: number;
  videoSound?: boolean;
  backgroundId: string;
  dimness: number;
  blur: number;
  shadow: number;
  font: string;
  textCase?: TextCase;
  textSpacing?: TextSpacing;
  /** The scripture body. */
  size: number;
  /** The body's CSS weight, 100–900. Absent in older saved themes (then 600). */
  weight?: number;
  /** The specific typeface selected in Themes or Appearance. */
  facePreset?: string;
  /** The reference line (John 3:16) — its own size, not a scale of the body. */
  verseSize: number;
  /** Space between the body and the reference, in ems of the body. */
  refGap: number;
  layout: string;
  safeMargin: number;
  /** Percentage of the screen width; absent in older saved themes. */
  textWidth?: number;
  /** The lines within the block — 'auto' (and absent) follows the position. */
  textAlign?: TextAlignOption;
}

/* The wall's .output-verse-num, for the stage boxes and editor. */
const VERSE_NUM_STYLE: React.CSSProperties = {
  verticalAlign: 'baseline',
  position: 'relative',
  top: '-0.7em',
  fontSize: '0.5em',
  lineHeight: 0,
  marginRight: '0.14em',
  fontVariantNumeric: 'lining-nums',
  opacity: 0.85,
};

export function SlideCanvas({
  theme,
  slide = null,
  empty,
  guide = false,
  screen = 'live',
  chrome,
  seated = false,
  onSafeMargin,
  onSafeDrag,
  onRefGap,
  onRefGapDrag,
  refGapRange = { min: 0, max: 3, step: 0.05 },
  safeRange = { min: 3, max: 20, step: 0.5 },
  transition,
  selected = null,
  onSelect,
}: SlideCanvasProps) {
  /* Pointing is the editor's alone: a stage box or the wall must not put a
     ring round the verse because a pointer crossed it. */
  const pickable = !!onSelect;
  /* A press on a part selects it; a press on anything else falls through to
     the picture, which is the background. Stated once here so every part
     selects the same way. */
  const pick = (part: SlidePart) => (e: ReactPointerEvent<HTMLElement>) => {
    if (!pickable || e.button !== 0) return;
    e.stopPropagation();
    onSelect?.(part);
  };
  /*
   * The ring round the selected part. Drawn OUTSIDE the text with an
   * outline and an offset rather than a border, so selecting something
   * never moves it — a box that shifts when you point at it is a box you
   * cannot aim at twice.
   */
  const ringFor = (part: SlidePart): React.CSSProperties =>
    pickable && selected === part
      ? { outline: '1.5px solid var(--tri-accent-yellow)', outlineOffset: 3, borderRadius: 3 }
      : {};
  const library = useMediaLibrary();
  /* No picture for NO_BACKGROUND, and a themes still — not the newest thing
     on the shelf — for a background that has gone (lib/backgroundDrop). */
  const media = backgroundFor(theme.backgroundId, library);
  const { justifyContent, alignItems, textAlign, horizontal, referenceAbove } = resolveTextPosition(theme.layout, theme.textAlign);
  const atBottom = !referenceAbove;
  /* The frame anchors on the position; the alignment only moves the lines. */
  const textFrame = textWidthFrame(theme.safeMargin, theme.textWidth, horizontal);
  /* The exact stack the wall will use: the theme's serif/sans choice lands
     on Settings' chosen face when one is carried, Georgia/Roboto when not. */
  const fontFamily = theme.facePreset
    ? scriptureFaceForKind(theme.facePreset, theme.font === 'serif' ? 'serif' : 'sans').stack
    : displayFontFamily(theme.font);
  const textTransform = resolveTextCase(theme.textCase, theme.font);
  const textSpacing = TEXT_SPACING[resolveTextSpacing(theme.textSpacing)];

  /* 'clear' is the app's word for background-only — the words go, the
     picture stays. Black and logo are covers and handled further down. */
  const retained = useRef(slide);
  if (slide) retained.current = slide;
  const showingWords = screen === 'live' && !!slide;
  const words = retained.current;
  slide = retained.current;

  /* The same shrink-to-fit the wall does (lib/useFitText), so a reading
     too tall for the box is seen here the way the room will see it: smaller,
     without cutting off any scripture words. */
  const textBoxRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  useFitText(textBoxRef, wordsRef, JSON.stringify([
    words?.lines ?? null, words?.reference ?? null, words?.lyric ?? null, transition?.play ?? null,
    theme.font, theme.facePreset, theme.size, theme.weight, theme.verseSize, theme.refGap, theme.layout, theme.safeMargin, theme.textWidth,
    theme.textCase, theme.textSpacing, screen,
  ]), words?.lyric ? LYRIC_TYPE.floor : undefined, true);

  /*
   * Dragging a corner.
   *
   * The margin is ONE number — the wall insets all four sides by it — so
   * there is nothing to drag but that, and whichever corner is held the other
   * three move with it. The pointer's travel is read against the canvas, not
   * the screen: the inset is a percentage of the picture's width across and
   * of its height down, so a drag is turned into "percent of width inward"
   * and "percent of height inward" and the two are averaged. That average is
   * the pointer's travel projected onto the corner's own diagonal — movement
   * along it counts in full, movement square to it counts for nothing, which
   * is what a corner that can only slide along one line should do.
   *
   * Measured from where the press began (not from the pointer's absolute
   * position) so the corner does not jump to the cursor on grab, and the
   * pointer is captured so the drag survives leaving the 28px target, which
   * it does immediately.
   */
  const pictureRef = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; margin: number; sx: number; sy: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const draggable = guide && !!onSafeMargin;

  const onCornerDown = (e: ReactPointerEvent<HTMLSpanElement>, sx: number, sy: number) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX, y: e.clientY, margin: theme.safeMargin, sx, sy };
    setDragging(true);
    onSafeDrag?.(true);
  };
  const onCornerMove = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const g = grab.current;
    const rect = pictureRef.current?.getBoundingClientRect();
    if (!g || !rect || rect.width === 0 || rect.height === 0) return;
    const across = (((e.clientX - g.x) * g.sx) / rect.width) * 100;
    const down = (((e.clientY - g.y) * g.sy) / rect.height) * 100;
    const raw = g.margin + (across + down) / 2;
    const snapped = Math.round(raw / safeRange.step) * safeRange.step;
    const next = Math.min(safeRange.max, Math.max(safeRange.min, snapped));
    if (next !== theme.safeMargin) onSafeMargin?.(next);
  };
  const onCornerUp = (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (!grab.current) return;
    grab.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
    onSafeDrag?.(false);
  };

  /*
   * Dragging the reference.
   *
   * Same bargain as the corners: the thing you move on the picture is the
   * thing the slider sets, so either one can drive it and the other follows.
   * Travel is read DOWN the picture and converted to ems of the body text,
   * because that is the unit the gap is stored in — a gap in pixels would
   * mean something different on the preview than on a 1080-line wall.
   *
   * Sign: with the verse above the reference (the bottom layouts) dragging
   * DOWN opens the gap; with the reference above (the top layout) dragging
   * down closes it. refSign is that, so the reference always follows the
   * pointer rather than running away from it.
   */
  const refGrab = useRef<{ y: number; gap: number } | null>(null);
  const [refDragging, setRefDragging] = useState(false);
  const refDraggable = guide && !!onRefGap;
  const refSign = atBottom ? 1 : -1;

  const onRefDown = (e: ReactPointerEvent<HTMLParagraphElement>) => {
    if (e.button !== 0 || !refDraggable) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    refGrab.current = { y: e.clientY, gap: theme.refGap };
    setRefDragging(true);
    onRefGapDrag?.(true);
  };
  const onRefMove = (e: ReactPointerEvent<HTMLParagraphElement>) => {
    const g = refGrab.current;
    if (!g) return;
    /* The body's computed px size is the em the gap is measured in. */
    const em = parseFloat(getComputedStyle(e.currentTarget.parentElement!).fontSize) || 27;
    const moved = ((e.clientY - g.y) * refSign) / em;
    const snapped = Math.round((g.gap + moved) / refGapRange.step) * refGapRange.step;
    const next = Math.min(refGapRange.max, Math.max(refGapRange.min, snapped));
    if (next !== theme.refGap) onRefGap?.(next);
  };
  const onRefUp = (e: ReactPointerEvent<HTMLParagraphElement>) => {
    if (!refGrab.current) return;
    refGrab.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setRefDragging(false);
    onRefGapDrag?.(false);
  };

  const picture = (
    <div
      ref={pictureRef}
      /* The fallback target: a press that no part claimed lands here, and
         the background is what the editor then shows. */
      onPointerDown={pick('background')}
      className="group/canvas relative h-full w-full overflow-hidden [corner-shape:var(--tri-corner)]"
      style={{
        /* A size container so the entrance keyframes can be stated as a
           fraction of THIS screen, the way the wall states them as a
           fraction of itself. Safe: the caller always gives the picture
           both dimensions. */
        containerType: 'size',
        /* Concentric either way — the outer radius less whatever stands
           between this corner and that one: the card's inset when framed,
           the panel's gutter when seated. */
        borderRadius: `calc(var(--tri-radius-surface) - var(${seated ? '--tri-gap' : '--tri-card-gap'}))`,
      }}
    >
      {media && (media.kind === 'video' ? <BackgroundVideo
        key={media.url}
        src={backgroundSrc(media, mediaSrc)}
        speed={theme.videoSpeed} bass={theme.videoBass}
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: `blur(${theme.blur}px)`, transform: theme.blur > 0 ? 'scale(1.04)' : undefined }}
      /> : <img
        src={mediaSrc(media)}
        alt=""
        className="absolute inset-0 h-full w-full object-cover"
        style={{ filter: `blur(${theme.blur}px)`, transform: theme.blur > 0 ? 'scale(1.04)' : undefined }}
      />)}
      <span aria-hidden className="absolute inset-0 bg-black" style={{ opacity: theme.dimness / 100 }} />
      {/* Editor-only guide: the projector never draws this line. It makes
          the exact area the safe-margin slider reserves visible here. */}
      {guide && (
        <span
          aria-hidden
          /* Always pointer-transparent: the verse sits inside this rectangle
             and must stay reachable through it. The margin is selected by
             its corners and its label, which are real targets; the dashed
             edge is what the selection is SHOWN on. */
          className={`pointer-events-none absolute z-10 opacity-35 group-hover/canvas:opacity-100 group-focus-within/canvas:opacity-100 transition-opacity border border-dashed ${
            pickable && selected === 'margin' ? 'border-[var(--tri-accent-yellow)]' : 'border-white/40'
          }`}
          /* The safe guide stays fixed while the independent width control
             can extend the text horizontally past it, up to the screen edges. */
          style={{ inset: `${theme.safeMargin}%` }}
        >
          {CORNERS.map((c) => (
            <span
              key={c.id}
              className={`absolute ${c.at} h-2 w-2 ${c.tick}`}
              style={{
                /* Centred on the guide's own corner, the way the hit target
                   is, so the tick and the thing you grab are one place. */
                transform: `translate(${c.sx > 0 ? '-50%' : '50%'}, ${c.sy > 0 ? '-50%' : '50%'})`,
                borderColor: 'var(--tri-accent-yellow)',
              }}
            />
          ))}
          {/* Inside the rectangle once the margin is too thin to hold it
              above: at 3% there is no room over the line, and the picture
              clips whatever is put there. */}
          <span
            className={`absolute left-0 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[9px] lowercase tracking-wide shadow-sm ${
              theme.safeMargin < 6 ? 'top-1 ml-1' : '-top-4'
            }`}
            style={{ color: dragging ? 'var(--tri-accent-yellow)' : 'rgb(255 255 255 / 0.8)' }}
          >
            safe area · {pctLabel(theme.safeMargin)}%
          </span>
        </span>
      )}

      <div
        ref={textBoxRef}
        className="absolute flex flex-col"
        style={{
          top: `${theme.safeMargin}%`,
          bottom: `${theme.safeMargin}%`,
          left: `${textFrame.left}%`,
          width: `${textFrame.width}%`,
          justifyContent,
          alignItems,
          textAlign,
        }}
      >
        {guide && textFrame.width !== 100 - theme.safeMargin * 2 && (
          <span
            aria-hidden
            data-text-width-guide
            className="pointer-events-none absolute inset-0 border-x border-dashed border-white/25"
          />
        )}
        {words && slide ? (
          <div className={`tri-words-visibility ${showingWords ? 'is-visible' : ''} tx-${transition?.id ?? 'blur'}`} aria-hidden={!showingWords} style={{ '--tri-tx-ms': `${transition?.ms ?? 250}ms` } as React.CSSProperties}>
          <div
            /* Re-mounted when `play` changes, which is what replays the
               entrance — the same trick the wall uses on .output-enter.
               Width is independent of the safe guide, just as on the
               projector; it stays anchored to the chosen text position. */
            key={transition ? `tx-${transition.play}` : undefined}
            ref={wordsRef}
            className={`tri-slide-words flex max-w-full flex-col text-white ${transition ? `tri-tx tri-tx-${transition.id}` : ''}`}
            style={{
              ...(transition ? ({ '--tri-tx-ms': `${transition.ms}ms` } as React.CSSProperties) : null),
              fontFamily,
              width: '100%',
              fontSize: `${Math.max(17, 27 + theme.size * 2) / 6}cqw`,
              fontWeight: theme.weight ?? 600,
              lineHeight: 1.35,
              textWrap: 'balance',
              textTransform: 'none',
              textShadow: verseTextShadow(theme.shadow),
              alignItems: alignItems === 'flex-start' ? 'flex-start' : alignItems === 'flex-end' ? 'flex-end' : 'center',
            }}
          >
            {!atBottom && slide.reference && (
              <p
                className="m-0 font-semibold tracking-[0.08em] opacity-75"
                onPointerDown={(e) => {
                  pick('reference')(e);
                  onRefDown(e);
                }}
                onPointerMove={onRefMove}
                onPointerUp={onRefUp}
                onPointerCancel={onRefUp}
                style={{
                  /* Its OWN size, off the container's em, so the two sliders
                     never pull on each other: verseSize moves this line and
                     nothing else. */
                  fontSize: `${Math.max(0.28, 0.46 + theme.verseSize * 0.035)}em`,
                  marginBottom: `${theme.refGap}em`,
                  cursor: refDraggable ? 'ns-resize' : undefined,
                  touchAction: refDraggable ? 'none' : undefined,
                  color: refDragging ? 'var(--tri-accent-yellow)' : undefined,
                  ...ringFor('reference'),
                }}
              >
                {formatDisplayText(slide.reference, textTransform)}
              </p>
            )}
            {/* The body is the container's own em — `size` sets it up on the
                wrapper — so nothing here scales it a second time. The margin
                is only ever the space BETWEEN body lines; the space to the
                reference belongs to the reference, above or below. */}
            {/* The body's lines are wrapped so the whole verse is one thing
                to point at and one thing to ring. Without the wrapper each
                line would be its own target and a two-line verse would show
                two rings. `display: contents` when nothing is pickable, so
                a stage box's layout is byte-for-byte what it was. */}
            <span
              onPointerDown={pick('verse')}
              style={{
                display: pickable ? 'block' : 'contents',
                cursor: pickable ? 'pointer' : undefined,
                ...ringFor('verse'),
              }}
            >
              {/* A song, set as the wall's .output-song sets it: one block per
                  written line, so a line too long to fit wraps on its own. */}
              {slide.lyric && slide.lines.flatMap((line) => formatDisplayText(line.text, textTransform).split('\n')).map((line, i) => (
                <p
                  key={i}
                  data-fit-line
                  className="m-0"
                  style={{
                    fontSize: `calc(${LYRIC_TYPE.scale}em * var(--fit, 1))`,
                    fontWeight: lyricWeight(theme.weight),
                    letterSpacing: lyricLetterSpacing(textTransform, resolveTextSpacing(theme.textSpacing)),
                    lineHeight: LYRIC_TYPE.lineHeight + textSpacing.lineHeightDelta,
                    textRendering: 'geometricPrecision',
                  }}
                >
                  {line}
                </p>
              ))}
              {!slide.lyric && slide.lines.map((line, i) => (
                <p
                  key={`${line.version}-${i}`}
                  data-fit-body={i === 0 ? '' : undefined}
                  className={i > 0 ? 'mt-[0.45em] mb-0 whitespace-pre-line' : 'm-0 whitespace-pre-line'}
                  /* --fit is set on the words by useFitText; the reference
                     keeps its own size. */
                  style={{ fontSize: 'calc(1em * var(--fit, 1))', letterSpacing: textSpacing.letterSpacing, lineHeight: 1.35 + textSpacing.lineHeightDelta }}
                >
                  {/* Verse numbers raised, as the wall sets them
                      (.output-verse-num). */}
                  {splitVerseNumbers(formatDisplayText(line.text, textTransform)).map((part, n) =>
                    part.kind === 'verse'
                      ? <sup key={n} style={VERSE_NUM_STYLE}>{part.verse}</sup>
                      : <Fragment key={n}>{part.text}</Fragment>,
                  )}
                </p>
              ))}
            </span>
            {atBottom && slide.reference && (
              <p
                className="m-0 font-semibold tracking-[0.08em] opacity-75"
                onPointerDown={(e) => {
                  pick('reference')(e);
                  onRefDown(e);
                }}
                onPointerMove={onRefMove}
                onPointerUp={onRefUp}
                onPointerCancel={onRefUp}
                style={{
                  fontSize: `${Math.max(0.28, 0.46 + theme.verseSize * 0.035)}em`,
                  marginTop: `${theme.refGap}em`,
                  cursor: refDraggable ? 'ns-resize' : undefined,
                  touchAction: refDraggable ? 'none' : undefined,
                  color: refDragging ? 'var(--tri-accent-yellow)' : undefined,
                  ...ringFor('reference'),
                }}
              >
                {formatDisplayText(slide.reference, textTransform)}
              </p>
            )}
            {/* An online Bible's copyright line, as the wall sets it
                (.output-credit): the block's last line, small, on every slide
                of its words. cqw/cqh are the wall's vw/vh. */}
            {slide.credit && (
              <p
                className="m-0 line-clamp-2"
                style={{
                  marginTop: slide.lyric ? '3cqh' : '1.4cqh',
                  maxWidth: '62cqw',
                  fontFamily: 'system-ui, -apple-system, sans-serif',
                  fontSize: 'max(6px, 0.9cqw)',
                  fontWeight: 400,
                  letterSpacing: '0.01em',
                  lineHeight: 1.35,
                  textTransform: 'none',
                  textWrap: 'pretty',
                  color: 'rgb(255 255 255 / 0.55)',
                }}
              >
                {slide.credit}
              </p>
            )}
          </div>
          </div>
        ) : screen === 'live' && empty ? (
          /* Not styled like scripture: an empty stage is chrome talking
             to the operator, and setting "nothing staged" in the
             projector's own face would read for a second as something
             that had gone out to the room. */
          <span className="text-[length:var(--tri-size-xs)] lowercase text-white/38">{empty}</span>
        ) : null}
      </div>

      {/*
        The covers. Black kills the screen and logo puts the church's mark
        on black — both are opaque, both sit over everything including the
        picture, which is the difference between them and 'clear'.
      */}
      {(screen === 'black' || screen === 'logo') && (
        <div className="absolute inset-0 flex items-center justify-center bg-black">
          {screen === 'logo' && (
            <span className="text-[length:var(--tri-size-sm)] uppercase tracking-[0.3em] text-white/30">
              logo
            </span>
          )}
        </div>
      )}

      {/* The grab targets. Siblings of the guide rather than children: the
          guide is pointer-events-none so it can never eat a click meant for
          the picture, and these are the four spots where that is reversed.
          Above everything, because a corner at a thin margin sits under the
          hairline layer and at a fat one sits under the words. */}
      {draggable &&
        CORNERS.map((c) => (
          <span
            key={c.id}
            role="presentation"
            title="drag to set the safe margin"
            onPointerDown={(e) => {
              /* Grabbing a corner is also how the margin is selected, so a
                 drag leaves its own controls on screen rather than whatever
                 was selected before it. */
              pick('margin')(e);
              onCornerDown(e, c.sx, c.sy);
            }}
            onPointerMove={onCornerMove}
            onPointerUp={onCornerUp}
            onPointerCancel={onCornerUp}
            className="absolute z-20 touch-none select-none rounded-lg border border-white/50 bg-black/50 opacity-40 group-hover/canvas:opacity-100"
            style={{
              width: CORNER_HIT,
              height: CORNER_HIT,
              cursor: c.cursor,
              [c.sx > 0 ? 'left' : 'right']: `calc(${theme.safeMargin}% - ${CORNER_HIT / 2}px)`,
              [c.sy > 0 ? 'top' : 'bottom']: `calc(${theme.safeMargin}% - ${CORNER_HIT / 2}px)`,
            }}
          />
        ))}
      <style>{TX_CSS}</style>

      {/* Over the cover on purpose: the pager still has to be readable
          when the screen is black, or the operator loses their place in
          the reading at exactly the moment they cannot see it. */}
      {chrome && <div className="absolute bottom-0 left-0 right-0 p-2">{chrome}</div>}
      {/* Seated, the card's hairline went with the card, and a dark picture
          on a dark panel loses its edge without one. Its own layer, last:
          an inset shadow on the box itself is painted UNDER the picture. */}
      {seated && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 [corner-shape:var(--tri-corner)]"
          style={{ borderRadius: 'inherit', boxShadow: 'inset 0 0 0 var(--tri-border) rgb(255 255 255 / 0.12)' }}
        />
      )}
    </div>
  );

  if (seated) return picture;

  return (
    /*
     * The projector, as its own surface — no left padding standing in for a
     * gutter now that the row spaces itself on --tri-gap.
     *
     * The frame is --tri-card-gap on every side and the screen inside it is
     * drawn at `--tri-radius-surface - --tri-card-gap`, which is the
     * concentric-corner rule: an inner corner offset inward by the frame
     * width stays parallel to the outer one the whole way round. Any other
     * inner radius and the two curves cross, which is what makes a framed
     * screen look glued in rather than seated.
     */
    <div className="flex h-full min-h-0 min-w-0 items-center justify-center">
      <div
        className="tri-rounded-surface relative overflow-hidden bg-[rgb(255_255_255_/_0.032)] p-[var(--tri-card-gap)]"
        style={{
          /*
           * The FRAME takes the screen's shape rather than the row's height.
           *
           * Filling the row and centring a 16/9 screen inside it left 5px of
           * frame at the sides and 33px top and bottom — and a frame of two
           * different widths cannot have concentric corners at any single
           * inner radius, which is why the curves visibly disagreed. The
           * inset has to be the same number on all four sides for
           * `radius - inset` to hold, so the box is sized by its contents:
           * a 16/9 screen plus --tri-card-gap of frame all round.
           *
           * It takes the row's full height and derives its width from that,
           * capped at the half's width so a wide row cannot push it past its
           * own column. Equal-height with the editor when the row is the
           * limit, equal-width when the column is.
           */
          height: '100%',
          maxWidth: '100%',
          aspectRatio: 'calc(16 / 9)',
          boxShadow: 'inset 0 0 0 var(--tri-border) rgb(255 255 255 / 0.12)',
        }}
      >
        {/*
          The screen fills the frame exactly — the frame is already 16/9 plus
          the inset, so there is nothing left over to centre in. That is what
          makes the corner arithmetic true: --tri-card-gap on all four sides,
          inner radius at `--tri-radius-surface - --tri-card-gap`, the two
          curves parallel the whole way round.
        */}
        {picture}
      </div>
    </div>
  );
}
