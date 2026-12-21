# 02: vfx-voice

**What to build:** Script to a voice file plus word timings, with ElevenLabs or the free voice (Kokoro, timed by whisper-cli), pauses on the big beats only, and a light enhancer. Bundles the word-timing script.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] The word-timing script turns an ElevenLabs alignment and a whisper-cli output into the same word list (tested)
- [x] A three-line script makes a voice file and timings that line up with it
