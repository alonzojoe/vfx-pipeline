#!/usr/bin/env node
// Checks the public skills in skills/ (the Clipfora layout): every skill has a SKILL.md whose name matches its folder,
// a description, license: MIT and its own LICENSE; relative links resolve; skills/README.md lists every skill.
// A frontmatter value with ": " outside quotes is caught too: installers skip such a skill without failing.
//   node scripts/check-skills.mjs [skills-dir]     exit 1 and one line per problem when something is wrong
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const front = (text) => {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  return Object.fromEntries((m?.[1] || "").split("\n").map((l) => l.match(/^(\w[\w-]*):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
};

/** Relative markdown links in a file that point at nothing (web links and #anchors are skipped). */
function brokenLinks(file, label) {
  const links = [...readFileSync(file, "utf8").matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1]);
  return links.filter((l) => !/^[a-z]+:/i.test(l) && !l.startsWith("#") && !existsSync(join(dirname(file), l.split("#")[0])))
    .map((l) => `${label}: link to ${l} goes nowhere`);
}

/** Every problem in a skills folder, as one readable line each ([] = good). */
export function problems(dir) {
  if (!existsSync(dir)) return [`no skills folder at ${dir}`];
  const out = [];
  const skills = readdirSync(dir).filter((n) => statSync(join(dir, n)).isDirectory() && !n.startsWith("."));
  for (const name of skills) {
    const f = join(dir, name, "SKILL.md");
    if (!existsSync(f)) { out.push(`${name}: no SKILL.md`); continue; }
    const meta = front(readFileSync(f, "utf8"));
    if (meta.name !== name) out.push(`${name}: SKILL.md name is "${meta.name || ""}", not the folder name`);
    if (!meta.description) out.push(`${name}: SKILL.md has no description`);
    for (const [k, v] of Object.entries(meta)) if (!/^["']/.test(v) && /:\s/.test(v)) out.push(`${name}: SKILL.md ${k} has ": " outside quotes, which breaks its YAML`);
    if (meta.license !== "MIT") out.push(`${name}: SKILL.md doesn't say license: MIT`);
    if (!existsSync(join(dir, name, "LICENSE"))) out.push(`${name}: no LICENSE file`);
    out.push(...brokenLinks(f, `${name}/SKILL.md`));
  }
  const readme = join(dir, "README.md");
  if (!existsSync(readme)) out.push("no README.md");
  else {
    out.push(...brokenLinks(readme, "README.md"));
    const text = readFileSync(readme, "utf8");
    for (const name of skills) if (!text.includes(`(${name}/SKILL.md)`)) out.push(`README.md doesn't list ${name}`);
  }
  if (!existsSync(join(dir, "LICENSE"))) out.push("no LICENSE in the skills folder");
  return out;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = resolve(process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), "..", "skills"));
  const p = problems(dir);
  for (const line of p) console.log(`✗ ${line}`);
  console.log(p.length ? `skills: ${p.length} problem(s)` : "skills ✓");
  process.exit(p.length ? 1 : 0);
}
