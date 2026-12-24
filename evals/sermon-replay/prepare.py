"""Join the indicated windows of locally decoded 16 kHz mono WAV files."""
import hashlib
import json
from pathlib import Path
import sys
import wave


def build(directory, output, nigeria=False, extra=None):
    if extra == 'paired':
        labels = json.loads(Path(__file__).with_name('nigeria-paired.json').read_text())
    elif extra:
        labels = json.loads(Path(__file__).with_name('nigeria-extra.json').read_text())[extra]
    else:
        labels = json.loads(Path(__file__).with_name('nigeria.json' if nigeria else 'labels.json').read_text())
    silence = bytes(round(labels['gapSeconds'] * 16000) * 2)
    with wave.open(output, 'wb') as combined:
        combined.setparams((1, 2, 16000, 0, 'NONE', 'not compressed'))
        for clip in labels['clips']:
            if combined.getnframes() != round(clip['offset'] * 16000):
                raise ValueError(f"Inconsistent offset at {clip['source']} {clip['start']}s")
            path = directory / (clip['source'] + '.wav')
            with wave.open(str(path), 'rb') as source:
                if source.getparams()[:3] != (1, 2, 16000):
                    raise ValueError(f'Expected mono 16-bit 16 kHz PCM in {path}')
                start = round(clip['start'] * 16000)
                source.setpos(start)
                frames = round(clip['end'] * 16000) - start
                data = source.readframes(frames)
                if len(data) != frames * 2:
                    raise ValueError(f'Incomplete clip in {path}')
                combined.writeframes(data)
                combined.writeframes(silence)
        if not nigeria and not extra:
            combined.writeframes(silence)
    output.seek(0)
    if hashlib.sha256(output.read()).hexdigest() != labels['replayWavSha256']:
        raise ValueError('WAV differs from the benchmark. Check MP3 hashes and decoder.')


if __name__ == '__main__':
    nigeria = sys.argv[3:] == ['--nigeria']
    extra = sys.argv[3][2:] if len(sys.argv) == 4 and sys.argv[3] in ('--new-a', '--heldout', '--paired') else None
    if len(sys.argv) != 3 and not (nigeria or extra):
        sys.exit('Usage: python3 prepare.py WAV_DIRECTORY NEW.wav [--nigeria | --new-a | --heldout | --paired]')
    with open(sys.argv[2], 'xb+') as output:
        build(Path(sys.argv[1]), output, nigeria, extra)
