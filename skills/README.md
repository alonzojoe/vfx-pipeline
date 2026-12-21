# vfx skills

Skills that teach a coding agent, such as Claude Code, to make short explainer reels the vfx way: two comparisons of things people mix up, a real example for each, the creator's own line, word-timed cards and captions. They work without the rest of this repository, on your own computer, with free tools.

| Skill | What it does |
| --- | --- |
| [vfx-reel](vfx-reel/SKILL.md) | Picks two comparisons and writes the script, then hands off to the others |
| [vfx-voice](vfx-voice/SKILL.md) | Speaks the script, free or with ElevenLabs, and times every word |
| [vfx-scenes](vfx-scenes/SKILL.md) | Builds the cards, arrow, avatar, captions and hook, and renders 1080x1920 |
| [vfx-sound](vfx-sound/SKILL.md) | Adds sound effects made by code under the voice, and sets the loudness to -14 LUFS |
| [vfx-review](vfx-review/SKILL.md) | Checks the export, every frame and the originality rules before posting |

## Install

```bash
npx skills add https://github.com/alonzojoe/vfx-pipeline/tree/main/skills
```

Or copy the folders into `~/.claude/skills`. Install them all: reel hands over to the others.

On a Mac, the tools they use come from `brew install ffmpeg node whisper-cpp python@3.12`. The free voice downloads its models once, about 500 MB, and the voice skill says how.

## Try it

> Make a reel: venom vs poison, and lava vs magma.

> Make a "what's the difference" reel about two money terms people mix up.

Use only pictures, voices and sounds you own or are allowed to use.

## License

The skills in this folder are under the [MIT license](LICENSE). It does not cover the rest of the repository.
