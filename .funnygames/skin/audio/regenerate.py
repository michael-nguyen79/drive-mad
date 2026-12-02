#!/usr/bin/env python3
"""Regenerate the committed Drive Mad audio from checksum-verified archives."""

from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
import json
from math import cos, exp, sin, tau
from pathlib import Path
import struct
from subprocess import run
from tempfile import TemporaryDirectory
import wave
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
RATE = 24_000


def checked(data, expected, name):
    if sha256(data).hexdigest() != expected:
        raise ValueError(f"Audio checksum mismatch for {name}")
    return data


def source_bytes(source, directory):
    archive = directory / (source["pack"] + ".zip")
    member = source["member"]
    data = checked(archive.read_bytes(), source["archiveSha256"], archive)
    with ZipFile(BytesIO(data)) as pack:
        return checked(pack.read(member), source["sha256"], f"{archive}:{member}")


def band_noise(frames, seed, low_hz, high_hz):
    """Difference of two low-pass filters driven by fixed-seed noise."""
    alpha = 1 - exp(-tau * low_hz / RATE)
    beta = 1 - exp(-tau * high_hz / RATE)
    low = high = 0
    for _ in range(frames):
        seed = (1664525 * seed + 1013904223) & 0xFFFFFFFF
        noise = seed / (1 << 31) - 1
        low += alpha * (noise - low)
        high += beta * (noise - high)
        yield high - low


def engine(frames):
    # Whole cycles per buffer keep both the low exhaust pulses and the
    # higher mechanical rattle continuous at the native loop boundary.
    for frame in range(frames):
        phase = tau * frame / frames
        exhaust = (0.5 + 0.5 * cos(16 * phase + 0.22 * sin(2 * phase))) ** 5 - 0.24609375
        vibration = 0.20 * sin(8 * phase + 0.17) + 0.16 * sin(24 * phase + 0.8)
        mechanical = (
            0.055 * sin(53 * phase + 1.4)
            + 0.032 * sin(75 * phase + 0.1)
            + 0.028 * sin(106 * phase + 2.0)
            + 0.021 * sin(137 * phase)
            + 0.012 * sin(215 * phase + 1.0)
        )
        yield (0.84 + 0.16 * cos(3 * phase)) * (
            0.55 * exhaust + vibration + mechanical * (0.8 + 0.2 * cos(16 * phase + 1))
        )


def scrape(frames):
    for frame, grain in enumerate(band_noise(frames, 49, 370, 4600)):
        time = frame / RATE
        pressure = 0.64 + 0.25 * sin(tau * 18 * time) + 0.11 * cos(tau * 41 * time)
        edge = sin(tau * (465 * time + 44 * time * time)) * 0.033
        yield (grain * pressure + edge) * min(1, time * 38) * exp(-2.8 * time)


def squeak(frames):
    for frame, grit in enumerate(band_noise(frames, 91, 900, 6100)):
        time = frame / RATE
        phase = tau * (2510 * time - 3480 * time * time) + 0.42 * sin(tau * 28 * time)
        rubber = sin(phase) + 0.17 * sin(2 * phase)
        yield (0.46 * rubber + 0.32 * grit) * min(time * 100, 1) * exp(-13 * time)


def splash(frames):
    bubbles = ((0.019, 425, 0.38), (0.057, 285, 0.26), (0.099, 520, 0.18))
    for frame, spray in enumerate(band_noise(frames, 128, 150, 5800)):
        time = frame / RATE
        droplets = 0
        for start, pitch, level in bubbles:
            age = time - start
            if age > 0:
                droplets += (
                    level * min(1, age * 500) * exp(-69 * age)
                    * sin(tau * (pitch * age - 850 * age * age))
                )
        wash = spray * min(time * 180, 1) * exp(-13 * time)
        yield wash + droplets


SYNTHESIS = {"engine": engine, "scrape": scrape, "squeak": squeak, "splash": splash}


def sfx_bytes(clip, archives, ffmpeg):
    source = clip["source"]
    channels = clip["channels"]
    frames = clip["frames"]
    if "recipe" in source:
        checked((HERE / source["recipe"]).read_bytes(), source["sha256"], source["recipe"])
        samples = list(SYNTHESIS[source["generator"]](frames))
    else:
        result = run(
            [ffmpeg, "-v", "error", "-i", "pipe:0", "-ar", str(RATE), "-ac", str(channels),
             "-f", "f32le", "pipe:1"],
            input=source_bytes(source, archives), capture_output=True, check=True,
        )
        samples = [sample for (sample,) in struct.iter_unpack("<f", result.stdout)]

    samples = samples[:frames * channels]
    if source.get("generator") != "engine":
        fade_out = min(len(samples) // channels, round(RATE * 0.012))
        last_frame = len(samples) // channels - 1
        for index, sample in enumerate(samples):
            frame = index // channels
            in_gain = min(1, frame / 12)
            out_gain = min(1, (last_frame - frame) / fade_out)
            samples[index] = sample * in_gain * out_gain

    gain = 32767 * 10 ** (clip["peakDb"] / 20) / max(map(abs, samples))
    pcm = [round(sample * gain) for sample in samples]
    pcm.extend([0] * (frames * channels - len(pcm)))
    output = BytesIO()
    with wave.open(output, "wb") as wav:
        wav.setparams((channels, 2, RATE, frames, "NONE", "not compressed"))
        wav.writeframes(struct.pack(f"<{len(pcm)}h", *pcm))
    return output.getvalue()


def music_bytes(music, archives, ffmpeg):
    with TemporaryDirectory() as directory:
        output = Path(directory) / "level-1.mp3"
        run(
            [ffmpeg, "-v", "error", "-i", "pipe:0", *music["ffmpegArgs"], str(output)],
            input=source_bytes(music["source"], archives), check=True,
        )
        return output.read_bytes()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("archives", type=Path, help="directory containing the four pinned ZIP archives")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    args = parser.parse_args()
    manifest = json.loads((HERE / "sources.json").read_text())
    for clip in manifest["sounds"]:
        output = checked(sfx_bytes(clip, args.archives, args.ffmpeg), clip["sha256"], clip["file"])
        (HERE / clip["file"]).write_bytes(output)
    music = manifest["music"]
    output = checked(music_bytes(music, args.archives, args.ffmpeg), music["sha256"], music["file"])
    (HERE / music["file"]).write_bytes(output)


if __name__ == "__main__":
    main()
