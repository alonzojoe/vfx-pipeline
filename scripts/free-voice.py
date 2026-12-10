#!/usr/bin/env python3
"""Free voice take (docs/free-voice.md): Kokoro speaks the script on this Mac, NVIDIA Parakeet times every word.
Writes the same files as the ElevenLabs take, so captions, cards, actions and the enhancer work unchanged:
    <out>/script.mp3          the take (enhanced later by scripts/voice-fx.mjs, like any take)
    <out>/script.words.json   {text, voice, model, engine, speed, duration, words: [{word, start, end}]}
Run with the free-voice Python (scripts/setup-free-voice.sh installs it):
    tools/free-voice/.venv/bin/python scripts/free-voice.py --text input/<p>/script.txt --out input/<p>/voice \
        [--voice am_michael] [--speed 1.08]
"""
import argparse, difflib, json, os, re, subprocess, sys, tempfile

import numpy as np
import soundfile as sf

ROOT = os.path.dirname(os.path.dirname(os.path.realpath(__file__)))
MODELS = os.path.join(ROOT, 'tools', 'free-voice', 'models')
PARAKEET = os.path.join(MODELS, 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8')
MODEL = 'kokoro-v1.0'
ASR_RATE = 16000


def sentences(text):
    """split after . ! ? keeping every word exactly as written (the builder matches words by position); a "…" is a
    pause inside the sentence, not an end"""
    return [s for s in re.split(r'(?<=[.!?])\s+', text.strip()) if s]


SHORT_BOOST = 1.25  # speed × for a beat of five words or fewer
CHUNK = 200  # characters Kokoro speaks in one go: enough context for natural pace, well under its 510-phoneme batch


def chunks(text):
    """Kokoro speaks whole beats, not lone sentences: a short sentence said on its own comes out slow and flat (it
    sounds like the end of a speech), while "This is a hurricane. This is a typhoon. What's the difference?" said in
    one go keeps the pace of ElevenLabs, which voices the whole script at once. A beat ends after the hook or an
    exclamation. Real questions ("What's the difference?") and short statements ("This is a cyclone.") are said on
    their own so they keep their lift — packed into a beat they went flat — and SHORT_BOOST faster, because Kokoro
    drags a short line said alone. A quick question ("A cyclone?", "My trick?") runs straight into its answer.
    Measured on hurricane-typhoon-tornado-cyclone (Liam): short lines 2.7 → 3.7 words/s (ElevenLabs reels: 3.3–4.0)
    with the same pitch movement, take 49.3 → 44.4 s (docs/free-voice.md).
    Beats longer than CHUNK characters are split at a sentence end."""
    out, cur = [], ''
    for i, s in enumerate(sentences(text)):
        alone = (s.endswith('?') and len(s) >= 15) or (len(s.split()) <= 5 and not s.endswith('?'))
        if cur and (alone or len(cur) + 1 + len(s) > CHUNK):
            out.append(cur)
            cur = ''
        cur = f'{cur} {s}'.strip()
        if i == 0 or s.endswith('!') or alone:
            out.append(cur)
            cur = ''
    return [c for c in out + [cur] if c]


# Pauses the script's punctuation asks for (seconds of silence after the word). Kokoro barely stops at a comma (0.01–
# 0.09 s) and gives "…" anything from 0.04 to 0.40 s, so "Same storm, new ocean, new name… the tornado's the odd one
# out" ran together. Each is padded up to its pause at the quietest spot before the next word; the voice itself is
# untouched and the word timings move with it. Script writers: commas and "…" are how you place a breath.
PAUSES = {',': 0.18, ';': 0.2, ':': 0.2, '…': 0.3, '?': 0.28}  # close together, so the rhythm stays even
FADE_OUT, FADE_IN = 0.035, 0.010  # seconds: the word before a pause trails off, the next one starts softly

# Questions that ask (rubberband pitch shift: same length and timbre, so the timings stay right). Kokoro drops a whole
# octave across "difference?" (166 → 80 Hz), so the question sounded like a statement: the last word of a question is
# steered by its real pitch (pitch_track) to end ASK semitones above where it started, at most MAX_SHIFT semitones of
# correction. "!" is NOT pitch-shifted (EXCITED = 0): lifting a whole line made it sound like a different, robotic
# voice next to the others (Joe, Dec 10) — a "!" line gets its energy from the script and the pace instead.
EXCITED, ASK, MAX_SHIFT = 0.0, 2.0, 4.0


def pitch_track(seg, sr, step):
    """voice pitch (Hz) every `step` seconds, nan where there is no clear pitch (autocorrelation, 70–300 Hz)"""
    n, hop, out = int(0.04 * sr), int(step * sr), []
    for i in range(0, max(1, len(seg) - n), hop):
        f = seg[i:i + n] - seg[i:i + n].mean()
        if len(f) < n or np.sqrt(np.mean(f * f)) < 0.02:
            out.append(np.nan)
            continue
        ac = np.correlate(f, f, 'full')[n - 1:]
        lo, hi = int(sr / 300), int(sr / 70)
        k = lo + int(np.argmax(ac[lo:hi]))
        out.append(sr / k if ac[k] > 0.35 * ac[0] else np.nan)
    return np.array(out)


def has_rubberband():
    try:
        return 'rubberband' in subprocess.run(['ffmpeg', '-hide_banner', '-filters'], capture_output=True, text=True).stdout
    except OSError:
        return False


def emotion(audio, sr, words, start):
    """lift "!" sentences and make "?" end rising; returns audio of the same length (or untouched without rubberband)"""
    plan = []  # (t0, t1, semitones at t0, semitones at t1) or (t0, t1, None, [semitones every 20 ms])
    first = 0
    for i, w in enumerate(words):
        end_t = start[i + 1] - 0.02 if i + 1 < len(words) else len(audio) / sr
        if w.endswith('!') and EXCITED:
            plan.append((max(0.0, start[first] - 0.03), end_t, EXCITED, EXCITED))
        elif w.endswith('?'):
            f = pitch_track(audio[int(start[i] * sr):int(end_t * sr)], sr, 0.02)
            ok = ~np.isnan(f)
            if ok.sum() >= 3:
                x = np.arange(len(f))
                f = np.exp(np.interp(x, x[ok], np.log(f[ok])))  # fill the unvoiced gaps
                f = np.convolve(np.pad(f, 2, mode='edge'), np.ones(5) / 5, mode='valid')  # smooth
                want = f[0] * 2 ** (ASK * np.linspace(0, 1, len(f)) ** 1.5 / 12)  # start → ASK st above the start
                plan.append((start[i], end_t, None, list(np.clip(12 * np.log2(want / f), 0, MAX_SHIFT))))
        if w[-1:] in '.!?':
            first = i + 1
    if not plan or not has_rubberband():
        return audio
    step, cmds, length = 0.02, [], len(audio) / sr
    for k in range(int(length / step) + 1):  # a smooth curve, 20 ms steps
        t, st = k * step, 0.0
        for t0, t1, s0, s1 in plan:
            last = s1[-1] if s0 is None else s1
            if t0 <= t <= t1:
                st = s1[min(int((t - t0) / step), len(s1) - 1)] if s0 is None else s0 + (s1 - s0) * ((t - t0) / max(t1 - t0, 1e-3)) ** 1.5
            elif t1 < t < t1 + 0.06:  # settle back over 60 ms
                st = last * (1 - (t - t1) / 0.06)
        cmds.append(f'{t:.3f} rubberband pitch {2 ** (st / 12):.5f};')
    with tempfile.TemporaryDirectory() as tmp:
        src, dst, cmd = (os.path.join(tmp, n) for n in ('in.wav', 'out.wav', 'cmd.txt'))
        sf.write(src, audio, sr)
        open(cmd, 'w').write('\n'.join(cmds))
        r = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af',
                            f"asendcmd=f={cmd},rubberband=pitch=1:pitchq=quality:formant=preserved:transients=smooth",
                            dst], capture_output=True)
        if r.returncode:
            return audio
        out, _ = sf.read(dst, dtype='float32')
    out = out[:len(audio)] if len(out) >= len(audio) else np.pad(out, (0, len(audio) - len(out)))
    return out.astype(audio.dtype)


def punct_pause(word):
    w = word.rstrip('"\')”’')
    return PAUSES['…'] if w.endswith(('…', '...')) else PAUSES.get(w[-1:], 0)


def add_pauses(audio, sr, words, start, end):
    """set the silence after , ; : … and a mid-beat ? to PAUSES — stretched when too short, its quiet middle trimmed
    when too long — so every pause of a kind feels the same; returns audio, start, end (seconds)"""
    hop = int(0.01 * sr)
    out, last, shift = [], 0, 0.0
    start, end = list(start), list(end)
    for i in range(len(words) - 1):
        want = punct_pause(words[i])
        if not want:
            continue
        s0, s1 = start[i] - shift, start[i + 1] - shift  # back in the original audio's time
        lo, hi = max(s0 + 0.08, s1 - 0.35), s1 + 0.02
        a, b = int(lo * sr), min(len(audio), int(hi * sr))
        if b - a < 2 * hop:
            continue
        frames = [np.sqrt(np.mean(audio[k:k + hop] ** 2)) for k in range(a, b - hop, hop)]
        cut = a + int(np.argmin(frames)) * hop + hop // 2
        zc = np.where(np.diff(np.signbit(audio[cut - hop // 2:cut + hop // 2])))[0]  # nearest zero crossing: no click
        if len(zc):
            cut = cut - hop // 2 + int(zc[np.argmin(np.abs(zc - hop // 2))]) + 1
        # silence already there around the cut, in 10 ms frames (a faint breath must not split it)
        def quiet(k):
            return 0 <= k and k + hop <= len(audio) and np.sqrt(np.mean(audio[k:k + hop] ** 2)) < 0.012
        l = cut
        while quiet(l - hop):
            l -= hop
        r = cut
        while quiet(r):
            r += hop
        l, r = max(l, last), min(r, len(audio))
        pad = want - (r - l) / sr
        if pad < -0.05:  # Kokoro's own silence is too long (a 0.43 s "…" next to 0.33 s ones): trim its middle
            pad += 0.04  # keep a 40 ms margin: never trim below the pause it should be
            cut_n = int(-pad * sr)
            a0 = (l + r) // 2 - cut_n // 2
            out.append(audio[last:a0])
            last = a0 + cut_n
            end[i] = min(end[i], a0 / sr + shift)
            for j in range(i + 1, len(words)):
                start[j] += pad
                end[j] += pad
            shift += pad
            continue
        if pad <= 0.01:
            continue
        # Kokoro often runs words together ("storm new"), so the cut can land while the voice still sounds: let the
        # word trail off (FADE_OUT) and the next one come in softly (FADE_IN) instead of chopping them
        fo, fi = min(int(FADE_OUT * sr), cut - last), min(int(FADE_IN * sr), len(audio) - cut)
        audio = audio.copy()
        audio[cut - fo:cut] *= np.cos(np.linspace(0, np.pi / 2, fo)) ** 2
        audio[cut:cut + fi] *= np.sin(np.linspace(0, np.pi / 2, fi)) ** 2
        out += [audio[last:cut], np.zeros(int(pad * sr), dtype=audio.dtype)]
        last = cut
        end[i] = min(end[i], cut / sr + shift)
        for j in range(i + 1, len(words)):
            start[j] += pad
            end[j] += pad
        shift += pad
    out.append(audio[last:])
    return np.concatenate(out), start, end


def norm(w):
    return re.sub(r'[^a-z0-9]', '', w.lower())


def resample(a, sr, to):
    if sr == to:
        return a.astype(np.float32)
    n = int(len(a) * to / sr)
    return np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a).astype(np.float32)


def heard_words(rec, audio, sr):
    """[[word, start], …] as Parakeet hears them, in seconds from the start of `audio`"""
    s = rec.create_stream()
    s.accept_waveform(ASR_RATE, resample(audio, sr, ASR_RATE))
    rec.decode_stream(s)
    words = []
    for tok, ts in zip(s.result.tokens, s.result.timestamps):
        if tok.startswith((' ', '▁')) or not words:
            words.append([tok.strip(' ▁'), float(ts)])
        else:
            words[-1][0] += tok
    return [w for w in words if w[0]]


def time_words(script_words, heard, length):
    """start/end for every script word: matched words take Parakeet's times, the rest are spread between neighbours"""
    m = difflib.SequenceMatcher(a=[norm(w) for w in script_words], b=[norm(w) for w, _ in heard], autojunk=False)
    start = [None] * len(script_words)
    for blk in m.get_matching_blocks():
        for k in range(blk.size):
            start[blk.a + k] = heard[blk.b + k][1]
    start[0] = 0.0 if start[0] is None else start[0]
    for i in range(1, len(start)):  # missed words (e.g. "2018" heard as "twenty eighteen"): fill by spelling length
        if start[i] is None:
            j = next((k for k in range(i + 1, len(start)) if start[k] is not None), None)
            hi = start[j] if j is not None else length * 0.95
            gap = [len(script_words[k]) for k in range(i - 1, j if j is not None else len(start))]
            start[i] = start[i - 1] + (hi - start[i - 1]) * gap[0] / max(1, sum(gap))
        start[i] = max(start[i], start[i - 1] + 0.02)  # always in order
    end = [max(start[i] + 0.04, start[i + 1] - 0.03) for i in range(len(start) - 1)] + [max(start[-1] + 0.08, length - 0.03)]
    return start, end


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--text', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--voice', default='am_michael')
    ap.add_argument('--speed', type=float, default=1.08)
    a = ap.parse_args()
    for f in ('kokoro-v1.0.onnx', 'voices-v1.0.bin'):
        if not os.path.isfile(os.path.join(MODELS, f)):
            sys.exit('the free voice is not installed: run ./scripts/setup-free-voice.sh')
    from kokoro_onnx import Kokoro
    import sherpa_onnx

    text = re.sub(r'\s+', ' ', open(a.text, encoding='utf8').read()).strip()
    kokoro = Kokoro(os.path.join(MODELS, 'kokoro-v1.0.onnx'), os.path.join(MODELS, 'voices-v1.0.bin'))
    if a.voice not in kokoro.get_voices():
        sys.exit(f'unknown free voice "{a.voice}" (English voices: am_* / bm_* men, af_* / bf_* women, e.g. am_michael)')
    rec = sherpa_onnx.OfflineRecognizer.from_transducer(
        encoder=f'{PARAKEET}/encoder.int8.onnx', decoder=f'{PARAKEET}/decoder.int8.onnx', joiner=f'{PARAKEET}/joiner.int8.onnx',
        tokens=f'{PARAKEET}/tokens.txt', model_type='nemo_transducer')

    parts, words, t, sr = [], [], 0.0, 24000
    for i, line in enumerate(chunks(text)):
        speed = a.speed * (SHORT_BOOST if len(line.split()) <= 5 else 1)
        audio, sr = kokoro.create(line, voice=a.voice, speed=min(speed, 2.0), lang='en-gb' if a.voice.startswith('b') else 'en-us')
        loud = np.where(np.abs(audio) > 0.01)[0]
        if len(loud):  # trim the model's own silence, keep a breath at both ends
            audio = audio[max(0, loud[0] - int(0.02 * sr)): loud[-1] + int(0.06 * sr)]
        sw = line.split()
        start, end = time_words(sw, heard_words(rec, audio, sr), len(audio) / sr)
        audio = emotion(audio, sr, sw, start)
        audio, start, end = add_pauses(audio, sr, sw, start, end)
        length = len(audio) / sr
        words += [{'word': w, 'start': round(t + s, 3), 'end': round(t + e, 3)} for w, s, e in zip(sw, start, end)]
        gap = 0.28 if line.endswith('?') else 0.22  # one even gap between lines, a beat more after a question
        parts += [audio, np.zeros(int(gap * sr), dtype=audio.dtype)]
        t += length + gap
        print(f'  {i + 1:>2}. {length:5.2f}s  {line[:70]}', flush=True)

    os.makedirs(a.out, exist_ok=True)
    take = np.concatenate(parts)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'take.wav')
        sf.write(wav, take, sr)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', '192k',
                        '-map_metadata', '-1', os.path.join(a.out, 'script.mp3')], check=True)
    meta = {'text': text, 'voice': a.voice, 'model': MODEL, 'engine': 'free', 'speed': a.speed,
            'duration': round(len(take) / sr, 3), 'words': words}
    with open(os.path.join(a.out, 'script.words.json'), 'w', encoding='utf8') as f:
        json.dump(meta, f, indent=1, ensure_ascii=False)
    print(f'✓ free voice {a.voice}: {meta["duration"]:.1f}s, {len(words)} words timed (Kokoro + Parakeet, no credits)')


if __name__ == '__main__':
    main()
