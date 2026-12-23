# 01: One long-form from two reels, end to end

**What to build:** Joe runs one command with a name and two or more finished reels and gets a 1920×1080 long-form: each reel plays as a chapter in the middle of the frame, stopped before its own call, with a side panel (chapter title and facts), a title card before each chapter, an intro and an outro card, and a `chapters.txt` for the YouTube description. No new voice yet: the cards hold for a fixed time.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The command makes the long-form's folder with its settings file and the same links a reel has
- [ ] Each chapter stops before its reel's call to follow or like (tested against a reel's real voice clips)
- [ ] The page is one 1920×1080 composition with unique ids; HyperFrames lint has no errors
- [ ] It renders to the long-form's output folder as its one video, at about -14 LUFS
- [ ] `chapters.txt` starts at 0:00 and lists every chapter
