/**
 * Paper 72 demo — chain inequality validation tests.
 *
 *   K_sem(x) ≤ K(x | C) ≤ K(x)
 *
 * Tests assert the inequality holds on all 5 distributed samples, plus
 * basic invariants (sizes positive, dictionary loaded, JSON-parseable seed).
 */

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";
import { execSync } from "node:child_process";

const ROOT = __dirname;
const SAMPLES = path.join(ROOT, "samples");
const CTX = path.join(ROOT, "context", "rei-context-mini.txt");

let passed = 0;
let failed = 0;
function assert(cond: boolean, msg: string) {
  if (cond) passed++;
  else {
    failed++;
    console.error(`  FAIL: ${msg}`);
  }
}

// Sanity: required files exist
assert(fs.existsSync(SAMPLES), "samples/ exists");
assert(fs.existsSync(CTX), "context dictionary exists");
const C = fs.readFileSync(CTX);
assert(C.length > 100 && C.length < 8000, `context size in 100..8000 bytes (got ${C.length})`);

// Run demo and parse output
const out = execSync(`npx tsx ${path.join(ROOT, "demo.ts")}`, { encoding: "utf-8", cwd: ROOT });
assert(out.includes("Paper 72"), "demo banner present");
assert(out.includes("Chain  K_sem ≤ K(x|C) ≤ K(x) holds for all samples? YES"), "chain holds globally");

// Per-sample chain check
const sampleFiles = fs.readdirSync(SAMPLES).filter((f) => f.endsWith(".txt")).sort();
assert(sampleFiles.length === 5, "5 samples present");

for (const f of sampleFiles) {
  const text = fs.readFileSync(path.join(SAMPLES, f), "utf-8");
  const orig = Buffer.byteLength(text, "utf-8");
  const K = zlib.deflateRawSync(Buffer.from(text, "utf-8"), { level: 9 }).length;
  const Kc = zlib.deflateRawSync(Buffer.from(text, "utf-8"), { level: 9, dictionary: C }).length;
  // Each sample independently must satisfy K(x|C) ≤ K(x)
  assert(Kc <= K, `${f}: K(x|C) ≤ K(x): ${Kc} ≤ ${K}`);
  // K should be strictly less than original (compressible text)
  assert(K < orig, `${f}: K(x) < orig: ${K} < ${orig}`);
  // Sanity: non-zero
  assert(orig > 0 && K > 0 && Kc > 0, `${f}: positive sizes`);
}

// Additional: dictionary actually helps (average reduction > 0)
let totalK = 0, totalKc = 0;
for (const f of sampleFiles) {
  const text = fs.readFileSync(path.join(SAMPLES, f), "utf-8");
  totalK += zlib.deflateRawSync(Buffer.from(text, "utf-8"), { level: 9 }).length;
  totalKc += zlib.deflateRawSync(Buffer.from(text, "utf-8"), { level: 9, dictionary: C }).length;
}
const avgReduction = (totalK - totalKc) / totalK;
assert(avgReduction > 0, `dictionary provides reduction (got ${(avgReduction * 100).toFixed(1)}%)`);
assert(avgReduction < 0.5, `dictionary reduction modest as expected (got ${(avgReduction * 100).toFixed(1)}%)`);

// Verify expected averages from the paper (within tolerance)
const ratioMatch = out.match(/K_sem\/K=(\d+\.\d+)%/);
assert(ratioMatch !== null, "K_sem/K average parseable");
if (ratioMatch) {
  const ratio = parseFloat(ratioMatch[1]);
  assert(ratio > 30 && ratio < 60, `K_sem/K average in expected band 30-60%: got ${ratio}%`);
}

console.log(`\nPaper 72 chain tests: ${passed} passed, ${failed} failed`);
console.log(`  Average dict reduction K(x|C)/K = ${((1 - avgReduction) * 100).toFixed(1)}%`);
if (failed > 0) process.exit(1);
