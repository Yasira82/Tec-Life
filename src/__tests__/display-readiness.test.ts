/**
 * C0's `display_readiness` (owner decision, 29 Nov 2026 — KB audits/GOAL_MEASUREMENT_SPEC_v1.0_2026-11-29.md
 * §17): whether an observation may be shown, and how cautiously — NOT the quality of the evidence.
 *   • C-47 §10's five evidence statuses stay five, and none is a value of this field;
 *   • the old field `evidence_status` is gone;
 *   • no module but observation.ts reads it — so it cannot enter scoring, ranking, a verdict or an automated
 *     decision without this test failing first.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DISPLAY_READINESS, displayReadiness, makeObservation, canShow } from '@/lib/life/observation';

/**
 * C-47 §10 — the evidence statuses, five, with no synonyms.
 *
 * Copied, on purpose, from its ONLY source: yasira82/tec-knowledge-base
 * `knowledge-base/C-47_Kernel_Spec_Architecture_Binding.md` §10 («Evidence status — the shared words»),
 * as on main on 2026-11-29. No code anywhere defines them — not this app, not @yasser172/tec-sdk, not
 * tec-core-backend (checked 2026-11-29) — so there is no definition in code this test could import (owner
 * review of #142). If the Kernel's list ever changes, this copy must change with it; the KB's drift check
 * (scripts/check-drift.py) is where a code↔KB comparison of this list would belong, once the list exists
 * in code.
 */
const KERNEL_EVIDENCE_STATUSES = ['verified', 'partial', 'stale', 'insufficient', 'unknown'];

const SRC = join(__dirname, '..');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? (f === '__tests__' ? [] : files(p)) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});

describe('display_readiness is not an evidence status', () => {
  it('its values are exactly not_enough and preliminary', () => {
    expect([...DISPLAY_READINESS].sort()).toEqual(['not_enough', 'preliminary']);
  });

  it('none of its values is one of C-47 §10’s five statuses, and the five are still five', () => {
    expect(KERNEL_EVIDENCE_STATUSES).toHaveLength(5);
    for (const v of DISPLAY_READINESS) expect(KERNEL_EVIDENCE_STATUSES).not.toContain(v);
  });

  it('an observation carries display_readiness and no evidence_status', () => {
    const o = makeObservation({ kind: 'memory', method: 'helped', value: null, now: new Date('2026-11-29T10:00:00Z'),
      period: { from: '2026-11-01', to: '2026-11-29' }, source_records: [{ kind: 'summary', id: 's1', day: '2026-11-20' }] });
    expect(o.display_readiness).toBe('preliminary');
    expect('evidence_status' in o).toBe(false);
  });

  it('every value it can return is in the fixed list', () => {
    for (const g of [[5, 5], [4, 9], [], [0, 0], [9, 9, 9]]) expect(DISPLAY_READINESS).toContain(displayReadiness(g));
  });

  it('it only gates showing: not_enough hides a Pattern, preliminary shows it — nothing else is derived from it', () => {
    const base = { kind: 'pattern' as const, review_at: '2026-12-06T10:00:00.000Z' };
    const now = new Date('2026-11-30T10:00:00Z');
    expect(canShow({ ...base, display_readiness: 'not_enough' }, now)).toBe(false);
    expect(canShow({ ...base, display_readiness: 'preliminary' }, now)).toBe(true);
  });
});

describe('no module but observation.ts reads it — so it cannot enter scoring, ranking or a decision', () => {
  it('display_readiness / displayReadiness / DISPLAY_READINESS appear only in src/lib/life/observation.ts', () => {
    const readers = files(SRC)
      .filter((f) => /display_readiness|displayReadiness|DISPLAY_READINESS|DisplayReadiness/.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f).split('\\').join('/'));
    expect(readers).toEqual(['lib/life/observation.ts']);
  });

  it('the old name is gone from the source', () => {
    const left = files(SRC).filter((f) => /evidence_status|evidenceStatus|EvidenceStatus/.test(readFileSync(f, 'utf8')));
    expect(left).toEqual([]);
  });
});
