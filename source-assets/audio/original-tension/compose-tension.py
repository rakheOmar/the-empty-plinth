from pathlib import Path
import math
import subprocess
import wave
import numpy as np

OUT = Path(__file__).parent
RATE, SECONDS = 32000, 12
N = RATE * SECONDS
t = np.arange(N, dtype=np.float64) / RATE
phase = 2 * np.pi * t / SECONDS

def resonator(bin_number, phase_offset, amplitude, swell):
    theta = bin_number * phase + phase_offset + .11 * np.sin(3 * phase + phase_offset)
    envelope = .77 + .15 * np.sin(phase + swell) + .08 * np.cos(2 * phase - swell)
    return amplitude * envelope * (
        np.sin(theta) + .17 * np.sin(2 * theta + .4) + .035 * np.sin(3 * theta - .7)
    )

# Every frequency and modulation is an integer harmonic of the loop period.
# Original non-melodic spectral cluster; no sampled instruments or referenced work.
bed = (
    resonator(795, .31, .20, .12)
    + resonator(1590, 1.18, .37, 1.3)
    + resonator(1595, .72, .065, 2.1)
    + resonator(2378, 2.22, .20, 3.6)
    + resonator(3375, 1.91, .12, 4.3)
    + resonator(4264, .46, .06, 5.1)
)
bed -= bed.mean()
edge = int(RATE * .018)
window = .5 - .5 * np.cos(np.linspace(0, np.pi, edge))
bed[:edge] *= window
bed[-edge:] *= window[::-1]
bed *= 10**(-22 / 20) / np.sqrt(np.mean(bed * bed))
assert np.max(np.abs(bed)) < .4

with wave.open(str(OUT / 'tension.wav'), 'wb') as f:
    f.setnchannels(1)
    f.setsampwidth(2)
    f.setframerate(RATE)
    f.writeframes(np.round(bed * 32767).astype('<i2').tobytes())

subprocess.run([
    'ffmpeg', '-nostdin', '-v', 'error', '-y', '-i', str(OUT / 'tension.wav'),
    '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '48k',
    str(OUT / 'tension.mp3'),
], check=True)
