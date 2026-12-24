import { useLayoutEffect, useRef, useState, type HTMLAttributes, type RefObject } from 'react';
import { ConsoleFace } from '../../ui/console/ConsoleFace';
import { SilverRemote, useCompactConsole } from '../../ui/console/SilverRemote';
import { useControls } from './directions/parts';
import { describe, type Frame, type Slide, type Version } from './rehearsal';
import './console.css';

export interface ConsoleProps {
  output: Frame;
  draft: Frame;
  previous: Frame | null;
  cleared: boolean;
  ready: boolean;
  caught: Slide;
  listening: boolean;
  transcript?: string;
  back?: Slide;
  forward?: Slide;
  version: Version;
  onVersion: (value: Version) => void;
  onStage: (row: Slide) => void;
  onSend: () => void;
  onUndo: () => void;
  onClear: () => void;
  onMic: () => void;
  onClose: () => void;
  returnFocus: RefObject<HTMLButtonElement | null>;
}

const testInputs = ['USB mixer', 'Built-in microphone', 'Phone mic'].map((label) => ({
  label,
  value: label,
}));
const getInputs = async () => testInputs;
function sampleLevel(update: (value: number) => void) {
  const tick = () =>
    update(0.62 + Math.sin(performance.now() / 180) * 0.17 + Math.cos(performance.now() / 71) * 0.15);
  tick();
  const timer = window.setInterval(tick, 115);
  return () => window.clearInterval(timer);
}

function RehearsalRemote({
  props,
  grip,
  full,
}: {
  props: ConsoleProps;
  grip: HTMLAttributes<HTMLDivElement>;
  full: () => void;
}) {
  const [input, choose] = useState(testInputs[0]);
  const [activity, log] = useState<string[]>([]);
  const note = (text: string) => log((rows) => [text, ...rows.slice(0, 11)]);
  const { output, draft, listening, ready, cleared, caught, previous, back, forward } = props;
  const match = { reference: caught.label, text: caught.text, version: caught.version };
  const line = (item: Slide, label: string) => ({
    label,
    name: item.label,
    version: item.version,
    text: item.text,
  });
  return (
    <SilverRemote
      wall={cleared ? { label: 'Screen', name: 'Cleared', quiet: true } : line(output, 'Live')}
      cue={ready ? line(draft, 'Ready') : null}
      target="Rehearsal"
      listening={listening}
      transcript={props.transcript}
      input={input}
      getInputs={getInputs}
      watchLevel={sampleLevel}
      grip={grip}
      chooseInput={async (value) => {
        const option = testInputs.find((item) => item.value === value);
        if (option) {
          choose(option);
          note('Input · ' + value);
        }
      }}
      find={async () => ({ heard: props.transcript || '', matches: [match] })}
      catches={[match]}
      activity={activity}
      screen={<div className="history">Rehearsal screen · {cleared ? 'Clear' : describe(output)}</div>}
      onStage={async () => {
        props.onStage(caught);
        note('Ready · ' + describe(caught));
      }}
      restore={cleared}
      unavailable={{ prev: !back, next: !forward, undo: !previous || cleared }}
      onPress={async (key) => {
        switch (key) {
          case 'listen':
            props.onMic();
            note(listening ? 'Listening stopped' : 'Listening resumed');
            break;
          case 'clear':
            props.onClear();
            note(cleared ? 'Screen restored' : 'Screen cleared');
            break;
          case 'undo':
            props.onUndo();
            note('Previous output restored');
            break;
          case 'prev':
            if (back) {
              props.onStage(back);
              note('Ready · ' + describe(back));
            }
            break;
          case 'next':
            if (forward) {
              props.onStage(forward);
              note('Ready · ' + describe(forward));
            }
            break;
          case 'go':
            props.onSend();
            note('Live · ' + describe(draft));
            break;
        }
      }}
      onClassic={full}
      onClose={props.onClose}
    />
  );
}

/** This adapter only controls the offline desk. The floating window uses
 * the same face with the real dispatcher and never imports the samples. */
export function ConsolePopup(props: ConsoleProps) {
  const [compact, selectCompact] = useCompactConsole();
  const dialog = useRef<HTMLDialogElement>(null);
  const drag = useRef({ x: 0, y: 0 });
  const { output, cleared, ready, draft, previous, listening, onClose, returnFocus } = props;
  const { term, search, searching, shift, prev, next, choice, stage, cue } = useControls(props);
  const preview = searching ? choice : ready ? draft : null;
  const commit = () => {
    if (choice) stage(choice);
  };
  const center = () => {
    if (dialog.current) dialog.current.style.translate = '';
  };

  useLayoutEffect(() => {
    const node = dialog.current!;
    const trigger = returnFocus.current;
    node.showModal();
    node.focus({ preventScroll: true });
    window.addEventListener('resize', center);
    return () => {
      window.removeEventListener('resize', center);
      node.close();
      trigger?.focus({ preventScroll: true });
    };
  }, [returnFocus]);

  const grip: HTMLAttributes<HTMLDivElement> = {
    title: 'Drag to move · Double-click to centre',
    onPointerDown: (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const box = dialog.current!.getBoundingClientRect();
      drag.current = { x: event.clientX - box.x, y: event.clientY - box.y };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event) => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const node = dialog.current!;
      const maxX = Math.max(0, window.innerWidth - node.offsetWidth);
      const maxY = Math.max(0, window.innerHeight - node.offsetHeight);
      const x = Math.max(0, Math.min(maxX, event.clientX - drag.current.x));
      const y = Math.max(0, Math.min(maxY, event.clientY - drag.current.y));
      node.style.translate = x - node.offsetLeft + 'px ' + (y - node.offsetTop) + 'px';
    },
    onDoubleClick: center,
  };
  return (
    <dialog
      ref={dialog}
      className="cc-dialog tc-console"
      aria-label="Trilorah console rehearsal"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {compact ? (
        <RehearsalRemote
          props={props}
          grip={grip}
          full={() => {
            center();
            selectCompact(false);
          }}
        />
      ) : (
        <>
          <ConsoleFace
            wall={
              cleared
                ? { label: 'Screen', name: 'Clear', quiet: true }
                : { label: 'Live', name: output.label, version: output.version }
            }
            cue={
              preview
                ? { label: searching ? cue : 'Ready', name: preview.label, version: preview.version }
                : searching
                  ? { label: 'Search', name: 'No matches', quiet: true }
                  : null
            }
            detail={preview?.text ?? (cleared || searching ? '' : output.text)}
            mic={{
              label: listening ? 'Pause listening' : 'Resume listening',
              listening,
              press: props.onMic,
            }}
            recover={{
              label: 'Undo',
              disabled: !previous || cleared,
              press: props.onUndo,
              title: previous ? 'Restore ' + describe(previous) : 'No previous send',
            }}
            clear={{
              label: cleared ? 'Restore' : 'Clear',
              press: props.onClear,
              title: cleared ? 'Restore ' + describe(output) : 'Clear the wall and keep the draft',
            }}
            back={{
              label: searching ? 'Previous match' : 'Stage previous',
              title: prev && describe(prev),
              disabled: !prev,
              press: () => shift(-1),
            }}
            forward={{
              label: searching ? 'Next match' : 'Stage next',
              title: next && describe(next),
              disabled: !next,
              press: () => shift(1),
            }}
            take={{
              label: ready ? 'Go live with ' + describe(draft) : 'Go live',
              press: props.onSend,
              disabled: !ready || searching,
              title: searching
                ? 'Stage a result or clear the search first'
                : ready
                  ? 'Go live with ' + describe(draft)
                  : 'Stage the next item first',
            }}
            input={{
              value: term,
              placeholder: 'Verse, lyric or slide',
              'aria-label': 'Search the rehearsal library',
              onChange: (event) => search(event.target.value),
              onKeyDown: (event) => {
                if (event.nativeEvent.isComposing) return;
                if (event.key === 'Escape' && term) {
                  event.preventDefault();
                  search('');
                }
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commit();
                }
                if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                  event.preventDefault();
                  shift(event.key === 'ArrowDown' ? 1 : -1);
                }
              },
            }}
            stage={{
              label: choice && !searching ? 'Stage caught ' + describe(choice) : 'Stage',
              disabled: !choice,
              title: choice && 'Stage ' + describe(choice),
              press: commit,
            }}
            onClose={onClose}
            grip={grip}
          />
          <button
            className="tc-key return-remote"
            type="button"
            onClick={() => {
              center();
              selectCompact(true);
            }}
          >
            Use Silver Remote
          </button>
        </>
      )}
    </dialog>
  );
}
