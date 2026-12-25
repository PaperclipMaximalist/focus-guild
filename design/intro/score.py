"""The intro film's soundtrack: music and sound effects.

Everything is made here from sine waves, noise and arithmetic: no samples, so
nothing to license. 100 beats a minute, a bar is 2.4 seconds, and every cut in
client/src/intro/timeline.ts that matters sits on a bar line.

    python score.py <out dir> [voices dir]

Writes film.wav, the sound of the film, and music.wav, the music alone. Since the
third cut nobody speaks: the owner found the computer-made voices robotic. Give it
a folder of them (voices.py) and it also writes voiced.wav, with them mixed in.
Needs numpy, scipy and soundfile.
"""
import re
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, lfilter, sosfilt

SR = 48000
DUR = 180.0
BEAT = 0.6
BAR = 2.4
N = int((DUR + 0.4) * SR)
rng = np.random.default_rng(7)

TL = (Path(__file__).resolve().parents[2] / 'client/src/intro/timeline.ts').read_text()
CUE = {k: float(v) for k, v in re.findall(r'^  (\w+): ([\d.]+),$', TL, re.M)}
LINES = [(i, float(a), float(d)) for i, a, d in re.findall(r"id: '(\w+)'.*?at: ([\d.]+), dur: ([\d.]+)", TL)]
AT = {i: a for i, a, _ in LINES}

music = np.zeros((N, 2))
wet = np.zeros((N, 2))
fx = np.zeros((N, 2))
fxwet = np.zeros((N, 2))


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def note(name):
    m = re.fullmatch(r'([A-G])([#b]?)(\d)', name)
    return 12 * (int(m[3]) + 1) + dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[m[1]] + {'': 0, '#': 1, 'b': -1}[m[2]]


def put(sig, at, gain=1.0, pan=0.0, send=0.25, sound=False):
    """Mix a sound in at a time, with some of it sent to the hall."""
    i = int(at * SR)
    if i >= N or i < 0:
        return
    if sig.ndim == 1:
        a = (pan + 1) * np.pi / 4
        sig = np.stack([sig * np.cos(a), sig * np.sin(a)], 1) * 1.2
    n = min(len(sig), N - i)
    s = sig[:n] * gain
    (fx if sound else music)[i:i + n] += s
    if send:
        (fxwet if sound else wet)[i:i + n] += s * send


def lp(x, f, order=2):
    return sosfilt(butter(order, min(f, SR * 0.45), 'lp', fs=SR, output='sos'), x, axis=0)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, 'hp', fs=SR, output='sos'), x, axis=0)


def bp(x, a, b, order=2):
    return sosfilt(butter(order, [a, b], 'bp', fs=SR, output='sos'), x, axis=0)


def tt(d):
    return np.arange(int(d * SR)) / SR


def env(n, a, r, curve=1.0):
    e = np.ones(n)
    k = min(n, max(1, int(a * SR)))
    e[:k] = np.linspace(0, 1, k) ** curve
    k = min(n, max(1, int(r * SR)))
    e[-k:] *= np.linspace(1, 0, k) ** 1.5
    return e


@lru_cache(None)
def saw_table(top):
    p = np.arange(2048) / 2048
    return sum(np.sin(2 * np.pi * h * p) / h for h in range(1, top + 1)) * 0.6


def saw(f, d, cents=0.0, phase=0.0):
    f = f * 2 ** (cents / 1200)
    top = max(1, min(60, int(11000 / f)))
    ph = (phase + tt(d) * f) % 1
    return np.interp(ph * 2048, np.arange(2049), np.append(saw_table(top), saw_table(top)[0]))


# ── Instruments ────────────────────────────────────────────────────────────

@lru_cache(None)
def piano(m, d, bright=0.5):
    """A felt piano: soft hammers, close microphones."""
    f, t = hz(m), tt(d)
    x = np.zeros_like(t)
    for h in range(1, 9):
        fh = f * h * np.sqrt(1 + 0.0004 * h * h)
        if fh > 9000:
            break
        x += np.sin(2 * np.pi * fh * t + h) * np.exp(-t * (0.9 + 0.55 * h) * (f / 260) ** 0.45) * bright ** (h - 1) / h ** 0.3
    thump = lp(rng.standard_normal(len(t)), 420) * np.exp(-t * 55) * 0.7
    return (x * 0.5 + thump) * env(len(t), 0.004, min(0.35, d * 0.4))


@lru_cache(None)
def pad(notes, d, cut, a=0.6, r=1.0):
    """Wide, slow strings."""
    out = np.zeros((int(d * SR), 2))
    for j, m in enumerate(notes):
        for k, c in enumerate((-11, -5, 4, 10)):
            s = saw(hz(m), d, c, (j * 0.37 + k * 0.23) % 1)
            s = s * (1 + 0.12 * np.sin(2 * np.pi * (0.21 + 0.05 * k) * tt(d) + j + k))
            p = (-0.8, 0.5, -0.4, 0.8)[k]
            out[:, 0] += s * (1 - p) / 2
            out[:, 1] += s * (1 + p) / 2
    out = lp(out, cut) / (2.2 * len(notes) ** 0.6)
    return out * env(len(out), a, r)[:, None]


@lru_cache(None)
def choir(notes, d, a=0.5, r=1.0):
    """Voices on "ah", from saws through three formants."""
    out = np.zeros((int(d * SR), 2))
    t = tt(d)
    for j, m in enumerate(notes):
        for k, c in enumerate((-9, 0, 8)):
            vib = np.cumsum(1 + 0.004 * np.sin(2 * np.pi * (5.1 + 0.3 * k) * t + j * 2 + k)) / SR
            f = hz(m) * 2 ** (c / 1200)
            tb = saw_table(max(1, min(40, int(6000 / f))))
            s = np.interp(((vib * f + 0.31 * k + 0.17 * j) % 1) * 2048, np.arange(2049), np.append(tb, tb[0]))
            p = (-0.7, 0.0, 0.7)[k]
            out[:, 0] += s * (1 - p) / 2
            out[:, 1] += s * (1 + p) / 2
    v = bp(out, 600, 950) * 1.5 + bp(out, 1050, 1400) * 0.9 + bp(out, 2500, 3200) * 0.35 + lp(out, 350) * 0.35
    v += bp(rng.standard_normal(out.shape), 2000, 6000) * 0.012
    return v / len(notes) ** 0.6 * env(len(out), a, r)[:, None]


@lru_cache(None)
def pluck(m, d=0.5, cut=2600):
    t = tt(d)
    x = saw(hz(m), d, 4) + saw(hz(m), d, -5, 0.4)
    a, b = lp(x, cut), lp(x, 500)
    e = np.exp(-t * 11)
    return (a * e + b * (1 - e)) * np.exp(-t * 6.5) * env(len(t), 0.002, 0.05) * 0.6


@lru_cache(None)
def pizz(m, d=0.35):
    f, t = hz(m), tt(d)
    x = sum(np.sin(2 * np.pi * f * h * t) * np.exp(-t * (10 + 7 * h)) / h for h in range(1, 6))
    return (x + lp(rng.standard_normal(len(t)), 1500) * np.exp(-t * 90) * 0.4) * env(len(t), 0.002, 0.05) * 0.7


@lru_cache(None)
def bell(m, d=2.2, ratio=3.01, depth=2.2):
    """Crystal."""
    f, t = hz(m), tt(d)
    mod = np.sin(2 * np.pi * f * ratio * t) * depth * np.exp(-t * 5)
    return (np.sin(2 * np.pi * f * t + mod) * np.exp(-t * 2.4) + 0.3 * np.sin(2 * np.pi * f * 2.004 * t) * np.exp(-t * 3.4)) * env(len(t), 0.002, 0.3) * 0.5


@lru_cache(None)
def lead(m, d):
    t = tt(d)
    f = hz(m)
    vib = np.cumsum(1 + 0.006 * np.sin(2 * np.pi * 5.4 * t) * np.clip((t - 0.18) / 0.3, 0, 1)) / SR
    x = np.zeros_like(t)
    tb = saw_table(max(1, min(40, int(9000 / f))))
    for c, p in ((0, 0), (7, 0.3), (-7, 0.6)):
        x += np.interp(((vib * f * 2 ** (c / 1200) + p) % 1) * 2048, np.arange(2049), np.append(tb, tb[0]))
    return lp(x, 3400) * env(len(t), 0.02, min(0.15, d * 0.4)) * 0.3


@lru_cache(None)
def bass(m, d, cut=420):
    t = tt(d)
    f = hz(m)
    return (np.sin(2 * np.pi * f * t) * 0.8 + lp(saw(f, d), cut) * 0.5) * env(len(t), 0.006, 0.05) * 0.8


@lru_cache(None)
def kick(big=0.0):
    t = tt(0.42 + big)
    ph = 2 * np.pi * np.cumsum(46 + 120 * np.exp(-t * 34)) / SR
    return np.tanh(1.7 * np.sin(ph) * np.exp(-t * (8.5 - 5 * big))) * 0.9 + hp(rng.standard_normal(len(t)), 2500) * np.exp(-t * 190) * 0.14


@lru_cache(None)
def clap():
    t = tt(0.3)
    n = bp(rng.standard_normal(len(t)), 900, 5200)
    e = sum(np.exp(-np.clip(t - o, 0, None) * 85) * (t >= o) for o in (0, 0.011, 0.022)) * 0.5 + np.exp(-t * 19) * 0.45
    return n * e * 0.5


@lru_cache(None)
def hat(d=0.05):
    t = tt(d * 5)
    return hp(rng.standard_normal(len(t)), 7500) * np.exp(-t / d * 1.6) * 0.22


@lru_cache(None)
def timp(m, d=1.7):
    t, f = tt(d), hz(m)
    ph = 2 * np.pi * np.cumsum(f * (1 + 0.25 * np.exp(-t * 40))) / SR
    return (np.sin(ph) + 0.4 * np.sin(ph * 1.5) * np.exp(-t * 4) + 0.25 * np.sin(ph * 1.99) * np.exp(-t * 6)) * np.exp(-t * 2.8) + lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 45) * 0.6


def boom(d=3.0):
    t = tt(d)
    ph = 2 * np.pi * np.cumsum(31 + 60 * np.exp(-t * 7)) / SR
    return np.tanh(np.sin(ph) * np.exp(-t * 1.5) * 1.9) + lp(rng.standard_normal(len(t)), 260) * np.exp(-t * 3) * 1.4


def sweep(d, lo, hi, up=True):
    """Filtered noise that rises or falls, in blocks."""
    n = int(d * SR)
    x = rng.standard_normal((n, 2))
    out = np.zeros_like(x)
    size = 2400
    w = np.hanning(size * 2)[:, None]
    for i in range(0, n - size * 2, size):
        k = i / n
        k = k if up else 1 - k
        c = lo * (hi / lo) ** k
        out[i:i + size * 2] += bp(x[i:i + size * 2], c * 0.65, min(c * 1.6, 20000), 1) * w
    e = np.linspace(0, 1, n) ** 2.2 if up else np.linspace(1, 0, n) ** 1.8
    return out * e[:, None]


def crash(d=2.6):
    t = tt(d)
    return hp(rng.standard_normal((len(t), 2)), 3800) * (np.exp(-t * 2.3) * 0.32)[:, None]


# ── The score ──────────────────────────────────────────────────────────────

def ch(*names):
    return tuple(note(n) for n in names)


def bars(a, b):
    """Bar start times from one time to another."""
    t = a
    while t < b - 0.01:
        yield t
        t += BAR


# One: ink. A felt piano that keeps adding to its list.
A1 = [ch('D3', 'A3', 'F4'), ch('Bb2', 'F3', 'D4'), ch('G2', 'D3', 'Bb3'), ch('A2', 'E3', 'C#4')]
for i, t in enumerate(bars(0, 19.2)):
    c = A1[i % 4]
    put(piano(c[0] - 0, 3.2), t, 0.34, -0.2, 0.35)
    top = [c[1], c[2], c[2] + 12, c[1] + 12]
    steps = 4 if i < 2 else 8
    for s in range(steps):
        if i == 0 and s == 0:
            continue
        put(piano(top[s % 4], 1.6), t + s * BAR / steps + rng.uniform(-0.006, 0.006), 0.17 + 0.05 * (s % 2 == 0), 0.25, 0.4)
    if i >= 4:
        for s in range(8):  # the clock of planning by hand
            put(pizz(note('D5') if s % 2 else note('A4')), t + s * BAR / 8, 0.09, 0.4, 0.2)
for t in np.arange(CUE['planner'], CUE['topple'] - 0.1, BEAT):
    put(hat(0.02), t, 0.3, 0.1, 0.1)
put(piano(note('D2'), 5.0), CUE['rubble'], 0.4, 0, 0.6)
put(piano(note('A3'), 4.0), CUE['rubble'] + 1.2, 0.16, 0.2, 0.6)
put(piano(note('E4'), 4.0), CUE['rubble'] + 2.4, 0.16, -0.2, 0.6)
# The laptop. He puts his head down on it, and something in there answers.
put(pad(ch('D3', 'A3', 'E4', 'B4'), CUE['tear'] - CUE['bang'] + 0.1, 1100, 1.4, 0.1), CUE['bang'], 0.42, 0, 0.5)
for i, n in enumerate(('B4', 'E5', 'F#5', 'B5', 'E6', 'F#6', 'B6')):
    put(bell(note(n)), CUE['crack'] + 0.05 + i * 0.16, 0.12 + 0.02 * i, -0.5 + i * 0.16, 0.7)

# Two: through. Everything rises into the first big chord.
put(sweep(CUE['vista'] - CUE['tear'], 180, 9000), CUE['tear'], 0.62, 0, 0.3)
for i in range(32):
    k = i / 32
    put(kick(), CUE['tear'] + (CUE['vista'] - CUE['tear']) * (1 - (1 - k) ** 1.7) * 0.985, 0.16 + 0.3 * k, 0, 0.1)
for i, t in enumerate(np.arange(CUE['tear'], CUE['vista'] - 0.05, BEAT / 4)):
    n = ch('B3', 'D4', 'F#4', 'A4', 'B4', 'D5', 'F#5', 'A5')[(i * 3) % 8] + (12 if i > 16 else 0)
    put(pluck(n, 0.4, 1200 + i * 130), t, 0.13 + i * 0.004, np.sin(i) * 0.7, 0.3)
put(pad(ch('B2', 'F#3', 'B3', 'D4', 'A4'), CUE['vista'] - CUE['tear'], 2600, 2.6, 0.05), CUE['tear'], 0.5, 0, 0.3)

THEME = [('F#5', 0, 1.5), ('E5', 1.5, 0.5), ('D5', 2, 1), ('A5', 3, 1), ('B5', 4, 2.5), ('A5', 6.5, 0.5), ('F#5', 7, 1),
         ('E5', 8, 1.5), ('F#5', 9.5, 0.5), ('D5', 10, 1), ('B4', 11, 1), ('C#5', 12, 1.5), ('D5', 13.5, 0.5), ('E5', 14, 2)]
AWE = [ch('G2', 'D3', 'B3', 'D4', 'F#4'), ch('D2', 'A3', 'D4', 'F#4', 'A4'), ch('B1', 'F#3', 'B3', 'D4', 'A4'), ch('A1', 'E3', 'A3', 'C#4', 'E4')]
put(boom(), CUE['vista'], 0.6, 0, 0.4)
put(crash(3.5), CUE['vista'], 0.55, 0, 0.3)
for i, t in enumerate(bars(CUE['vista'], 40.7)):
    c = AWE[i % 4]
    g = 1 if i < 2 else 0.62
    put(pad(c, BAR + 0.8, 3000 if i < 2 else 1500, 0.1, 0.8), t, 0.52 * g, 0, 0.45)
    put(choir(c[2:], BAR + 0.8, 0.15, 0.8), t, 0.75 * g, 0, 0.6)
    put(bass(c[0] + (12 if c[0] < 30 else 0), BAR), t, 0.3 * g, 0, 0.05)
    if i < 3:
        put(timp(c[0] + 12), t, 0.36, 0, 0.4)
    for s in range(8):
        put(bell(c[1 + (s * 2) % 4] + 24, 1.4), t + s * BAR / 8, 0.07, np.sin(s * 2) * 0.8, 0.7)
for n, b, d in THEME[:7]:
    put(lead(note(n), d * BEAT), CUE['vista'] + b * BEAT, 0.42, 0.1, 0.55)

# Three: one more thing, and one more thing. A comic pizzicato that stops being funny.
T3 = [ch('B2', 'F#3', 'B3', 'D4'), ch('G2', 'D3', 'B3', 'D4'), ch('E2', 'E3', 'G3', 'B3'), ch('F#2', 'C#3', 'A#3', 'E4')]
start3 = 40.8
for i, t in enumerate(bars(start3, 64.7)):
    c = T3[i % 4]
    lift = 0 if i < 7 else (i - 6)
    k = i / 10
    put(pizz(c[0] + lift, 0.5), t, 1.05, 0, 0.25)
    put(pizz(c[0] + 7 + lift, 0.5), t + 2 * BEAT, 0.8, 0, 0.25)
    steps = 8 if i < 4 else 16
    for s in range(steps):
        if i < 2 and s % 2 == 0:
            continue
        put(pizz(c[1 + (s * (3 if i > 5 else 1)) % 3] + 12 + lift, 0.25), t + s * BAR / steps, 0.32 + 0.1 * k, 0.5 * np.sin(s * 1.7), 0.25)
    if i >= 3:
        for s in range(4):
            put(kick(), t + s * BEAT, 0.16 + 0.05 * (i - 3), 0, 0.05)
    if i >= 5:
        for s in range(8):
            put(hat(), t + s * BEAT / 2 + BEAT / 4, 0.5, 0.2, 0.05)
    if i >= 6:
        put(pad(tuple(n + 12 + lift for n in c[1:]), BAR + 0.1, 1200 + 700 * (i - 6), 0.05, 0.1), t, 0.2 + 0.09 * (i - 6), 0, 0.3)
put(sweep(5.4, 240, 8000), CUE['buried'] - 5.4, 0.5, 0, 0.2)
# Quiet. A heart.
for i, t in enumerate(np.arange(CUE['buried'] + 0.15, CUE['door'] - 0.2, 1.0)):
    put(kick(), t, 0.42, 0, 0.3)
    put(kick(), t + 0.26, 0.26, 0, 0.3)
put(pad(ch('B1', 'F#2'), 3.4, 260, 0.3, 0.8), CUE['buried'], 0.6, 0, 0.3)

# Four: a little door, and the colour coming out of it.
for i, n in enumerate(('D5', 'A5', 'F#5', 'B5')):
    put(bell(note(n)), CUE['door'] + 0.35 + i * BEAT, 0.12, -0.4 + i * 0.25, 0.8)
put(pad(ch('B2', 'F#3', 'A3', 'D4'), 2.6, 700, 0.6, 0.4), CUE['door'], 0.34, 0, 0.5)
put(boom(), CUE['open'], 0.3, 0, 0.5)
put(pad(ch('G2', 'D3', 'A3', 'B3', 'F#4'), 2.6, 1900, 0.5, 0.5), CUE['open'], 0.5, 0, 0.5)
put(pad(ch('A2', 'E3', 'A3', 'D4', 'E4'), 1.9, 3000, 0.3, 0.1), CUE['open'] + 2.4, 0.56, 0, 0.5)
put(choir(ch('D4', 'F#4', 'A4'), 4.2, 2.2, 0.2), CUE['open'], 0.5, 0, 0.6)
for i, n in enumerate(('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'E6', 'F#6', 'A6', 'B6')):
    put(bell(note(n)), CUE['open'] + 0.15 + i * 0.36, 0.08 + 0.008 * i, -0.6 + i * 0.13, 0.7)
put(sweep(2.4, 300, 8000), CUE['room'] - 2.42, 0.45, 0, 0.3)

# Five: the guild. Somebody in the corner has a lute.
ROOM = [ch('D2', 'A3', 'D4', 'F#4', 'A4'), ch('G2', 'B3', 'D4', 'G4', 'B4'), ch('B1', 'B3', 'D4', 'F#4', 'A4'), ch('A2', 'A3', 'C#4', 'E4', 'A4'), ch('G2', 'B3', 'D4', 'F#4', 'A4')]
TUNE = [('D5', 0, 0.75), ('E5', 0.75, 0.25), ('F#5', 1, 0.5), ('A5', 1.5, 0.5), ('B5', 2, 1), ('A5', 3, 0.5), ('F#5', 3.5, 0.5),
        ('G5', 4, 0.75), ('F#5', 4.75, 0.25), ('E5', 5, 0.5), ('D5', 5.5, 0.5), ('E5', 6, 1.5), ('A4', 7.5, 0.5)]
put(boom(), CUE['room'], 0.5, 0, 0.4)
put(crash(3.5), CUE['room'], 0.42, 0, 0.3)
put(choir(ROOM[0][1:], 3.0, 0.1, 1.2), CUE['room'], 0.85, 0, 0.6)
for i, t in enumerate(bars(CUE['room'], CUE['touch'])):
    c = ROOM[i % 5]
    g = 1 if i == 0 else 0.6
    put(pad(c, BAR + 0.3, 2400 if i == 0 else 1000, 0.06, 0.4), t, 0.42 * g, 0, 0.4)
    for b in (0, 2):
        put(timp(c[0] + 12), t + b * BEAT, 0.26 * g, 0, 0.3)
    for s in range(8):
        put(pizz(c[1 + (0, 2, 1, 3, 2, 1, 3, 2)[s]] + 12, 0.4), t + s * BEAT / 2, (0.36 if s % 2 == 0 else 0.22) * (0.7 + 0.3 * g), -0.35, 0.3)
        if s % 2:
            put(hat(0.03), t + s * BEAT / 2, 0.3, 0.3, 0.1)
for rep in range(2):
    for n, b, d in TUNE:
        put(pluck(note(n), 0.7, 3600), CUE['room'] + (rep * 8 + b) * BEAT, 0.34 if rep == 0 else 0.2, 0.3, 0.4)
# Into the crystal.
put(pad(ch('A2', 'E3', 'B3', 'D4', 'E4'), CUE['ball'] - CUE['touch'], 2600, 1.6, 0.05), CUE['touch'], 0.5, 0, 0.5)
put(sweep(2.4, 240, 10000), CUE['ball'] - 2.42, 0.55, 0, 0.3)

# Six: inside. The big chord again, then a floor for the voices to stand on.
put(boom(), CUE['ball'], 0.55, 0, 0.4)
put(crash(3.5), CUE['ball'], 0.45, 0, 0.3)
for i, t in enumerate(bars(CUE['ball'], CUE['graph'])):
    c = AWE[i % 4]
    g = 1 if i < 1 else 0.5
    put(pad(c, BAR + 0.7, 2800 if i < 1 else 1100, 0.1, 0.7), t, 0.46 * g, 0, 0.45)
    if i < 2:
        put(choir(c[2:], BAR + 0.7, 0.15, 0.8), t, 0.7 * g, 0, 0.6)
    for s in range(8):
        put(bell(c[1 + (s * 3) % 4] + 24, 1.4), t + s * BEAT / 2, 0.05, np.sin(s * 2) * 0.8, 0.7)
    if i > 1:
        put(bass(c[0] + 12, BAR * 0.9), t, 0.2, 0, 0.05)
# Out among them: a note for each, going up.
GR = [ch('B1', 'F#3', 'B3', 'D4', 'F#4'), ch('G2', 'G3', 'B3', 'D4', 'A4'), ch('D2', 'F#3', 'A3', 'D4', 'E4'), ch('A2', 'E3', 'A3', 'C#4', 'E4')]
for i, t in enumerate(bars(CUE['graph'], CUE['engine'])):
    c = GR[i % 4]
    put(pad(c, BAR + 0.3, 1200 + 700 * i, 0.1, 0.3), t, 0.34 + 0.04 * i, 0, 0.45)
    put(bass(c[0] + 12, BAR * 0.9), t, 0.24, 0, 0.05)
    for s in range(16):
        put(pluck(c[1 + (s * 3) % 4] + 12 * (1 + (s % 8 > 5)), 0.4, 1200 + 500 * i), t + s * BEAT / 4, 0.08 + 0.02 * i, 0.7 * np.sin(s * 1.3), 0.4)
    if i > 1:
        for s in range(4):
            put(kick(), t + s * BEAT, 0.2 + 0.08 * (i - 2), 0, 0.05)
for i, n in enumerate(('D5', 'E5', 'F#5', 'A5', 'B5', 'D6', 'F#6')):
    put(bell(note(n), 2.6), CUE['graph'] + 1.5 + i * 0.9, 0.3, -0.5 + i * 0.16, 0.6)
put(sweep(1.6, 300, 9000), CUE['engine'] - 1.62, 0.45, 0, 0.3)

# The machine, and then the planning. Light on its feet, so the voice sits on top.
G6 = [ch('D2', 'D4', 'F#4', 'A4', 'E5'), ch('B1', 'D4', 'F#4', 'B4', 'C#5'), ch('G2', 'D4', 'G4', 'B4', 'F#5'), ch('A2', 'E4', 'A4', 'B4', 'E5')]
put(boom(2.0), CUE['engine'], 0.4, 0, 0.3)
for i, t in enumerate(bars(CUE['engine'], CUE['first'])):
    c = G6[i % 4]
    full = 1 if i < 2 else min(0.95, 0.55 + i * 0.05)
    b = c[0] + 12
    for s, o in ((0, 0), (0.75, 0), (1.5, 12), (2, 0), (2.75, 7), (3.5, 12)):
        if t + s * BEAT < CUE['first'] - 0.05:
            put(bass(b + o, 0.26, 700), t + s * BEAT, 0.26 * full, 0, 0.05)
    for s in range(8):
        tm = t + s * BEAT / 2
        if tm >= CUE['first'] - 0.05:
            break
        put(pluck(c[1 + (s * 3) % 4] + (12 if s in (3, 6) else 0), 0.45), tm, 0.15 * full, 0.6 * np.sin(s * 2.1), 0.35)
        put(hat(0.03 if s % 2 == 0 else 0.07), tm, 0.45 * full, 0.25, 0.08)
        if s in (0, 5):
            put(kick(), tm, 0.42 * full, 0, 0.04)
        if s in (2, 6) and i > 0:
            put(clap(), tm, 0.3 * full, -0.1, 0.2)
    put(pad(c[1:], min(BAR, CUE['first'] - t) + 0.2, 900, 0.1, 0.3), t, 0.16, 0, 0.3)
# The one you keep putting off: nearly nothing, then a breath in.
put(pad(ch('B2', 'F#3', 'A3', 'D4', 'E4'), 3.4, 1000, 0.5, 0.8), CUE['first'], 0.42, 0, 0.5)
put(pad(ch('A2', 'E3', 'A3', 'B3', 'E4'), 3.0, 1900, 0.7, 0.05), CUE['first'] + 3.0, 0.46, 0, 0.5)
for i, n in enumerate(('F#5', 'E5', 'D5', 'A5')):
    put(piano(note(n), 2.6, 0.6), CUE['first'] + i * 1.2, 0.2, 0.1, 0.6)
put(sweep(2.4, 260, 11000), CUE['start'] - 2.45, 0.62, 0, 0.3)
for i in range(16):
    k = i / 16
    put(clap(), CUE['start'] - 1.2 + 1.2 * k, 0.1 + 0.22 * k, 0, 0.15)

# Seven: go.
DROP = [ch('D2', 'A3', 'D4', 'F#4', 'A4'), ch('B1', 'B3', 'D4', 'F#4', 'A4'), ch('G1', 'B3', 'D4', 'G4', 'B4'), ch('A1', 'A3', 'C#4', 'E4', 'B4')]


def go(t0, t1, first=0, power=1.0):
    for i, t in enumerate(bars(t0, t1)):
        c = DROP[(i + first) % 4]
        stop = min(BAR, t1 - t)
        for s in range(4):
            if s * BEAT < stop - 0.01:
                put(kick(), t + s * BEAT, 0.72 * power, 0, 0.03)
                put(hat(0.09), t + s * BEAT + BEAT / 2, 0.75 * power, 0.2, 0.06)
            if s % 2 and s * BEAT < stop - 0.01:
                put(clap(), t + s * BEAT, 0.62 * power, 0, 0.22)
        for s in range(16):
            if s * BEAT / 4 >= stop - 0.01:
                break
            tm = t + s * BEAT / 4
            put(hat(0.02), tm, 0.3 * power, -0.3, 0.03)
            put(pluck(c[1 + (s * 3) % 4] + 12 * (1 + (s % 8 == 5)), 0.35, 4200), tm, 0.15 * power, 0.75 * np.sin(s * 1.3), 0.3)
            if s % 4:
                put(bass(c[0] + 12, 0.14, 900), tm, 0.34 * power, 0, 0.0)
        for o, d in ((0, 0.7), (0.75, 0.7), (1.5, 0.45), (2.5, 0.45), (3, 0.9)):
            if o * BEAT < stop - 0.01:
                put(pad(c[1:], min(d * BEAT + 0.1, stop - o * BEAT + 0.05), 5200, 0.01, 0.08), t + o * BEAT, 0.52 * power, 0, 0.22)


put(boom(2.0), CUE['start'], 0.42, 0, 0.3)
put(crash(3), CUE['start'], 0.6, 0, 0.2)
go(CUE['start'], CUE['late'])
for n, b, d in THEME:
    if CUE['start'] + b * BEAT < CUE['late'] - 0.05:
        put(lead(note(n), d * BEAT), CUE['start'] + b * BEAT, 0.52, -0.05, 0.4)

# Eight: the meeting that would not end.
for i, t in enumerate(np.arange(CUE['late'], CUE['replan'] - 1.5, BEAT / 2)):
    put(pizz(ch('D3', 'Eb3', 'D3', 'F3', 'E3', 'Eb3', 'E3', 'F3', 'F#3', 'G3')[i % 10] + (i // 10) * 2, 0.4), t, 0.4 - 0.012 * i, 0, 0.3)
put(pad(ch('D2', 'A2', 'Eb3'), 4.6, 480, 1.4, 0.8), CUE['late'] + 0.8, 0.5, 0, 0.3)
put(sweep(1.4, 300, 9000), CUE['replan'] - 1.42, 0.55, 0, 0.3)

# Nine: again, and it was easy.
put(boom(1.8), CUE['replan'], 0.42, 0, 0.3)
put(crash(3), CUE['replan'], 0.55, 0, 0.2)
go(CUE['replan'], CUE['replan'] + BAR, 0, 0.85)
go(CUE['replan'] + BAR, CUE['desk'] - 0.6, 1, 0.42)
for n, b, d in THEME[:4]:
    put(lead(note(n), d * BEAT), CUE['replan'] + b * BEAT, 0.4, 0, 0.4)

# Ten: his desk, the same piano, and this time it knows where it is going.
HOME = [ch('G2', 'D3', 'B3', 'D4', 'A4'), ch('D3', 'A3', 'D4', 'F#4', 'A4'), ch('G2', 'D3', 'B3', 'D4', 'F#4'), ch('B2', 'F#3', 'B3', 'D4', 'A4'), ch('A2', 'E3', 'A3', 'C#4', 'E4')]
for i, t in enumerate(bars(CUE['desk'], CUE['title'])):
    c = HOME[i]
    put(pad(c, BAR + 0.3, 700 + 380 * i, 0.3, 0.4), t, 0.24 + 0.05 * i, 0, 0.4)
    put(piano(c[0], 3.0), t, 0.3, -0.2, 0.4)
    for s in range(1, 8):
        put(piano(c[1 + (s * 3) % 4] + 12, 1.6, 0.6), t + s * BEAT / 2, 0.15 + 0.02 * (s % 2 == 0), 0.25, 0.4)
    if i > 1:
        for s in range(8):
            put(pluck(c[1 + (s * 3) % 4] + 12, 0.45, 1400 + 500 * i), t + s * BEAT / 2, 0.05 + 0.03 * (i - 1), np.sin(s) * 0.6, 0.4)
    if i > 2:
        for s in range(4):
            put(kick(), t + s * BEAT, 0.24 + 0.08 * (i - 3), 0, 0.05)
put(sweep(2.4, 260, 11000), CUE['title'] - 2.44, 0.55, 0, 0.3)

# Eleven: the name.
put(boom(4.0), CUE['title'], 0.62, 0, 0.4)
put(crash(4), CUE['title'], 0.62, 0, 0.3)
END = [(CUE['title'], 2.6, DROP[0]), (CUE['title'] + BAR, 2.6, DROP[2]), (CUE['title'] + 2 * BAR, 3.6, ch('D2', 'A3', 'D4', 'F#4', 'E5'))]
for i, (t, d, c) in enumerate(END):
    put(choir(c[1:], d, 0.06, 0.9 if i < 2 else 2.8), t, (1.0, 0.66, 0.55)[i], 0, 0.6)
    put(pad(c, d, (4200, 2600, 1700)[i], 0.03, 0.8 if i < 2 else 3.0), t, (0.55, 0.42, 0.36)[i], 0, 0.45)
    put(timp(c[0] + 12), t, (0.5, 0.36, 0.3)[i], 0, 0.4)
    for s in range(8 if i < 2 else 4):
        put(bell(c[1 + (s * 3) % 4] + 24, 1.6), t + s * BEAT / 2, 0.08, np.cos(s * 1.4) * 0.8, 0.7)
for n, b, d in THEME[:7]:
    put(lead(note(n), d * BEAT), CUE['title'] + b * BEAT, 0.5 if b < 4 else 0.34, 0, 0.55)


# ── Sounds of things ───────────────────────────────────────────────────────

def f_put(sig, at, gain=1.0, pan=0.0, send=0.15):
    put(sig, at, gain, pan, send, True)


def pop(m, d=0.12):
    t = tt(d)
    ph = 2 * np.pi * np.cumsum(hz(m) * (1 + 0.9 * np.clip(t / 0.05, 0, 1))) / SR
    return np.sin(ph) * np.exp(-t * 34) * env(len(t), 0.002, 0.02)


def thud(d=0.2, f=95):
    t = tt(d)
    return np.sin(2 * np.pi * np.cumsum(f * (1 + np.exp(-t * 50))) / SR) * np.exp(-t * 20) + lp(rng.standard_normal(len(t)), 900) * np.exp(-t * 60) * 0.7


def scratch(d=0.11):
    t = tt(d)
    return bp(rng.standard_normal(len(t)), 2200, 6500) * env(len(t), 0.015, 0.05) * (0.7 + 0.3 * np.sin(2 * np.pi * 44 * t)) * 0.4


def snap(m=76):
    t = tt(0.3)
    x = np.sin(2 * np.pi * hz(m) * t) * np.exp(-t * 20) + np.sin(2 * np.pi * hz(m + 7) * np.clip(t - 0.05, 0, None)) * np.exp(-np.clip(t - 0.05, 0, None) * 18) * (t > 0.05)
    return x * 0.4 + hp(rng.standard_normal(len(t)), 3000) * np.exp(-t * 160) * 0.4 + thud(0.3, 150) * 0.3


def stamp():
    t = tt(0.5)
    x = thud(0.5, 70) * 1.5
    x += bp(rng.standard_normal(len(t)), 300, 2400) * np.exp(-t * 32) * 0.9
    return np.tanh(x * 1.3)


def coin(ms=(83, 88, 95)):
    out = np.zeros(int(1.6 * SR))
    for i, m in enumerate(ms):
        b = bell(m, 1.2, 2.0, 1.0)
        k = int(i * 0.075 * SR)
        out[k:k + len(b)] += b
    return out


def glass(d=1.6, n=60):
    out = np.zeros((int(d * SR), 2))
    for i in range(n):
        at = rng.exponential(0.16) if i else 0
        if at > d - 0.3:
            continue
        t = tt(0.28)
        f = rng.uniform(1700, 7500)
        s = np.sin(2 * np.pi * f * t) * np.exp(-t * rng.uniform(12, 40)) * rng.uniform(0.1, 0.35)
        k = int(at * SR)
        p = rng.uniform(0, 1)
        out[k:k + len(s), 0] += s * p
        out[k:k + len(s), 1] += s * (1 - p)
    out += hp(rng.standard_normal(out.shape), 3000) * (np.exp(-tt(d) * 9) * 0.35)[:, None]
    return out


def whoosh(d=0.45, lo=400, hi=3800):
    n = int(d * SR)
    x = bp(rng.standard_normal((n, 2)), lo, hi, 1)
    return x * (np.sin(np.linspace(0, np.pi, n)) ** 2)[:, None] * 0.5


# Ink.
for t in np.arange(1.9, 4.9, 0.17):
    f_put(scratch(), t + rng.uniform(-0.03, 0.03), 0.22, 0.1, 0.05)
for t in 5.2 + 4.0 * (np.arange(26) / 26) ** 0.6:
    f_put(scratch(0.06), t, 0.17, rng.uniform(-0.3, 0.3), 0.05)
f_put(whoosh(0.6), CUE['planner'] - 0.3, 0.5)
for i in range(9):
    f_put(thud(), CUE['planner'] + 1.0 + i * 0.62, 0.3, 0.3, 0.1)
f_put(sweep(1.0, 900, 200, True), CUE['topple'] - 0.9, 0.2)
for i in range(14):
    f_put(thud(0.25, 60 + rng.uniform(0, 80)), CUE['topple'] + 0.45 + abs(rng.normal(0, 0.28)), 0.42, rng.uniform(-0.5, 0.7), 0.2)
# His head, on the laptop. Twice.
for at, g in ((CUE['bang'], 0.9), (CUE['crack'], 1.1)):
    f_put(thud(0.35, 70), at, g, 0, 0.3)
    f_put(bp(rng.standard_normal(int(0.2 * SR)), 900, 3800) * np.exp(-tt(0.2) * 45), at, 0.5 * g, 0.1, 0.2)
f_put(glass(1.0, 26), CUE['crack'], 0.4, 0, 0.4)
# The tear.
t = tt(1.3)
rip = bp(rng.standard_normal((len(t), 2)), 700, 7000) * (np.exp(-((t * 9) % 1) * 5) * np.exp(-t * 1.4) * 0.9)[:, None]
f_put(rip, CUE['tear'] - 0.12, 0.6, 0, 0.4)
f_put(glass(1.8, 70), CUE['tear'], 0.6, 0, 0.5)
f_put(whoosh(1.4, 200, 2500), CUE['vista'] - 1.0, 0.9)
# It holds him a moment, pulling: a low throb. Then the stool goes over, and he is in.
t = tt(CUE['through'] - CUE['tear'] + 0.3)
f_put(np.sin(2 * np.pi * np.cumsum(48 + 26 * (t / t[-1]) ** 2) / SR) * (0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(7 + 9 * t) / SR)) * env(len(t), 0.05, 0.25), CUE['tear'], 0.4, 0, 0.2)
f_put(thud(0.25, 130), CUE['tear'] + 0.42, 0.5, 0.2, 0.2)
f_put(thud(0.16, 170), CUE['tear'] + 0.62, 0.25, 0.25, 0.2)
f_put(sweep(0.72, 260, 5200), CUE['pull'], 0.9, 0, 0.3)
t = tt(0.75)
f_put(np.sin(2 * np.pi * np.cumsum(620 * np.exp(-t * 3.2) + 60) / SR) * env(len(t), 0.02, 0.3), CUE['pull'] + 0.12, 0.2, 0, 0.5)
for i in range(9):
    f_put(whoosh(0.22, 900, 6000), CUE['tear'] + 0.35 + i * 0.12, 0.2, 0.8 * np.sin(i * 2.2))
f_put(whoosh(0.9, 250, 4000), CUE['through'] - 0.5, 0.9, 0, 0.3)
# Wind on the ledge.
w = bp(rng.standard_normal((int(9.5 * SR), 2)), 250, 900, 1) * env(int(9.5 * SR), 1.5, 2)[:, None]
f_put(w * (0.6 + 0.4 * np.sin(2 * np.pi * 0.19 * tt(9.5)))[:, None], CUE['vista'], 0.13)
# One bubble at a time, then all of them.
for i, k in enumerate(('b2', 'b3', 'b4', 'b5', 'c1', 'c2', 'c3', 'c4', 'c5', 'c6')):
    f_put(pop(66 + i), AT[k] - 0.03, 0.5, 0.5 * (-1) ** (i + 1), 0.25)
f_put(pop(64), AT['b1'], 0.45)
for i in range(52):
    at = CUE['pile'] + 0.9 + (CUE['buried'] - CUE['pile'] - 1.1) * (i / 52) ** 0.55
    f_put(pop(62 + i * 0.45, 0.09), at, 0.2 + 0.003 * i, 0.8 * np.sin(i * 2.4), 0.15)
t = tt(0.5)
for at in (52.7, 53.0, 53.35, CUE['title'] + 1.9):
    sq = np.sin(2 * np.pi * np.cumsum(180 + 240 * np.abs(np.sin(2 * np.pi * 2.4 * t))) / SR) * np.exp(-t * 7) * env(len(t), 0.01, 0.1)
    f_put(sq, at, 0.13, 0.4 * np.sin(at * 9))
for at in (47.62, 48.42):
    f_put(thud(0.2, 110), at, 0.4, 0, 0.2)
f_put(pop(57, 0.3), AT['b6'] - 0.05, 0.4, 0, 0.5)
f_put(whoosh(0.9, 300, 5000), CUE['door'] - 0.15, 0.9, 0, 0.4)
for i in range(18):
    f_put(pop(84 - i, 0.08), CUE['door'] + i * 0.035, 0.14, 0.7 * np.sin(i * 3), 0.3)
f_put(pop(60, 0.3), CUE['door'] + 0.3, 0.45, 0.2, 0.5)
# A door that has not been opened in a while.
t = tt(0.9)
f_put(np.sin(2 * np.pi * np.cumsum(150 + 90 * t + 26 * np.sin(2 * np.pi * 13 * t)) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 31 * t)) * env(len(t), 0.05, 0.4), CUE['open'], 0.1, 0.2, 0.4)
f_put(thud(0.2, 160), CUE['open'] - 0.04, 0.5, 0.2, 0.3)
for t0 in np.arange(CUE['open'] + 1.1, CUE['room'] - 0.5, 0.42):
    f_put(thud(0.12, 120), t0, 0.16, -0.1, 0.4)
for t0 in np.arange(CUE['room'] + 0.3, CUE['room'] + 2.9, 0.42):
    f_put(thud(0.12, 140), t0, 0.2, -0.2, 0.2)
# The guild going about its evening: gears, a murmur.
w = bp(rng.standard_normal((int(12 * SR), 2)), 200, 700, 1) * env(int(12 * SR), 0.6, 1.5)[:, None]
f_put(w * (0.6 + 0.4 * np.sin(2 * np.pi * 0.9 * tt(12)) * np.sin(2 * np.pi * 0.37 * tt(12)))[:, None], CUE['room'], 0.07)


def tick(d=0.06, f=2400):
    t = tt(d)
    return (np.sin(2 * np.pi * f * t) * 0.4 + bp(rng.standard_normal(len(t)), 1500, 6000)) * np.exp(-t * 110) * 0.5


for i, t0 in enumerate(np.arange(CUE['room'] + 0.6, CUE['touch'], BEAT / 2)):
    f_put(tick(0.06, 2400 if i % 2 else 1900), t0, 0.16, 0.3, 0.3)
# The wreck on the horizon, still turning.
for i, t0 in enumerate(np.arange(CUE['vista'] + 1.2, 40.6, 2.4)):
    f_put(lp(thud(0.9, 44) + bp(rng.standard_normal(int(0.9 * SR)), 90, 420) * np.exp(-tt(0.9) * 6) * 0.5, 500), t0, 0.3, -0.5 if i % 2 else 0.5, 0.7)
# One quest after another, into the crystal.
for i in range(14):
    at = CUE['touch'] + 0.3 + i * 0.09
    f_put(pop(64 + i * 1.5, 0.1), at, 0.3, -0.5 + i * 0.05, 0.4)
    f_put(whoosh(0.22, 600, 5000), at - 0.18, 0.22, -0.3)
f_put(glass(1.4, 34), CUE['ball'] - 0.1, 0.3, 0, 0.6)
# His quests, taking their places round it.
for i in range(10):
    f_put(pop(69 + (0, 2, 5, 7, 9, 12, 14, 17, 19, 21)[i], 0.1), CUE['ball'] + 0.3 + i * 0.12, 0.26, 0.7 * np.sin(i * 1.9), 0.4)
# Tock flies in.
f_put(whoosh(0.7), CUE['ball'] + 0.45, 0.55, 0.5)
f_put(coin((86, 91)), CUE['ball'] + 0.95, 0.24, 0.4, 0.4)
for i in range(5):
    f_put(whoosh(0.3), CUE['labels'] - 0.25 + i * 0.1, 0.25, 0.1 * i)
for k, off in enumerate((0.35, 1.35, 2.6, 3.6)):
    for i in range(5):
        f_put(snap((69, 72, 76, 81)[k]) if k < 3 else stamp(), AT['t2'] + off + i * 0.09 + (0.12 if k == 3 else 0), (0.24, 0.26, 0.28, 0.32)[k], -0.2 + i * 0.15, 0.25)
f_put(whoosh(0.5), CUE['forward'] - 0.1, 0.5)
f_put(pop(66), AT['b7'], 0.4)
for i in range(3):
    f_put(pop(78 + i * 3), AT['t3'] + 0.1 + i * 0.75, 0.22, 0.2)
f_put(whoosh(0.8, 300, 6000), CUE['graph'] - 0.35, 0.6, 0, 0.4)
# The machine, as it is built (engine.ts): the escapement drops every 0.3 s, the belt
# steps and the hammer falls every 1.2 s, and the hammer falls on the beat.
def ting(f, d=0.22, damp=26):
    """A small piece of steel, struck."""
    t = tt(d)
    return sum(np.sin(2 * np.pi * f * r * t) * np.exp(-t * damp * (1 + k * 0.7)) / (1 + k) for k, r in enumerate((1, 2.76, 5.4))) * 0.4


def press():
    """The hammer: iron on iron, with the frame ringing after it."""
    t = tt(0.9)
    x = thud(0.9, 58) * 1.7 + bp(rng.standard_normal(len(t)), 250, 2600) * np.exp(-t * 38) * 0.9
    ring = sum(np.sin(2 * np.pi * f * t + k) * np.exp(-t * (7 + 3 * k)) / (1 + k) for k, f in enumerate((311, 523, 838, 1370)))
    return np.tanh(x * 1.2) + ring * 0.16


for i, t0 in enumerate(np.arange(CUE['engine'], CUE['board'] - 0.01, 0.3)):
    near = 1 if t0 < CUE['engine'] + 2.39 else 0.5  # close up first, then from across the room
    f_put(tick(0.05, 3100 if i % 2 else 2500), t0, 0.5 * near, -0.3, 0.2)
    f_put(ting(2350 if i % 2 else 1980), t0 + 0.004, 0.2 * near, -0.3, 0.3)
    f_put(tick(0.05, 1500), t0 + 0.15, 0.16 * near, 0.4, 0.2)
f_put(lp(rng.standard_normal((int(7.4 * SR), 2)), 170) * env(int(7.4 * SR), 0.5, 0.4)[:, None], CUE['engine'], 0.16, 0, 0.1)
for i, t0 in enumerate(np.arange(CUE['engine'] + 1.2, CUE['board'] - 0.01, 1.2)):
    k = (0.35, 0.8, 0.8, 0.6, 0.5)[min(i, 4)]
    f_put(press(), t0, k, 0.15, 0.3)
    f_put(hp(rng.standard_normal(int(0.5 * SR)), 3500) * np.exp(-tt(0.5) * 9), t0 + 0.02, 0.1 * k, 0.3, 0.3)  # sparks
    for j in range(3):  # the chain, taking up its slack
        f_put(ting(620 + 90 * j, 0.12, 50), t0 + 0.42 + j * 0.12, 0.3 * k, -0.2 + 0.2 * j, 0.2)
    f_put(thud(0.16, 120), t0 + 0.8, 0.35 * k, -0.1, 0.2)
f_put(sweep(1.0, 5000, 1800, False), CUE['engine'] + 4.9, 0.12, 0.6, 0.3)  # steam
f_put(whoosh(0.6), CUE['board'] - 0.1, 0.6, 0.4)
for i in range(4):
    f_put(pop(72 + i * 2), CUE['board'] + 0.45 + i * 0.12, 0.26, 0.3)
f_put(sweep(1.5, 500, 3500), AT['t6'] + 1.0, 0.18, 0.2)
f_put(coin((79, 86)), AT['t6'] + 2.5, 0.32, 0.2, 0.3)
f_put(stamp(), 124.3, 0.4, 0.3, 0.2)
for i, at in enumerate((125.3, 125.9, 126.5, 129.8, 130.1, 136.9)):
    f_put(whoosh(0.3), at - 0.35, 0.22, 0.3)
    f_put(snap((69, 71, 73, 74, 76, 81)[i]), at, 0.55, 0.3, 0.25)
f_put(hp(rng.standard_normal(int(0.16 * SR)), 2500) * np.exp(-tt(0.16) * 30), CUE['split'] + 1.55, 0.5, 0.3, 0.3)
for i in range(3):
    f_put(pop(68 + 3 * i), CUE['split'] + 1.7 + i * 0.07, 0.3, 0.2 * i)
f_put(whoosh(0.4), AT['t8'] + 4.3, 0.3, 0.5)
f_put(whoosh(0.7, 300, 2500), CUE['first'] - 0.3, 0.6)
for at in (CUE['start'] - 0.05, CUE['replan'] - 0.05):
    f_put(snap(81), at, 0.6)
# Done.
for i, at in enumerate((CUE['start'] + 2.6, CUE['exam'] + 1.75, CUE['book'] + 1.75)):
    f_put(stamp(), at, 0.85, 0.2, 0.25)
    f_put(coin((83 + 2 * i, 88 + 2 * i, 95 + 2 * i)), at + 0.09, 0.36, 0.2, 0.4)
for i in range(6):  # a letter with wings
    f_put(whoosh(0.16, 700, 3000), CUE['start'] + 1.7 + i * 0.15, 0.3 - 0.03 * i, 0.1 * i)
f_put(sweep(1.6, 300, 3000), CUE['exam'], 0.3)
for i, n in enumerate(('B4', 'D5', 'F#5', 'A5', 'B5', 'D6', 'F#6', 'B6')):  # the runes, lighting one after another
    f_put(bell(note(n), 1.4), CUE['exam'] + 0.05 + i * 0.09, 0.13, -0.6 + i * 0.17, 0.6)
for at in (0.35, 0.75, 1.1):  # a book with teeth
    f_put(snap(57), CUE['book'] + at, 0.5, 0.1)
# The meeting runs over. The machine loses its place.
f_put(whoosh(0.5), CUE['late'] - 0.05, 0.5, 0.4)
for i in range(16):
    f_put(tick(0.06, 2300 - i * 70), CUE['late'] + 0.3 + 0.09 * i + 0.014 * i * i, 0.36, 0.2, 0.2)
t = tt(1.7)
f_put(np.sin(2 * np.pi * np.cumsum(170 * np.exp(-t * 1.1) + 34) / SR) * env(len(t), 0.05, 0.9), CUE['late'] + 1.2, 0.22, 0, 0.3)
for i in range(3):
    f_put(thud(0.25, 80), CUE['late'] + 1.7 + i * 0.4, 0.4, 0.3 + 0.1 * i, 0.25)
f_put(pop(57, 0.3), AT['b8'] - 0.05, 0.4, -0.3, 0.3)
f_put(whoosh(0.5), AT['t10'] - 0.5, 0.45, -0.4)
# And back.
for i in range(7):
    f_put(snap(69 + 2 * i), CUE['replan'] + 0.12 + i * 0.075, 0.42, -0.4 + i * 0.13, 0.25)
f_put(coin((86, 90, 93, 98)), CUE['replan'] + 0.7, 0.34, 0, 0.4)
f_put(pop(68), AT['b9'], 0.4)
# Rain on the window. Keys.
f_put(hp(rng.standard_normal((int(12 * SR), 2)), 2500) * env(int(12 * SR), 0.8, 1.5)[:, None], CUE['desk'], 0.013)
f_put(pop(70), AT['b10'], 0.4)
for t0 in np.arange(CUE['screen'] + 0.35, CUE['screen'] + 2.95, 0.085):
    f_put(tick(0.05, 900 + rng.uniform(0, 500)), t0 + rng.uniform(-0.02, 0.02), 0.26, rng.uniform(-0.3, 0.3), 0.1)
f_put(whoosh(0.6), CUE['screen'] - 0.1, 0.5)
f_put(snap(78), CUE['route'] - 0.1, 0.5, 0.2)
f_put(coin((83, 88)), CUE['route'] + 0.75, 0.26, 0.2, 0.4)
f_put(glass(1.8, 50), CUE['title'], 0.4, 0, 0.5)


# ── The hall, the voices, the mix ──────────────────────────────────────────

def room(x, d, bright, seed):
    r = np.random.default_rng(seed)
    n = int(d * SR)
    ir = r.standard_normal((n, 2)) * np.exp(-6.9 * np.arange(n) / n)[:, None]
    ir = lp(hp(ir, 220), bright)
    ir[:int(0.012 * SR)] = 0
    ir /= np.sqrt((ir ** 2).sum(0))
    return np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in (0, 1)], 1)


def smooth_env(x, a, r):
    """Fast up, slow down, at a thousandth of the sample rate's cost."""
    step = 240
    e = np.abs(x[:len(x) // step * step]).reshape(-1, step).max(1)
    out = np.zeros_like(e)
    v = 0.0
    ka, kr = np.exp(-step / (a * SR)), np.exp(-step / (r * SR))
    for i, s in enumerate(e):
        k = ka if s > v else kr
        v = k * v + (1 - k) * s
        out[i] = v
    return np.interp(np.arange(len(x)), np.arange(len(e)) * step, out)


def limit(x, ceiling):
    e = np.abs(x).max(1)
    step = 48
    m = e[:len(e) // step * step].reshape(-1, step).max(1)
    pad_m = np.concatenate([[0] * 5, m, [0] * 5])
    ahead = np.max([pad_m[i:len(m) + i] for i in range(11)], 0)
    g = np.minimum(1, ceiling / np.maximum(ahead, 1e-9))
    rel = np.exp(-step / (0.12 * SR))
    out = np.empty_like(g)
    v = 1.0
    for i, s in enumerate(g):
        v = min(s, 1 - (1 - v) * rel)
        out[i] = v
    out = np.convolve(np.pad(out, 3, 'edge'), np.ones(7) / 7, 'valid')
    return np.clip(x * np.interp(np.arange(len(x)), np.arange(len(out)) * step, out)[:, None], -ceiling, ceiling)


def main():
    out, voices = Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv) > 2 else None
    out.mkdir(parents=True, exist_ok=True)
    m = music + room(wet, 2.9, 6500, 1) * 0.9
    f = fx + room(fxwet, 2.0, 7500, 2) * 0.9
    m = hp(m, 28)
    vo = np.zeros((N, 2))
    vs = np.zeros((N, 2))
    for i, at, _ in LINES if voices else []:
        a, sr = sf.read(voices / f'{i}.wav')
        assert sr == SR
        a = hp(a, 85)
        # Presence, and an even level.
        a = a + bp(a, 2400, 5200, 1) * 0.35
        e = smooth_env(a, 0.004, 0.09)
        a = a * (np.maximum(e, 0.02) / 0.3) ** -0.32
        k = int(at * SR)
        n = min(len(a), N - k)
        me = i[0] in 'abcf'
        vo[k:k + n] += a[:n, None]
        # A thought has a little more air round it than a voice in the room.
        vs[k:k + n] += a[:n, None] * ((0.05 if i[0] == 'a' else 0.16) if me else 0.10)
    speech = vo + room(vs, 1.5, 5000, 3)
    key = np.clip(smooth_env(vo[:, 0], 0.03, 0.35) / 0.16, 0, 1)
    # Under a voice the music steps back, and further back where words live.
    mid = bp(m, 350, 4500, 1)
    ducked = (m - mid * (0.55 * key)[:, None]) * (1 - 0.50 * key)[:, None]
    fade = np.ones(N)
    tail = int(1.3 * SR)
    end = int(DUR * SR)
    fade[end - tail:end] = np.linspace(1, 0, tail) ** 1.4
    fade[end:] = 0
    mixes = {
        'film': m * 0.60 + f * 0.60,
        'music': m * 0.60,
    }
    if voices:
        mixes['voiced'] = ducked * 0.56 + f * (0.56 * (1 - 0.35 * key))[:, None] + speech * 1.22
    for name, x in mixes.items():
        x = limit(np.tanh(x * 1.05) / 1.02, 0.84) * fade[:, None]
        sf.write(out / f'{name}.wav', x[:end].astype(np.float32), SR, subtype='PCM_16')


main()
