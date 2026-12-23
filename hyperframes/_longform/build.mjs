#!/usr/bin/env node
// Builds this long-form's index.html (16:9, one chapter per finished reel) from longform.json. See docs/long-form.md.
//   node build.mjs   → writes index.html and output/<name>/chapters.txt
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "../../scripts/longform.mjs";

build(dirname(fileURLToPath(import.meta.url)));
