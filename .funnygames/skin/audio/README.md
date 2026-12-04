# Drive Mad replacement audio

The 15 files in `sfx/` preserve the native virtual paths, 24 kHz PCM encoding, channel counts and frame counts. The engine, scrape, tire squeak and splash were synthesized for this project from oscillators and fixed-seed noise. The other effects use Kenney Impact Sounds, Interface Sounds and Music Jingles. The manifest records the selected member, original archive and output hashes. [CC0 source notices](licenses/)

The gameplay loop is Juhani Junkala's **Level 1**, encoded as stereo MP3 at 32 kHz and 64 kbps. The 594,810-byte file decodes to the full 74.254-second source duration and measures −26.7 LUFS integrated and −16.4 dBTP. The 19 dB attenuation is baked into the encoding for consistent playback on mobile. The loop's decoded wraparound step is 0.0037 full scale, smaller than the nearby sample steps. [5 Chiptunes (Action)](https://opengameart.org/content/5-chiptunes-action)

To regenerate, put the four source ZIPs in one directory named by their pack IDs in `sources.json`, such as `5-chiptunes-action.zip`. Use Python 3 and FFmpeg 9.1 with libmp3lame. The script validates the archive, source and output checksums before replacing each output. CI reads the committed assets directly.

```sh
python3 .funnygames/skin/audio/regenerate.py /path/to/audio-archives
```
