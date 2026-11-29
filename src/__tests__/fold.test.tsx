/**
 * Every fold in the redesign says it opens (owner, Pi Browser, 29 Nov 2026: «حسب التطبيق» read as a heading
 * over an empty space — a flex <summary> loses the browser's disclosure triangle).
 */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import React from 'react';
import { Fold } from '../app/app/redesign/Fold';

afterEach(() => cleanup());

describe('Fold', () => {
  it('closed: the arrow ⌄ beside the label, hidden from assistive tech; the content not open', () => {
    render(<Fold testId="f" label="By app"><p>inside</p></Fold>);
    const details = screen.getByTestId('f') as HTMLDetailsElement;
    expect(details.tagName).toBe('DETAILS');
    expect(details.open).toBe(false);
    const arrow = screen.getByTestId('arrow-f');
    expect(arrow.textContent).toBe('⌄');
    expect(arrow.getAttribute('aria-hidden')).toBe('true');
    expect(arrow.closest('summary')!.textContent).toBe('By app⌄');
  });

  it('opened: the arrow turns ⌃; closed again: ⌄', async () => {
    render(<Fold testId="f" label="By app"><p>inside</p></Fold>);
    const details = screen.getByTestId('f') as HTMLDetailsElement;
    details.open = true; fireEvent(details, new Event('toggle'));
    await waitFor(() => expect(screen.getByTestId('arrow-f').textContent).toBe('⌃'));
    details.open = false; fireEvent(details, new Event('toggle'));
    await waitFor(() => expect(screen.getByTestId('arrow-f').textContent).toBe('⌄'));
  });
});
