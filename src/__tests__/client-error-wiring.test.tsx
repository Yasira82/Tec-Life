import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { render } from '@testing-library/react';

// F2's wiring: where errors are caught, each one reaches reportClientError.
//  · ErrorBoundary (root layout) stops a render error — it never reaches window.onerror — so it reports it itself;
//  · ClientErrorReporter (root layout) installs the window listeners, once;
//  · the redesign marks the page («data-life-design=new») so a report says which design was on the screen.

const report = vi.fn();
const install = vi.fn(() => () => undefined);
vi.mock('@/lib-client/observability/clientErrors', () => ({
  reportClientError: (...a: unknown[]) => report(...a),
  installClientErrorListeners: () => install(),
  useDesignMarker: (d: string) => { document.documentElement.dataset.lifeDesign = d; },
}));

import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ClientErrorReporter } from '@/components/ClientErrorReporter';

function Boom(): never { throw new TypeError('render failed'); }

describe('F2 wiring', () => {
  beforeEach(() => { report.mockClear(); install.mockClear(); vi.spyOn(console, 'error').mockImplementation(() => undefined); });

  it('ErrorBoundary reports the render error it caught, as «boundary», and still shows its fallback', () => {
    const { getByText } = render(<ErrorBoundary><Boom /></ErrorBoundary>);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0]?.[0]).toBeInstanceOf(TypeError);
    expect(report.mock.calls[0]?.[1]).toBe('boundary');
    expect(getByText('Try Again')).toBeTruthy();
  });

  it('ClientErrorReporter installs the listeners and renders nothing', () => {
    const { container } = render(<ClientErrorReporter />);
    expect(install).toHaveBeenCalledTimes(1);
    expect(container.innerHTML).toBe('');
  });

  it('the root layout mounts the reporter outside the boundary, and the redesign marks the page', () => {
    const layout = readFileSync('src/app/layout.tsx', 'utf8');
    expect(layout).toMatch(/import \{ ClientErrorReporter \} from '@\/components\/ClientErrorReporter'/);
    expect(layout).toMatch(/<ClientErrorReporter \/>[\s\S]*<ErrorBoundary>/);
    const shell = readFileSync('src/app/app/redesign/NewApp.tsx', 'utf8');
    expect(shell).toMatch(/useDesignMarker\('new'\)/);
  });
});
