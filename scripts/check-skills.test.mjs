// Run: node scripts/check-skills.test.mjs  (self-check, no test framework needed)
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { problems } from "./check-skills.mjs";

const dir = mkdtempSync(join(tmpdir(), "vfx-skills-"));
const put = (rel, text) => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), text); };
const skill = (name, body = "# Skill\n", head = `name: ${name}\ndescription: Does one thing. Use when asked.\nlicense: MIT`) => {
  put(`${name}/SKILL.md`, `---\n${head}\n---\n\n${body}`);
  put(`${name}/LICENSE`, "MIT License\n");
};

try {
  // a folder of good skills, listed in the README, has no problems
  skill("vfx-a", "Hands off to [vfx-b](../vfx-b/SKILL.md).\n");
  skill("vfx-b");
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n");
  put("LICENSE", "MIT License\n");
  assert.deepEqual(problems(dir), []);

  // a name that doesn't match its folder is caught (agents install skills by folder, run them by name)
  skill("vfx-c", "# C\n", "name: vfx-cee\ndescription: Does one thing.\nlicense: MIT");
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n| [vfx-c](vfx-c/SKILL.md) | c |\n");
  assert.deepEqual(problems(dir), ["vfx-c: SKILL.md name is \"vfx-cee\", not the folder name"]);
  rmSync(join(dir, "vfx-c"), { recursive: true });

  // no SKILL.md, no description, no MIT license, no LICENSE file: each named once
  mkdirSync(join(dir, "vfx-d"));
  skill("vfx-e", "# E\n", "name: vfx-e");
  rmSync(join(dir, "vfx-e", "LICENSE"));
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n| [vfx-d](vfx-d/SKILL.md) | d |\n| [vfx-e](vfx-e/SKILL.md) | e |\n");
  assert.deepEqual(problems(dir), [
    "vfx-d: no SKILL.md",
    "vfx-e: SKILL.md has no description",
    "vfx-e: SKILL.md doesn't say license: MIT",
    "vfx-e: no LICENSE file",
    "README.md: link to vfx-d/SKILL.md goes nowhere",
  ]);
  rmSync(join(dir, "vfx-d"), { recursive: true }); rmSync(join(dir, "vfx-e"), { recursive: true });

  // a broken relative link (in a skill or the README) is caught; web links and #anchors are left alone
  skill("vfx-f", "See [voice](../vfx-voyce/SKILL.md), [docs](https://example.com) and [below](#steps).\n");
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n| [vfx-f](vfx-f/SKILL.md) | f |\nSee [license](LICENCE).\n");
  assert.deepEqual(problems(dir), ["vfx-f/SKILL.md: link to ../vfx-voyce/SKILL.md goes nowhere", "README.md: link to LICENCE goes nowhere"]);
  rmSync(join(dir, "vfx-f"), { recursive: true });

  // a skill the README doesn't list is caught (that table is how people find it), and so is a missing README
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n");
  assert.deepEqual(problems(dir), ["README.md doesn't list vfx-b"]);
  rmSync(join(dir, "README.md"));
  assert.deepEqual(problems(dir), ["no README.md"]);
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n");

  // the folder's own LICENSE is required too
  rmSync(join(dir, "LICENSE"));
  assert.deepEqual(problems(dir), ["no LICENSE in the skills folder"]);

  // a ": " inside an unquoted value breaks the YAML, and installers skip the skill without saying why
  skill("vfx-g", "# G\n", "name: vfx-g\ndescription: Turns a reel into video: two cards. Use when asked.\nlicense: MIT");
  skill("vfx-h", "# H\n", 'name: vfx-h\ndescription: "Quoted, so a colon: is fine."\nlicense: MIT');
  put("README.md", "| [vfx-a](vfx-a/SKILL.md) | a |\n| [vfx-b](vfx-b/SKILL.md) | b |\n| [vfx-g](vfx-g/SKILL.md) | g |\n| [vfx-h](vfx-h/SKILL.md) | h |\n");
  put("LICENSE", "MIT License\n");
  assert.deepEqual(problems(dir), ['vfx-g: SKILL.md description has ": " outside quotes, which breaks its YAML']);
  rmSync(join(dir, "vfx-g"), { recursive: true }); rmSync(join(dir, "vfx-h"), { recursive: true });

  // no skills folder at all is one plain problem, not a crash
  assert.deepEqual(problems(join(dir, "nope")), [`no skills folder at ${join(dir, "nope")}`]);

  console.log("check-skills ✓");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
