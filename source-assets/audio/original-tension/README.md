# Original interview tension bed

Original, procedurally synthesized music created for The Empty Plinth. No sampled recording, external music, referenced melody, or third-party musical material. Generated source, PCM master, and measurements are provided for the project's use and future editing; no separate third-party audio license or attribution is required. The existing supplied audio masters remain untouched.

Runtime asset: `public/audio/tension.mp3`, mono, 32kHz, 48kbps MP3, 12.000-second gapless decoded duration, 72,620 bytes. The optional musical texture is used only while the current witness is actually being interviewed for at least 1.2 seconds. It never loads during initial room entry and uses the same user mute/foreground constraints as the other sounds. A failed or cancelled load cannot play after the response.

Reproduce with Python 3 and NumPy: run `python compose-tension.py` from this directory. It creates the master and compact MP3 using FFmpeg. Run `python measure.py /path/to/the-empty-plinth` to generate measurements and comparative 12-second illustrative mixes from the existing supplied room/send/reply assets; these are not live game recordings.

- Master-to-decoded correlation: 0.9999996.
- Encoded peak: −13.28 dBFS; intended layer gain 0.095 (near −42–46 dBFS RMS).
- Decoded seam delta 0.00001096, below interior sample-difference p99.9 of 0.007335.
- During sampled wait: existing room −43.19 dBFS RMS; the original bed −45.82; combined −41.30.
- Illustrative whole scene peak unchanged at −13.09 dBFS (−36.8→−36.5 integrated LUFS).
- Objective media validation, not a physical-device or subjective listening claim.
