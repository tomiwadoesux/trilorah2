"""Make a local macOS synthetic speech fixture, or score a finished desktop replay."""
import argparse
import array
import hashlib
import json
from pathlib import Path
import random
import re
import sqlite3
from statistics import median
import subprocess
import sys
import tempfile
import wave

ROOT = Path(__file__).resolve().parents[2]
RATE = 16000
# Each target is a chapter and verse in canonical order, keyed by bible.db Book.
TARGETS = """
1:3 14:14 19:18 6:24 31:8 1:9 6:12 1:16 16:7 7:22
18:21 6:17 16:11 7:14 7:10 8:10 4:14 19:25 119:105 3:5
3:11 8:7 40:29 33:6 3:23 34:26 6:22 6:3 2:28 5:24
1:17 2:9 6:8 1:7 2:3 3:17 2:9 4:6 3:10
5:44 5:25 2:42 3:16 17:28 8:31 13:4 12:9 5:22 6:11 4:13
3:15 5:18 3:3 4:12 3:16 2:11 1:6 11:1 1:5 5:7 1:20
4:19 1:9 1:4 1:24 21:4
""".split()
CONTROLS = [
    'John has three sons and sixteen grandchildren.',
    'We have twenty five minutes left this morning.',
    'The second song has four verses and a chorus.',
    'Mark your calendar for the twenty third of May.',
    'Our numbers have grown by thirty four this year.',
    'That chapter of my life ended when I was nineteen.',
    'Ruth and Daniel arrived at five thirty.',
    'Please give James two copies of the programme.',
]
SMALL = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split()
TENS = 'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split()


def number(n):
    if n < 20:
        return SMALL[n]
    unit = 100 if n >= 100 else 10
    first = SMALL[n // 100] + ' hundred' if unit == 100 else TENS[n // 10]
    return first + (' ' + number(n % unit) if n % unit else '')


def script():
    source = (ROOT / 'electron/data/books.ts').read_text()
    books = {int(key): name.strip("'") for name, key in re.findall(r"^  ([\w' ]+): (\d+),?$", source, re.M)}
    if set(books) != set(range(66)) or len(TARGETS) != 66:
        raise ValueError('Expected 66 canonical books and one target each')
    rows = []
    db = sqlite3.connect((ROOT / 'bible.db').as_uri() + '?mode=ro', uri=True)
    try:
        for key, address in enumerate(TARGETS):
            chapter, verse = map(int, address.split(':'))
            ref = f'{books[key]} {address}'
            valid = db.execute("SELECT 1 FROM bible WHERE Version='KJV' AND Book=? AND Chapter=? AND Versecount=? AND length(trim(verse)) > 0", (key, chapter, verse))
            if not valid.fetchone():
                raise ValueError('Missing KJV reference ' + ref)
            name = re.sub(r'^[123]', lambda m: ['First', 'Second', 'Third'][int(m[0])-1], books[key])
            rows.append({'ref': ref, 'text': f'{name} chapter {number(chapter)} verse {number(verse)}.'})
    finally:
        db.close()
    # Do not make adjacent numbered books predictable from canonical order.
    random.Random(66).shuffle(rows)
    for i, text in enumerate(CONTROLS):
        rows.insert(8 + 9 * i, {'ref': None, 'text': text})
    return rows


def utterances(rows, voice, speed):
    # One file-only synthesis pass, with long internal pauses for segmentation.
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / 'speech.wav'
        text = ' [[slnc 1300]] '.join(row['text'] for row in rows)
        subprocess.run(['/usr/bin/say', '-v', voice, '-r', str(speed), '-o', str(raw),
                        '--file-format', 'WAVE', '--data-format', 'LEI16@16000', text], check=True)
        with wave.open(str(raw)) as f:
            if f.getparams()[:3] != (1, 2, RATE):
                raise ValueError('Expected 16-bit mono at 16 kHz')
            pcm = array.array('h', f.readframes(f.getnframes()))
    # Last active 10 ms bin, nominal RMS threshold about -60 dBFS.
    width = RATE // 100
    bins = [i for i in range(0, len(pcm), width)
            if sum(v * v for v in pcm[i:i+width]) >= width * 32 * 32]
    cuts = [(a + width, b) for a, b in zip(bins, bins[1:]) if b - a >= RATE]
    spans = list(zip([bins[0]] + [b for _, b in cuts], [a for a, _ in cuts] + [min(len(pcm), bins[-1] + width)]))
    if len(spans) != len(rows):
        raise ValueError(f'Found {len(spans)} utterances, expected {len(rows)}')
    for start, end in spans:
        if not RATE < end - start < 7 * RATE:
            raise ValueError('Unexpected utterance length')
        yield pcm[start:end].tobytes()


def generate(out, voice, speed, gap):
    if sys.byteorder != 'little':
        raise ValueError('Requires little-endian PCM')
    if gap < 2000:
        raise ValueError('Leave at least two seconds to measure each response')
    rows = script()
    clips = list(utterances(rows, voice, speed))
    write_fixture(out, voice, speed, gap, rows, clips)
    # The separate renderer capture test accepts at most 90 seconds per run.
    for index, start in enumerate(range(0, len(rows), 19), 1):
        write_fixture(out / f'part-{index}', voice, speed, gap, rows[start:start+19], clips[start:start+19])


def write_fixture(out, voice, speed, gap, rows, clips):
    data = bytearray(RATE)  # 500 ms of leading silence
    for row, clip in zip(rows, clips):
        row['startMs'] = round(len(data) / 32)
        data.extend(clip)
        row['endMs'] = round(len(data) / 32)
        data.extend(bytes(gap * 32))
    out.mkdir(parents=True, exist_ok=True)
    audio = out / 'books.wav'
    labels = out / 'books.json'
    if audio.exists() or labels.exists():
        raise FileExistsError('Use a new fixture directory')
    with wave.open(str(audio), 'wb') as writer:
        writer.setparams((1, 2, RATE, 0, 'NONE', ''))
        writer.writeframes(data)
    info = {'synthetic': True, 'voice': voice, 'wpm': speed, 'gapMs': gap, 'seconds': len(data)/32000,
            'wavSha256': hashlib.sha256(audio.read_bytes()).hexdigest(), 'items': rows}
    labels.write_text(json.dumps(info, indent=2) + '\n')
    print(audio, labels, info['seconds'], 'seconds, SHA-256', info['wavSha256'])


def score_rows(rows, events):
    # All 66 destinations are distinct. Attach an exact late response to its
    # own call before counting unrelated responses during the next pause.
    calls = {row['ref']: row for row in rows if row['ref']}
    first = {}
    unmatched = []
    repeated = []
    for ms, ref in sorted(events):
        delay = ms - calls[ref]['endMs'] if ref in calls else None
        if delay is not None and -150 <= delay <= 8000:
            if ref in first:
                repeated.append(ref)
            else:
                first[ref] = max(0, delay)
        else:
            current = next((row for row in reversed(rows) if row['startMs'] <= ms), None)
            unmatched.append({'ms': ms, 'suggested': ref, 'during': current['ref'] or current['text'] if current else None})
    affected = {m['during'] for m in unmatched}
    return {
        'calls': len(calls),
        'exactWithin8s': len(first),
        'under2s': sum(delay < 2000 for delay in first.values()),
        'cleanUnder2s': sum(delay < 2000 and ref not in affected for ref, delay in first.items()),
        'medianMatchedMs': median(first.values()) if first else None,
        'misses': [ref for ref in calls if ref not in first],
        'controls': len(rows) - len(calls),
        'controlsWithUnmatched': sum(row['text'] in affected for row in rows if not row['ref']),
        'unmatched': unmatched,
        'repeated': repeated,
        'firstDelayMs': first,
    }


def score(directory, logs):
    if len(logs) not in (1, 4):
        raise ValueError('Supply one full replay log or four ordered part logs')
    rows, previews, cards, hints, recordings = [], [], [], [], []
    capture, model = None, None
    base = 0
    for i, log in enumerate(logs, 1):
        folder = directory if len(logs) == 1 else directory / f'part-{i}'
        info = json.loads((folder / 'books.json').read_text())
        events = [json.loads(line) for line in log.read_text().splitlines()]
        starts = [e for e in events if e['kind'] in ('start', 'capture-start')]
        if len(starts) != 1 or events[-1]['kind'] != starts[0]['kind'].replace('start', 'done'):
            raise ValueError(f'Incomplete replay {log}')
        start = starts[0]['item']
        if not info['synthetic'] or start['wavSha256'] != info['wavSha256'] or start['seconds'] != info['seconds']:
            raise ValueError(f'Wrong audio or order for {log}')
        backlog = next((e['item'] for e in events if e['kind'] == 'backlog'), None)
        if not backlog or backlog['consumed'] != backlog['sent']:
            raise ValueError(f'Incomplete speech worker accounting {log}')
        recordings.append({'wavSha256': start['wavSha256'], 'seconds': start['seconds'],
                           'frameMs': start['frameMs'], 'peakOutstandingMs': backlog['peakMs']})
        if i == 1:
            capture = starts[0]['kind'] == 'capture-start'
            model = start['model']
        if capture != (starts[0]['kind'] == 'capture-start') or start['model'] != model:
            raise ValueError('Cannot mix replay modes or models')
        for row in info['items']:
            rows.append({**row, 'startMs': base + row['startMs'], 'endMs': base + row['endMs']})
        for event in events:
            item = event['item']
            if event['kind'] in ('on-verse-preview', 'book-cue') and not item.get('operatorPush'):
                ref = f"{item['book']} {item['chapter']}:{item.get('verse')}"
                if item.get('endVerse') and item['endVerse'] != item.get('verse'):
                    ref += '-' + str(item['endVerse'])
                target = hints if event['kind'] == 'book-cue' else previews
                target.append((base + event['ms'], ref))
            elif event['kind'] == 'card-frame' and item:
                cards.append((base + event['ms'], item))
        # Never let the tail of one replay overlap the next recording.
        base += round(info['seconds'] * 1000) + 15000
    result = {'synthetic': True, 'model': model, 'recordings': recordings, 'previews': score_rows(rows, previews)}
    if hints:
        # A hypothesis is never a preview. Count each target once from
        # speech onset to the start of the next utterance, including any
        # mistaken addresses during that same interval.
        missing, conflicts = [], []
        for i, row in enumerate(rows):
            stop = rows[i + 1]['startMs'] if i + 1 < len(rows) else row['endMs'] + 8000
            heard = {ref for ms, ref in hints if row['startMs'] <= ms < stop}
            if row['ref'] and row['ref'] not in heard:
                missing.append(row['ref'])
            other = sorted(heard - {row['ref']})
            if other:
                conflicts.append({'target': row['ref'], 'heard': other})
        result['internalOnly'] = {'exactInWindow': result['previews']['calls'] - len(missing),
                                  'missing': missing, 'otherHypotheses': conflicts}
    if capture:
        result['visibleCards'] = score_rows(rows, cards)
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--voice', default='Samantha')
    parser.add_argument('--wpm', default=185, type=int)
    parser.add_argument('--gap-ms', default=2250, type=int)
    parser.add_argument('--score', nargs='+', type=Path, metavar='LOG.jsonl')
    args = parser.parse_args()
    if args.score:
        score(args.directory, args.score)
    else:
        generate(args.directory, args.voice, args.wpm, args.gap_ms)
