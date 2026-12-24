import { useMemo } from 'react';
import type { Spoken } from './types';

// Only the transcript views use these words. Song matching, commands and
// the evidence attached to catches all keep the original speech.
export function useTranscriptCaptions(heard: Spoken): Spoken {
  const lines = useMemo(() => heard.lines.map(line =>
    line.caption ? { ...line, text: line.caption } : line), [heard.lines]);
  return useMemo(() => ({ ...heard, lines, partial: heard.partialCaption ?? heard.partial }), [heard, lines]);
}
