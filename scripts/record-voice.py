"""Build original German voice cues for the game locally. No voice service or API key.

From the game root with Python 3.11 and FFmpeg (including libmp3lame) on PATH:
  python -m venv qa/tmp-piper/venv
  qa/tmp-piper/venv/Scripts/python -m pip install piper-tts==1.9.2
  qa/tmp-piper/venv/Scripts/python scripts/record-voice.py
On Linux/macOS replace Scripts/python with bin/python. Optional arguments are
individual IDs from lines.json. --check only tests the existing MP3 files.
Model: Thorsten (German, high), public CC0 speech dataset. Tools and model
stay in the ignored qa/tmp-piper directory; only the MP3s go to GitHub Pages.
"""

import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import urllib.request

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "voice"
TMP = ROOT / "qa" / "tmp-piper"
MODEL = TMP / "de_DE-thorsten-high.onnx"
URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten/high/"
SAMPLE_RATE = 22050
FFMPEG = shutil.which("ffmpeg")
# Smooth low engine-like rumble, lift the presence band of speech slightly.
EQ = ("highpass=f=82,equalizer=f=270:t=q:w=1:g=-1.2,"
          "equalizer=f=2950:t=q:w=0.9:g=1.6,"
          "acompressor=threshold=0.17:ratio=2.6:attack=4:release=100")


def prepare():
    from piper_tts import PiperVoice

    for path in (MODEL, Path(str(MODEL) + ".json")):
        if path.is_file():
            continue
        partial = path.with_suffix(path.suffix + ".part")
        urllib.request.urlretrieve(URL + path.name, partial)
        partial.replace(path)
    return PiperVoice.load(MODEL, download_dir=TMP)


def active(samples):
    # Keep quiet consonants around the start and end of an utterance.
    hits = np.flatnonzero(np.abs(samples) > .008)
    if not hits.size:
        raise ValueError("No audible speech")
    return hits[0], hits[-1]


def speak(voice, text):
    from piper_tts import SynthesisConfig

    # Otherwise eSpeak spells the letters separately before the hyphen.
    spoken = (text.replace("TÜV-Plakette", "Tühf-Plakette")
              .replace("Blinkerhebel", "Blinker-Hebel")
              .replace("Lichthupe", "Licht-Hupe")
              .replace("Terminerinnerung", "Termin-Erinnerung")
              .replace("Rennteam", "Renn-Tiem"))
    config = SynthesisConfig(length_scale=.945, noise_scale=.55, noise_w_scale=.56)
    rate = voice.config.sample_rate
    chunks = []
    for chunk in voice.synthesize(spoken, config):
        samples = chunk.audio_float_array
        start, end = active(samples)
        # Tight onsets for a button response; leave a beat before the punchline.
        samples = samples[max(0, start-int(.032*rate)):end+int(.064*rate)].copy()
        n = min(len(samples)//2, int(.006*rate))
        samples[:n] *= np.linspace(0, 1, n)
        samples[-n:] *= np.linspace(1, 0, n)
        if chunks:
            chunks.append(np.zeros(int(.14*rate), dtype=np.float32))
        chunks.append(samples)
    samples = np.concatenate(chunks).astype("<f4")
    return samples.tobytes(), rate


def process(*args, data=None):
    return subprocess.run([FFMPEG, "-hide_banner", "-nostdin", *args],
                          input=data, capture_output=True, check=True)


def measure(source, filters="", data=None):
    result = process(*source, "-af", filters+"loudnorm=print_format=json",
                     "-f", "null", "-", data=data)
    log = result.stderr.decode("utf8", "replace")
    report = json.loads(log[log.rindex("{"):log.rindex("}")+1])
    return float(report["input_i"]), float(report["input_tp"])


def check(path):
    # Decode the finished asset to measure actual loudness and latency after MP3.
    loudness, peak = measure(["-i", path])
    pcm = process("-v", "error", "-i", path, "-f", "f32le", "-").stdout
    samples = np.frombuffer(pcm, dtype="<f4")
    start, _ = active(samples)
    latency = start * 1000 / SAMPLE_RATE
    duration = len(samples) / SAMPLE_RATE
    print(f"{path.stem:12} {duration:5.2f}s {latency:3.0f}ms "
          f"{loudness:5.1f} LUFS {peak:5.1f} dBTP", flush=True)
    return .55 < duration < 9 and latency < 100 and -18.3 <= loudness <= -15.0 and peak <= -.5


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    parser.add_argument("ids", nargs="*")
    args = parser.parse_args()
    lines = json.loads((ROOT / "scripts" / "lines.json").read_text(encoding="utf-8-sig"))
    chosen = args.ids or list(lines)
    if any(key not in lines or not re.fullmatch(r"[a-z0-9-]+", key) for key in chosen):
        parser.error("Use identifiers from scripts/lines.json")
    if not FFMPEG:
        parser.error("ffmpeg is required on PATH")
    TMP.mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    voice = None if args.check else prepare()
    failed = []
    for key in chosen:
        path = OUT / (key + ".mp3")
        if voice:
            audio, rate = speak(voice, lines[key])
            tmp = TMP / path.name
            source = ["-f", "f32le", "-ar", str(rate), "-ac", "1", "-i", "pipe:0"]
            # Use integrated loudness before limiting. A one-pass normalizer
            # otherwise matches brief consonant peaks instead of the voice.
            level, _ = measure(source, EQ+",", audio)
            gain = -16.1 - level
            for _ in range(3):
                filters = (f"{EQ},volume={gain:.2f}dB,"
                           "alimiter=limit=0.72:attack=4:release=55:level=false:latency=true")
                process("-y", "-v", "error", *source,
                        "-af", filters, "-ar", str(SAMPLE_RATE), "-ac", "1",
                        "-c:a", "libmp3lame", "-b:a", "96k", "-map_metadata", "-1", tmp, data=audio)
                encoded, _ = measure(["-i", tmp])
                if abs(encoded + 17) < .7:
                    break
                gain += -17.0 - encoded
            tmp.replace(path)
        if not check(path):
            failed.append(key)
    if failed:
        raise SystemExit("Check these voice files: " + ", ".join(failed))


if __name__ == "__main__":
    main()
