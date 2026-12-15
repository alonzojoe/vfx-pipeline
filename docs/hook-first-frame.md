# The hook frame: what viewers see before they swipe

YouTube said about half of the channel's Shorts viewers swipe away (28 days to Dec 2, 2026). Facebook viewers watched
4–7 s of a ~40 s reel. The swipe is decided in the first second, and **frame 0 is also the cover** that YouTube and
TikTok show in the feed and on the channel page. So frame 0 has to carry the hook.

![Before and after: frame 0 and 6 s of the hurricane reel](screenshots/hook-before-after.jpg)

## What was wrong (hurricane reel, Dec 15)

- **Frame 0 was empty paper.** It showed a small sticker and the handle. The hook scene popped in from nothing at 0.0 s,
  so the first frame (and the cover) had no hook at all: **0%** "content" in the top part of the frame.
- **The hook was small caption text** in the middle of the frame, three words at a time, over a pale scene.
- **Cards were 40% blank white** until their facts popped in on the spoken word.

## What the builder does now (`hyperframes/_template/build.mjs`)

| | How |
|---|---|
| **Hook scene on frame 0** | A scene that starts at 0 s (`"intro"`) is already there and fully drawn on the first frame, and only settles (scale 1.05 → 1). Scenes later in the reel still pop in and sketch themselves. |
| **Hook headline** | Big Fredoka Bold words above the scene from frame 0 to the end of the hook lines, sized to 2 lines (≈ 0.6 em per character over 940 px). By default it's the hook line, with the card names in orange. `"hook": "Snakes aren't *poisonous*!"` in script.json sets your own words (`*word*` = orange); `"hook": false` turns it off. Each orange word bumps when the voice says it. The hook words aren't repeated as captions. |
| **"?" teasers on the cards** | A fact that pops in later shows its label with an orange **?** until then ("Where: ?"). On the spoken word only the "?" turns into the answer. The label stays put, so nothing is shown twice. |
| **Faster rebuilds** | Sound durations are kept between builds (`$TMPDIR/vfx-sfx-durations.json`, keyed by path + size + modified time). Rebuilding the hurricane reel went from 1.4 s to 60 ms, with byte-identical output. |

## The check (`./scripts/review.sh`, REPORT.md)

"Hook on screen at frame 0" counts the content pixels (ink, colour, headline, scene) in the top 1000 px of the first
frame. Paper texture alone scores 0%. It fails under **8%**. The hurricane reel scored 0% before and 26% after.

## Writing hooks that work with it

- Keep the hook line short. It becomes the headline, and ≤ ~45 characters stays big (2 lines at ~70 px).
- Put the surprise in the words: "Snakes aren't poisonous." beats "Today we compare venom and poison."
- Use `"hook"` when the spoken line is long: the headline can be the short version of what the voice says.
