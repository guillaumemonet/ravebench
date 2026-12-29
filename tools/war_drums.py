"""Tambours de guerre : kit synthétisé (aucun échantillon), reproductible (graines fixes).

Chaque frappe existe en 3 forces (piano, mezzo, forte : le timbre change, pas seulement le volume : baguette plus
brillante, plus de partiels aigus, chute de hauteur plus marquée quand on frappe fort) et 2 variantes (autre bruit,
légers écarts d'accord et de partiels) : un roulement alterne les variantes et ne sonne pas « mitraillette ».
Les tambours graves laissent de la place au kick : coupe-bas vers 45 Hz et creux autour de 55 Hz.

Sortie : sounds/war-drums/<frappe>-<p|m|f>-<a|b>.flac et la banque « War drums » dans sounds/banks.json (le pad joue
le fichier mezzo a ; `layers` = [[p a, p b], [m a, m b], [f a, f b]] : l'application choisit selon la vélocité).
Puis : python tools/catalog.py (place dans la bibliothèque).

    python tools/war_drums.py
Encodage FLAC par ffmpeg (dans le PATH).
"""
import json
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'sounds' / 'war-drums'
SR = 44100
FORCES = {'p': 0.35, 'm': 0.68, 'f': 1.0}
VARIANTS = 'ab'


def t_axis(sec):
    return np.arange(int(sec * SR)) / SR


def onepole_lp(x, fc):
    a = 1 - np.exp(-2 * np.pi * fc / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):
        acc += a * (v - acc)
        y[i] = acc
    return y


def biquad(x, kind, f, q=0.707, gain_db=0.0):
    """Filtre biquadratique (formules RBJ)."""
    w = 2 * np.pi * f / SR
    cw, sw = np.cos(w), np.sin(w)
    alpha = sw / (2 * q)
    A = 10 ** (gain_db / 40)
    if kind == 'lp':
        b = [(1 - cw) / 2, 1 - cw, (1 - cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'hp':
        b = [(1 + cw) / 2, -(1 + cw), (1 + cw) / 2]; a = [1 + alpha, -2 * cw, 1 - alpha]
    elif kind == 'bp':
        b = [alpha, 0, -alpha]; a = [1 + alpha, -2 * cw, 1 - alpha]
    else:  # peaking
        b = [1 + alpha * A, -2 * cw, 1 - alpha * A]; a = [1 + alpha / A, -2 * cw, 1 - alpha / A]
    b = np.array(b) / a[0]; a = np.array(a) / a[0]
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i, v in enumerate(x):
        o = b[0] * v + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2
        x2, x1, y2, y1 = x1, v, y1, o
        y[i] = o
    return y


def membrane(rng, f0, sec, force, ratios, decays, drop=0.12, drop_time=0.06, tilt=1.0, jitter=0.012):
    """Peau tendue : partiels d'une membrane circulaire, hauteur qui retombe juste après la frappe."""
    t = t_axis(sec)
    out = np.zeros_like(t)
    f0 = f0 * (1 + rng.uniform(-jitter, jitter))
    bend = 1 + drop * force * np.exp(-t / drop_time)
    for k, (r, d) in enumerate(zip(ratios, decays)):
        amp = (1 / (1 + k)) ** (1.6 - 0.9 * force * tilt) * (1 + rng.uniform(-0.15, 0.15))
        phase = np.cumsum(2 * np.pi * f0 * r * bend / SR)
        out += amp * np.sin(phase + rng.uniform(0, 2 * np.pi)) * np.exp(-t / (d * (0.85 + 0.3 * force)))
    return out


def stick(rng, sec, force, fc_lo, fc_hi, decay=0.012):
    """Bruit de la baguette : plus brillant et plus fort quand on frappe fort."""
    t = t_axis(sec)
    n = rng.standard_normal(len(t)) * np.exp(-t / decay)
    return onepole_lp(n, fc_lo + (fc_hi - fc_lo) * force ** 1.5) * (0.3 + 0.7 * force)


def tail(rng, x, sec, mix):
    """Petite salle (réponse impulsionnelle de bruit qui s'éteint), pour les coups d'orchestre et les cymbales."""
    t = t_axis(sec)
    ir = rng.standard_normal(len(t)) * np.exp(-t / (sec / 5))
    ir = onepole_lp(ir, 5000)
    n = 1 << int(np.ceil(np.log2(len(x) + len(ir))))
    wet = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(ir, n), n)[: len(x)]
    wet *= np.max(np.abs(x)) / (np.max(np.abs(wet)) + 1e-9)
    return x * (1 - mix) + wet * mix


def low_room(x):
    """Place pour le kick : coupe-bas vers 45 Hz, creux autour de 55 Hz."""
    return biquad(biquad(x, 'hp', 45, 0.8), 'peak', 56, 1.4, -5)


def env_attack(x, ms=1.5):
    n = int(ms / 1000 * SR)
    x[:n] *= np.linspace(0, 1, n)
    return x


MEMBRANE = [1.0, 1.59, 2.14, 2.30, 2.65, 2.92, 3.16]


def taiko(rng, force, f0, sec, body):
    x = membrane(rng, f0, sec, force, MEMBRANE, [body, body * 0.5, body * 0.35, body * 0.3, body * 0.22, body * 0.18, body * 0.15], drop=0.18)
    x += stick(rng, sec, force, 600, 4000, 0.01) * 0.8
    return low_room(x)


def rim(rng, force):
    sec = 0.35
    t = t_axis(sec)
    x = np.zeros_like(t)
    for f, d in [(880, 0.05), (1730, 0.035), (2620, 0.025), (3900, 0.015)]:
        f *= 1 + rng.uniform(-0.02, 0.02)
        x += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / (d * (0.8 + 0.4 * force))) / (1 + f / 2000)
    x += stick(rng, sec, force, 1500, 9000, 0.004) * 1.4
    return biquad(x, 'hp', 300)


def big_drum(rng, force):
    sec = 2.4
    x = membrane(rng, 62, sec, force, [1.0, 1.52, 1.97, 2.43, 2.88], [0.9, 0.5, 0.35, 0.25, 0.18], drop=0.1, drop_time=0.08)
    x += stick(rng, sec, force, 300, 2500, 0.02) * 0.7   # mailloche feutrée
    x = biquad(x, 'peak', 120, 0.8, 4)                    # le « boum » au-dessus du kick
    return low_room(x)


def timpani(rng, force, f0):
    sec = 3.2
    # Timbale : partiels presque harmoniques (la cuve les accorde), fondamentale faible.
    ratios = [0.5, 1.0, 1.5, 1.99, 2.44, 2.98]
    decays = [0.25, 1.8, 1.3, 0.9, 0.6, 0.45]
    t = t_axis(sec)
    x = np.zeros_like(t)
    for k, (r, d) in enumerate(zip(ratios, decays)):
        amp = [0.25, 1, 0.55, 0.35, 0.22, 0.15][k] * (0.6 + 0.4 * force if k > 2 else 1) * (1 + rng.uniform(-0.1, 0.1))
        f = f0 * r * (1 + rng.uniform(-0.002, 0.002))
        bend = 1 + 0.02 * force * np.exp(-t / 0.05)
        x += amp * np.sin(np.cumsum(2 * np.pi * f * bend / SR)) * np.exp(-t / d)
    x += stick(rng, sec, force, 400, 3000, 0.008) * 0.5
    return low_room(x)


def snare(rng, force, sec=0.9):
    t = t_axis(sec)
    shell = membrane(rng, 210, sec, force, [1.0, 1.59, 2.14, 2.65], [0.12, 0.08, 0.06, 0.05], drop=0.05, drop_time=0.02)
    wires = rng.standard_normal(len(t)) * np.exp(-t / (0.12 + 0.12 * force))
    wires = biquad(biquad(wires, 'bp', 3500 + 2500 * force, 0.6), 'hp', 1200)
    return biquad(shell * 0.8 + wires * (0.6 + 0.6 * force) + stick(rng, sec, force, 2000, 9000, 0.003), 'hp', 120)


def snare_roll(rng, force):
    sec = 2.0
    out = np.zeros(int(sec * SR))
    pos, k = 0.0, 0
    while pos < sec - 0.3:
        # Roulement serré (deux coups par geste) qui monte en force jusqu'au dernier coup appuyé.
        g = 0.45 + 0.55 * (pos / (sec - 0.3)) ** 1.5
        hit = snare(np.random.default_rng(rng.integers(1 << 30)), force * g, 0.35) * g * (1.0 if k % 2 == 0 else 0.82)
        i = int(pos * SR)
        out[i:i + len(hit)] += hit[: len(out) - i]
        pos += 0.048 + rng.uniform(-0.004, 0.004)
        k += 1
    accent = snare(rng, force, 0.9) * 1.4
    i = int((sec - 0.9) * SR)
    out[i:] += accent[: len(out) - i]
    return out


def cymbals(rng, force):
    sec = 3.5
    t = t_axis(sec)
    x = np.zeros_like(t)
    for _ in range(70):   # plateaux frappés l'un contre l'autre : nombreux partiels inharmoniques
        f = np.exp(rng.uniform(np.log(320), np.log(9500)))
        d = rng.uniform(0.6, 2.4) * (1.4 - 0.4 * (f / 9500))
        x += np.sin(2 * np.pi * f * t + rng.uniform(0, 6)) * np.exp(-t / d) * (f / 1000) ** (-0.3 + 0.5 * force)
    hiss = biquad(rng.standard_normal(len(t)), 'hp', 4000) * np.exp(-t / (0.4 + 0.6 * force)) * 0.6
    x = x / np.max(np.abs(x)) + hiss * force
    x = biquad(x, 'hp', 250)
    return env_attack(onepole_lp(x, 3000 + 9000 * force), 3)


def impact(rng, force):
    sec = 4.0
    t = t_axis(sec)
    boom = big_drum(rng, force)
    boom = np.pad(boom, (0, len(t) - len(boom)))
    crash = np.pad(cymbals(rng, force), (0, len(t) - int(3.5 * SR))) * 0.35
    # « Cuivres » : un bruit filtré grave qui gonfle et retombe, sous le coup.
    brass = biquad(rng.standard_normal(len(t)), 'bp', 180 + 220 * force, 2.0) * np.exp(-t / 1.2) * (1 - np.exp(-t / 0.02)) * 0.8
    x = boom + crash + brass
    return low_room(tail(rng, x, 2.5, 0.35))


HITS = [
    # (id, nom, couleur, catégorie, fonction)
    ('taiko-low', 'Taiko low', 9, 'drums', lambda r, f: taiko(r, f, 78, 2.2, 0.75)),
    ('taiko-mid', 'Taiko mid', 9, 'drums', lambda r, f: taiko(r, f, 132, 1.5, 0.45)),
    ('taiko-rim', 'Taiko rim', 13, 'drums', rim),
    ('big-drum', 'Big drum', 9, 'drums', big_drum),
    ('timpani-d', 'Timpani D', 21, 'drums', lambda r, f: timpani(r, f, 73.42)),
    ('timpani-f', 'Timpani F', 21, 'drums', lambda r, f: timpani(r, f, 87.31)),
    ('timpani-a', 'Timpani A', 21, 'drums', lambda r, f: timpani(r, f, 110.0)),
    ('timpani-c', 'Timpani C', 21, 'drums', lambda r, f: timpani(r, f, 130.81)),
    ('march-snare', 'March snare', 5, 'drums', snare),
    ('snare-roll', 'Snare roll', 5, 'drums', snare_roll),
    ('cymbals', 'Clash cymbals', 13, 'drums', cymbals),
    ('impact', 'Orchestral impact', 53, 'fx', impact),
]


def write_flac(path, x):
    pcm = (np.clip(x, -1, 1) * 32767).astype('<i2')
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / 'x.wav'
        with wave.open(str(wav), 'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', str(wav), '-compression_level', '8', str(path)], check=True)


def fade_out(x, ms=30):
    n = int(ms / 1000 * SR)
    x[-n:] *= np.linspace(1, 0, n)
    return x


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    pads = []
    for h, (hid, name, color, cat, fn) in enumerate(HITS):
        layers = {}
        for fi, (fk, force) in enumerate(FORCES.items()):
            for vi, vk in enumerate(VARIANTS):
                rng = np.random.default_rng(1000 * h + 10 * fi + vi + 7)
                layers[(fk, vk)] = fade_out(env_attack(fn(rng, force)))
        # Même gain pour les trois forces : la forte à -1 dBFS, les autres gardent leur écart naturel.
        peak = max(np.max(np.abs(x)) for (fk, _), x in layers.items() if fk == 'f')
        gain = 10 ** (-1 / 20) / peak
        files = {}
        for (fk, vk), x in layers.items():
            # Écart de niveau d'une force à l'autre (en plus du timbre) : p -10 dB, m -4 dB environ.
            y = x * gain * {'p': 0.32, 'm': 0.62, 'f': 1.0}[fk]
            f = OUT / f'{hid}-{fk}-{vk}.flac'
            write_flac(f, y)
            files[(fk, vk)] = f'war-drums/{f.name}'
            print(f.name, f'{len(y) / SR:.2f} s')
        pads.append({'file': files[('m', 'a')], 'name': name, 'color': color, 'mode': 0, 'cat': cat,
                     'layers': [[files[(fk, vk)] for vk in VARIANTS] for fk in FORCES]})
    banks_path = ROOT / 'sounds' / 'banks.json'
    lib = json.loads(banks_path.read_text(encoding='utf-8'))
    # library : banque de la bibliothèque seulement (pas posée d'office sur un emplacement de pads : les 25 banques
    # sont déjà prises au premier lancement) ; fenêtre Banques › Charger une banque de la bibliothèque.
    bank = {'name': 'War drums', 'library': True, 'pads': pads + [None] * (40 - len(pads))}
    lib['banks'] = [b for b in lib['banks'] if b['name'] != 'War drums'] + [bank]
    banks_path.write_text(json.dumps(lib, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print('banks.json : banque « War drums »')


if __name__ == '__main__':
    main()
