#!/usr/bin/env node
// Builds this long-form's index.html (16:9, one chapter per finished reel) from longform.json. See docs/long-form.md.
//   node build.mjs                → writes index.html and output/<name>/chapters.txt
//   node build.mjs --print-text   → prints the lines to voice (used by make.sh and the voice tools)
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../../scripts/longform.mjs";

build(dirname(fileURLToPath(import.meta.url)), process.argv.slice(2));
