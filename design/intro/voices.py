"""Speak the intro film's lines with Kokoro, an open voice model (Apache-2.0) that runs on this computer.

    pip install kokoro-onnx soundfile scipy
    python voices.py <kokoro.onnx> <voices.bin> <out dir> [line ids...]

The words come from client/src/intro/timeline.ts. After changing a line, copy the
length this prints into its `dur` there. A person can replace any line: save a
48 kHz mono WAV called <id>.wav in the out dir and run score.py again.
"""
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro
from scipy.signal import butter, resample_poly, sosfilt

# How fast each line is said: 1 is the voice's own pace.
PACE = {
    'a1': 0.92, 'a2': 0.95, 'a3': 0.95, 'a4': 0.92, 'a5': 0.86, 'b1': 0.9, 'b2': 0.98, 'b3': 0.98,
    'b4': 1.0, 'b5': 1.0, 'c1': 1.12, 'c2': 1.12, 'c3': 1.12, 'c4': 1.12, 'c5': 1.12, 'c6': 1.12,
    'b6': 0.8, 't1': 0.9, 't2': 0.95, 'd1': 0.98, 'k1': 0.98, 'e1': 1.0, 'd2': 0.98, 't3': 0.9,
    'b7': 0.9, 't4': 0.92, 'b8': 0.9, 't5': 0.92, 'f1': 0.9, 'f2': 0.88, 't6': 0.92,
}


def main():
    model, styles, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
    only = sys.argv[4:]
    out.mkdir(parents=True, exist_ok=True)
    k = Kokoro(model, styles)
    v = k.get_voice_style
    # voice, accent, semitones up, whether it comes out of a robot's speaker
    cast = {
        'me': (v('am_michael') * 0.7 + v('am_fenrir') * 0.3, 'en-us', 0, False),
        'tock': (v('af_heart') * 0.6 + v('af_bella') * 0.4, 'en-us', 2.2, True),
        'conductor': (v('bm_george'), 'en-gb', 0.6, True),
        'knight': (v('bf_emma'), 'en-gb', -0.6, True),
        'engineer': (v('am_puck'), 'en-us', 1.8, True),
    }
    source = (Path(__file__).resolve().parents[2] / 'client/src/intro/timeline.ts').read_text(encoding='utf-8')
    for line, who, words in re.findall(r"id: '(\w+)', who: '(\w+)', text: '([^']+)'", source):
        if only and line not in only:
            continue
        style, accent, semitones, robot = cast[who]
        up = 2 ** (semitones / 12)
        a, sr = k.create(words.replace('’', "'"), voice=style, speed=PACE.get(line, 0.95) / up, lang=accent)
        a = np.asarray(a, dtype=np.float64)
        loud = np.where(np.abs(a) > 0.012)[0]
        a = a[max(0, loud[0] - 600):loud[-1] + 2400]
        if semitones:
            a = resample_poly(a, 1000, round(1000 * up))
        if robot:  # a small speaker: less bass, and a short metallic double
            a = sosfilt(butter(2, 150, 'hp', fs=sr, output='sos'), a)
            d = int(0.007 * sr)
            e = np.zeros(len(a) + d * 4)
            e[:len(a)] += a
            e[d:d + len(a)] += 0.22 * a
            e[d * 2:d * 2 + len(a)] -= 0.10 * a
            a = e
        a = resample_poly(a, 48000, sr)
        said = a[np.abs(a) > 0.02]
        a = np.tanh(a * (0.13 / np.sqrt((said ** 2).mean())) * 1.1) / 1.1
        n = 384
        a[:n] *= np.linspace(0, 1, n)
        a[-n * 4:] *= np.linspace(1, 0, n * 4)
        sf.write(out / f'{line}.wav', a, 48000)
        print(f'{line}: {len(a) / 48000:.2f} s')


main()
