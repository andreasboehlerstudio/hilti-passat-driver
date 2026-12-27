"""Build original German voice cues for the game locally. No voice service or API key.

From the game root with Python 3.11 and FFmpeg (including libmp3lame) on PATH:
  python -m venv qa/tmp-piper/venv
  qa/tmp-piper/venv/Scripts/python -m pip install piper-tts==1.9.2 onnx==1.24.0
  qa/tmp-piper/venv/Scripts/python scripts/record-voice.py
On Linux/macOS replace Scripts/python with bin/python. Optional arguments are
individual IDs from lines.json. --check only tests the existing MP3 files.
Model: Thorsten Emotional (German, medium), public CC0 speech dataset. Tools and model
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
MODEL = TMP / "de_DE-thorsten_emotional-medium.onnx"
URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/thorsten_emotional/medium/"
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
    import onnx
    import onnxruntime as rt
    from piper_tts.config import PiperConfig

    # Interpolate the built-in expressions in memory, leaving the model intact.
    # Columns: ordinary, angry, disgusted, amused, surprised. Tense the onset
    # a little, then let the driver trail off on the last, usually driest part.
    weights = [
        [.49, .13, .30, .08, .00],  # 0: matter of fact
        [.27, .33, .34, .06, .00],  # 1: stuck in traffic
        [.25, .08, .58, .09, .00],  # 2: worn out
        [.38, .09, .10, .36, .07],  # 3: mock politeness
        [.60, .12, .17, .11, .00],  # 4: phone voice
        [.18, .16, .38, .28, .00],  # 5: sardonic
        [.32, .12, .15, .02, .39],  # 6: disbelief
        [.33, .39, .09, .19, .00],  # 7: pushy
    ]
    model = onnx.load(str(MODEL))
    table = next(a for a in model.graph.initializer if a.name == "emb_g.weight")
    raw = onnx.numpy_helper.to_array(table)
    combined = np.array(weights, dtype=np.float32) @ raw[[4, 1, 2, 0, 6]]
    table.CopyFrom(onnx.numpy_helper.from_array(combined, name=table.name))
    opts = rt.SessionOptions()
    opts.intra_op_num_threads = 3
    opts.inter_op_num_threads = 1
    opts.add_session_config_entry("session.intra_op.allow_spinning", "0")
    session = rt.InferenceSession(model.SerializeToString(), opts, providers=["CPUExecutionProvider"])
    config = json.loads(Path(str(MODEL) + ".json").read_text(encoding="utf-8"))
    return PiperVoice(session=session, config=PiperConfig.from_dict(config), download_dir=TMP)


def active(samples):
    # Keep quiet consonants around the start and end of an utterance.
    hits = np.flatnonzero(np.abs(samples) > .008)
    if not hits.size:
        raise ValueError("No audible speech")
    return hits[0], hits[-1]


# Each sentence gets its own attitude, length scale, and beat before the
# next line (ms). Replacing a line in lines.json also updates the recording.
DIRECTION = {
    "dienst":    [(5,.79,0)],
    "termin":    [(1,.83,210), (6,.84,0)],
    "morgen":    [(3,.85,285), (1,.82,0)],
    "fahrt":     [(1,.82,205), (5,.91,0)],
    "licht":     [(3,.86,155), (5,.94,0)],
    "morse":     [(7,.83,170), (1,.88,0)],
    "tuev":      [(4,.86,160), (5,.86,0)],
    "danke":     [(3,.86,190), (5,.875,0)],
    "blinker":   [(6,.86,168), (5,.78,0)],
    "hebel":     [(7,.86,145), (5,.86,0)],
    "links":     [(1,.85,220), (0,.93,0)],
    "tank":      [(6,.88,190), (5,.85,0)],
    "blitzer":   [(6,.87,300), (2,.89,0)],
    "tempo":     [(7,.86,195), (1,.83,0)],
    "flug":      [(6,.86,210), (5,.87,0)],
    "porsche":   [(5,.86,0)],
    "koffer":    [(7,.835,0)],
    "boxen":     [(6,.84,200), (1,.845,0)],
    "formel":    [(0,.86,180), (1,.835,0)],
    "navi":      [(4,.90,270), (2,.81,0)],
    "stadt":     [(5,.89,0)],
    "parkplatz": [(3,.84,250), (2,.91,0)],
    "stempel":   [(4,.88,206), (1,.84,0)],
    "lahm":      [(1,.85,190), (5,.895,0)],
    "pause":     [(5,.825,0)],
    "blech":     [(6,.94,290), (0,.875,0)],
    "tor":       [(5,.87,155), (7,.83,0)],
    "werkstatt": [(0,.825,220), (5,.885,0)],
    "probe":     [(5,.87,200), (0,.9,0)],
    # Score screen. Each reaction is one take, without inserted pauses.
    # Gradually move from the sales pitch towards disbelief and frustration.
    "rekord1":   [(3,.795,0)],
    "rekord2":   [(5,.86,0)],
    "rekord3":   [(3,.86,0)],
    "rekord4":   [(0,.845,0)],
    "stau1":     [(3,.85,0)],
    "stau2":     [(0,.835,0)],
    "stau3":     [(3,.87,0)],
    "stau4":     [(4,.84,0)],
    "stau5":     [(5,.85,0)],
    "stau6":     [(5,.82,0)],
    "stau7":     [(7,.82,0)],
    "stau8":     [(5,.825,0)],
    "stau9":     [(1,.805,0)],
    "stau10":    [(7,.79,0)],
    "stau11":    [(1,.78,0)],
    "stau12":    [(7,.815,0)],
    "blitz1":    [(5,.835,0)],
    "blitz2":    [(6,.86,0)],
    "blitz3":    [(5,.83,0)],
    "blitz4":    [(1,.84,0)],
    "blitz5":    [(7,.83,0)],
    "blitz6":    [(1,.81,0)],
    "blitz7":    [(7,.82,0)],
    # Probefahrt and the seven time-based grades.
    "rang0":  [(5, .88, 0)],
    "rang0b": [(5, .86, 0)],
    "rang1":  [(7, .91, 190), (1, .84, 0)],
    "rang1b": [(5, .845, 0)],
    "rang2":  [(3, .88, 185), (5, .85, 0)],
    "rang2b": [(3, .855, 190), (0, .875, 0)],
    "rang3":  [(0, .87, 185), (2, .85, 0)],
    "rang3b": [(4, .865, 170), (5, .87, 0)],
    "rang4":  [(6, .86, 175), (5, .825, 0)],
    "rang4b": [(3, .825, 160), (3, .825, 0)],
    "rang5":  [(3, .92, 170), (7, .85, 155), (5, .94, 0)],
    "rang5b": [(4, .89, 178), (0, .84, 0)],
    "rang6":  [(7, .865, 0)],
    "rang6b": [(7, .845, 180), (0, .84, 0)],
    "rang7":  [(3, .87, 235), (2, .88, 0)],
    "rang7b": [(3, .85, 0)],
}

# Pitch and articulation relax at the end of the thought. Avoid a
# mechanical uniform speed/pitch change over the whole recording.
CONTOURS = {
    0: [.984, .98, .97, .956, .94],
    1: [1., 1.015, .995, .965, .955],
    2: [.98, .97, .96, .945, .936],
    3: [1.01, .995, .994, .99, .98],
    4: [.99, .996, .99, .98, .965],
    5: [.985, .985, .977, .951, .925],
    6: [.994, .99, .98, .99, 1.014],
    7: [1., .994, 1.01, .99, .97],
}


def speak(voice, key, text):
    from piper_tts import SynthesisConfig

    spoken = (text.replace("jetzt Chefsache", "jetzt, Scheff-Sache")
              .replace("Gurt drin.", "[[ɡˈʊɐt drˈɪn.]]")
              .replace("Gebietsverkaufsleiter.", "[[ɡəbˈiːtsfɛrkˌaʊfslˌaɪtɐ.]]")
              .replace("Regionalleiter.", "[[reːɡi̯onˈaːllˌaɪtɐ.]]")
              .replace("delegieren.", "[[deːleɡˈiːrən.]]")
              .replace("’", "'").replace("Ja, ", "Ja ")
              .replace("TÜV", "Tühf").replace("passt's", "passts")
              .replace("spät's", "späts").replace("gibt's", "gibts"))
    rate = voice.config.sample_rate
    chunks = []
    cues = DIRECTION.get(key, [])
    phrases = re.split(r"(?<=[.!?])\s+", spoken)
    for i, phrase in enumerate(phrases):
        mood, pace, pause = cues[i] if i < len(cues) else (0, .87, 155)
        cfg = SynthesisConfig(speaker_id=mood, length_scale=pace, noise_scale=.55,
                              noise_w_scale=.42)
        for chunk in voice.synthesize(phrase, cfg):
            a = chunk.audio_float_array
            first, last = active(a)
            a = a[max(0, first-int(.032*rate)):last+int(.058*rate)].copy()
            ramp = np.linspace(0, 1, min(len(a)//2, int(.004*rate)))
            a[:len(ramp)] *= ramp
            a[-len(ramp):] *= ramp[::-1]
            contour = CONTOURS[mood]
            pitch = np.interp(np.linspace(0,1,len(a)), np.linspace(0,1,len(contour)), contour)
            times = np.cumsum(1/pitch)
            a = np.interp(np.arange(int(times[-1])), times, a)
            level = .115 if i == 0 else .104
            a *= level / max(.001, np.sqrt(np.mean(a*a)))
            chunks.extend([a, np.zeros(round(rate*(pause/1000 if i+1<len(phrases) else .08)))])
    dry = np.concatenate(chunks)
    # Very short reflections off the windscreen and dashboard.
    mix = dry.copy()
    for seconds, gain in [(.0027,.065), (.0071,.052), (.0115,-.043), (.022,.032)]:
        k = round(seconds*rate)
        mix[k:] += dry[:-k] * gain
    return mix.astype("<f4").tobytes(), rate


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
            audio, rate = speak(voice, key, lines[key])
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
