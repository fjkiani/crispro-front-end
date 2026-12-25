/**
 * CI guard: banned production copy must never return to src/ (excluding tests/fixtures).
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CLINICAL_TEST_REGISTRY } from '../constants/clinicalTestRegistry';
import { SIGNAL_DEFINITIONS } from '../constants/kill-chain/signalDefinitions';
import { SIGNAL_TEST_SLUG } from '../components/ayesha/profile/profileUtils';

const SRC_ROOT = join(process.cwd(), 'src');

const BANNED_SUBSTRINGS = [
  'Resistance monitoring not yet integrated',
  'SL pipeline (v1)',
  'AYESHA_FALLBACK',
  'FALLBACK_COHORT',
  'MOCK EVO2 SIMULATION',
  '100% validation rate',
  'Jan 12, 2026',
  '7577120',
  'Patient reports completing 4 cycles of Carboplatin/Bevacizumab (Last dose 1/27/26)',
  'No Mechanistic Vulnerability',
  'VEP is based on a MOCK',
  'predicted_percent_efficacy: 85, confidence: 0.9, drug: \'Olaparib\'',
];

const SKIP_DIR = new Set(['__tests__', 'fixtures', 'test', 'mocks']);

function walkFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (SKIP_DIR.has(name)) continue;
      walkFiles(full, out);
      continue;
    }
    if (!/\.(jsx?|tsx?|mjs|cjs)$/.test(name)) continue;
    if (/\.test\.|\.spec\./.test(name)) continue;
    out.push(full);
  }
  return out;
}

describe('antiLandmineGuard', () => {
  it('has no banned landmine strings under production src/', () => {
    const files = walkFiles(SRC_ROOT);
    const violations = [];

    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const banned of BANNED_SUBSTRINGS) {
        if (text.includes(banned)) {
          violations.push({ file: relative(SRC_ROOT, file), banned });
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('emits only registry-backed test/monitor slugs from kill-chain maps', () => {
    const emitted = new Set();
    for (const [id, def] of Object.entries(SIGNAL_DEFINITIONS)) {
      const mapped = SIGNAL_TEST_SLUG[id];
      if (mapped) emitted.add(mapped);
      else if (def?.slug) emitted.add(def.slug);
    }

    const missing = [...emitted].filter((slug) => !CLINICAL_TEST_REGISTRY[slug]);
    expect(missing).toEqual([]);
  });
});