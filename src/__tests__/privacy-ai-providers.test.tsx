/**
 * The privacy page names who writes the coach's replies (owner, 21 Nov 2026). Until then it named Pi Network
 * and "infrastructure providers" only — not that a person's words go to an AI provider at all.
 * It may promise only what the code does: tec-ai-service minimise.ts removes emails, links, handles, wallet
 * addresses, phone numbers and long numbers; the route stores nothing; a kept conversation is the person's choice.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import React from 'react';
import PrivacyPage from '../app/privacy/page';

const text = () => render(<PrivacyPage />).container.textContent ?? '';

describe("the privacy page — Life's AI coach", () => {
  // Tec-Life #155 rev. 5 / KB #305 §5.1 (8 Dec 2026): the page described the «orchestra» (tec-core-backend #541 —
  // still a Draft, not merged): OpenAI, a fallback to the other provider, danger only to Anthropic. The code in
  // production (tec-ai-service life-talk/providers.ts) sends to ONE provider chosen by LIFE_TALK_PROVIDER, with no
  // OpenAI and no fallback; production's attempt lines (7 Dec) show claude-haiku. The page says only that.
  it('names the one provider that writes the reply, and no other', () => {
    const t = text();
    expect(t).toMatch(/Anthropic/);
    expect(t).toMatch(/Claude/);
    expect(t).not.toMatch(/OpenAI|GPT|Groq|Gemini/);
  });

  it('says the words are not sent to another provider when it cannot answer — no fallback, no danger routing', () => {
    const t = text();
    expect(t).toMatch(/not sent to another provider/i);
    expect(t).not.toMatch(/sent to the other/i);
    expect(t).not.toMatch(/sent only to Anthropic/i);
  });

  it('says what is sent, what is removed first, and that TEC keeps the conversation only if you choose', () => {
    const t = text();
    expect(t).toMatch(/email addresses, links, phone numbers/);
    expect(t).toMatch(/not saved by TEC unless you choose to keep it/);
  });

  it("states Anthropic's training and retention terms with their exceptions — never «nothing is kept»", () => {
    const t = text();
    expect(t).toMatch(/does not use what is sent through its API to train its models/);
    expect(t).toMatch(/within 30 days/);
    expect(t).toMatch(/usage policy/i);
    expect(t).toMatch(/comply with the law/i);
    expect(t).toMatch(/safety and security/i);
    expect(t).not.toMatch(/never (kept|stored) by (the )?provider/i);
  });

  it('says TEC has no zero-data-retention agreement today', () => {
    expect(text()).toMatch(/TEC has no zero-data-retention agreement with Anthropic today/);
  });

  // The Console shows «Global routing»; where API inputs and outputs are STORED is not established (KB #305 §6 2a).
  it('says a request may be processed in any region, and names no country of storage', () => {
    const t = text();
    expect(t).toMatch(/may process a request in any region/);
    expect(t).not.toMatch(/stored in (the )?(United States|US|USA|America)/i);
  });
});

// The screen before the first conversation (21 Nov 2026, the owner's phone): it said the provider «does not
// keep it for us» — true under Groq's Zero Data Retention, not under Claude, and not under OpenAI. The screen
// still names no vendor (owner, 20 Oct 2026: "users don't need to know how we work"); the privacy page does.
import { sessionCopy } from '@/lib/life/session-copy';
import { LOCALES } from '@/lib/i18n';

describe('the intro screen says the same thing, in every language — without naming a vendor', () => {
  it('no longer says the provider keeps nothing', () => {
    expect(sessionCopy('en').introAi).toMatch(/does not train on it, but may keep it for a limited time/);
    expect(sessionCopy('en').introAi).not.toMatch(/does not keep it for us/);
    expect(sessionCopy('ar').introAi).toMatch(/قد يحتفظ به مدة محدودة/);
    expect(sessionCopy('ar').introAi).not.toMatch(/ولا يحتفظ به مزوّد النموذج/);
    for (const { code } of LOCALES) expect(sessionCopy(code).introAi, code).not.toMatch(/anthropic|openai|claude|gpt/i);
  });
});
