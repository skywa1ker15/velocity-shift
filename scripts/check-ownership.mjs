#!/usr/bin/env node
/**
 * Ownership check for the parallel-development workflow (docs/parallel-development/).
 *
 *   node scripts/check-ownership.mjs <branch> [base]   files the branch changed vs base (default main)
 *   node scripts/check-ownership.mjs --coverage         every tracked source file has an owner
 *
 * For a branch it sorts every changed file into:
 *   own        the branch's own files
 *   approval   lead-owned files: allowed only with lead approval (named in the branch's report)
 *   regions    shared files split into owned regions (src/app/Game.ts): review the hunks
 *   foreign    another specialist's files: a violation unless agreed in writing
 *   generated  regenerate after merging (npm run gen:slots), never hand-merge
 *   unowned    no owner at all: add one to ownership.json
 * Exit code 1 when there are foreign or unowned files. No dependencies.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const map = JSON.parse(
  readFileSync(new URL('../docs/parallel-development/ownership.json', import.meta.url), 'utf8'),
);
const owners = Object.entries(map.owners).sort((a, b) => b[0].length - a[0].length);

/** Owner of a path: the longest matching prefix. */
export function ownerOf(path) {
  for (const [prefix, owner] of owners) if (path === prefix || path.startsWith(prefix)) return owner;
  return null;
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

function coverage() {
  const files = git('ls-files').split('\n').filter(Boolean);
  const missing = files.filter((f) => !ownerOf(f));
  if (missing.length) {
    console.log('Files with no owner:\n  ' + missing.join('\n  '));
    process.exit(1);
  }
  const counts = {};
  for (const f of files) counts[ownerOf(f)] = (counts[ownerOf(f)] ?? 0) + 1;
  console.log(`All ${files.length} tracked files have an owner.`);
  for (const [o, n] of Object.entries(counts).sort()) console.log(`  ${o.padEnd(13)} ${n}`);
}

function check(branch, base = 'main') {
  const me = map.branches[branch];
  if (!me) {
    console.log(`Unknown branch ${branch}. Known: ${Object.keys(map.branches).join(', ')}`);
    process.exit(2);
  }
  const mergeBase = git('merge-base', base, branch);
  const changed = git('diff', '--name-only', mergeBase, branch).split('\n').filter(Boolean);
  const groups = { own: [], approval: [], regions: [], foreign: [], generated: [], unowned: [] };
  for (const f of changed) {
    const o = ownerOf(f);
    if (!o) groups.unowned.push(f);
    else if (o === me) groups.own.push(f);
    else if (o === 'lead') groups.approval.push(f);
    else if (o === 'regions') groups.regions.push(f);
    else if (o === 'generated') groups.generated.push(f);
    else groups.foreign.push(`${f}  (owned by ${o})`);
  }
  console.log(`${branch} (${me}) vs ${base}: ${changed.length} files changed`);
  for (const [k, list] of Object.entries(groups)) {
    if (!list.length) continue;
    console.log(`\n${k.toUpperCase()} (${list.length})`);
    for (const f of list) console.log('  ' + f);
  }
  if (groups.regions.length)
    console.log(
      map.gameRegions[me]
        ? `\nReview the Game.ts hunks: only gameRegions.${me} (ownership.json) is this branch's.`
        : `\nThis branch has no Game.ts region: every Game.ts change needs lead approval.`,
    );
  if (groups.generated.length)
    console.log('\nGenerated files changed: re-run npm run gen:slots after the merge.');
  if (groups.foreign.length || groups.unowned.length) {
    console.log('\nNOT READY: foreign or unowned files changed.');
    process.exit(1);
  }
  console.log('\nOwnership OK' + (groups.approval.length ? ' (lead-approval files listed above)' : '') + '.');
}

const [arg, base] = process.argv.slice(2);
if (!arg) {
  console.log('usage: node scripts/check-ownership.mjs <branch> [base] | --coverage');
  process.exit(2);
} else if (arg === '--coverage') coverage();
else check(arg, base);
