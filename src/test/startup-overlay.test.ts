import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StartupOverlay } from '@/components/StartupOverlay';

const noop = () => {};

describe('StartupOverlay', () => {
  it('explains the setting, live loading progress, and opt-in tracking choice', () => {
    const html = renderToStaticMarkup(createElement(StartupOverlay, {
      open: true,
      engineLifecycle: 'ready',
      stagePrefetch: { status: 'loading', percent: 40, loadedFiles: 2, totalFiles: 5, currentLabel: 'Arthur Bell model' },
      minicoStatus: { phase: 'loading', percent: 55 },
      hasLocalMinico: true,
      overallPercent: 55,
      currentActivity: 'Prefetching arthur bell model…',
      allReady: false,
      canEnter: true,
      trackingConsent: 'unset',
      onSetTrackingConsent: noop,
      onEnter: noop,
    }));

    expect(html).toContain('Alderbrook Civic Hall');
    expect(html).toContain('Shelf B-2');
    expect(html).toContain('Prefetching arthur bell model');
    expect(html).toContain('Downloading 55%');
    expect(html).toContain('Allow tracking');
    expect(html).toContain('No thanks');
    expect(html).toContain('Off until you choose.');
    expect(html).toContain('Enter while loading');
    expect(html).not.toContain('Load Minico');
  });

  it('shows ready state and enabled tracking without leaking hidden controls', () => {
    const html = renderToStaticMarkup(createElement(StartupOverlay, {
      open: true,
      engineLifecycle: 'ready',
      stagePrefetch: { status: 'ready', percent: 100, loadedFiles: 5, totalFiles: 5, currentLabel: 'Ready' },
      minicoStatus: { phase: 'ready', saved: true },
      hasLocalMinico: true,
      overallPercent: 100,
      currentActivity: 'Case engine, scene assets, and AI witnesses are ready.',
      allReady: true,
      canEnter: true,
      trackingConsent: 'granted',
      onSetTrackingConsent: noop,
      onEnter: noop,
    }));

    expect(html).toContain('Enter Alderbrook Hall');
    expect(html).toContain('Ready (saved)');
    expect(html).toContain('Cached (5/5)');
    expect(html).toContain('Tracking enabled for this session.');
  });

  it('renders nothing when closed', () => {
    const html = renderToStaticMarkup(createElement(StartupOverlay, {
      open: false,
      engineLifecycle: 'ready',
      stagePrefetch: { status: 'ready', percent: 100, loadedFiles: 5, totalFiles: 5, currentLabel: 'Ready' },
      minicoStatus: { phase: 'ready', saved: true },
      hasLocalMinico: true,
      overallPercent: 100,
      currentActivity: 'Ready',
      allReady: true,
      canEnter: true,
      trackingConsent: 'denied',
      onSetTrackingConsent: noop,
      onEnter: noop,
    }));

    expect(html).toBe('');
  });
});
