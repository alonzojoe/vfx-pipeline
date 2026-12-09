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
    """split after . ! ? … keeping every word exactly as written (the builder matches words by position)"""
    return [s for s in re.split(r'(?<=[.!?…])\s+', text.strip()) if s]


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
    for i, line in enumerate(sentences(text)):
        audio, sr = kokoro.create(line, voice=a.voice, speed=a.speed, lang='en-gb' if a.voice.startswith('b') else 'en-us')
        loud = np.where(np.abs(audio) > 0.01)[0]
        if len(loud):  # trim the model's own silence, keep a breath at both ends
            audio = audio[max(0, loud[0] - int(0.02 * sr)): loud[-1] + int(0.06 * sr)]
        length = len(audio) / sr
        sw = line.split()
        start, end = time_words(sw, heard_words(rec, audio, sr), length)
        words += [{'word': w, 'start': round(t + s, 3), 'end': round(t + e, 3)} for w, s, e in zip(sw, start, end)]
        gap = 0.28 if line.endswith('?') or i == 0 else 0.14  # a beat after the hook and after questions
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
