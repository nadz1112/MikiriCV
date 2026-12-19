// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('initNetworkListeners', () => {
  beforeEach(() => {
    vi.resetModules();
    delete window.Capacitor;
  });

  it('handles synchronous Capacitor Network.addListener return handle without throwing', async () => {
    let listenerCb: ((status: { connected: boolean }) => void) | undefined;
    window.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => 'android',
      Plugins: {
        Network: {
          getStatus: () => Promise.resolve({ connected: true, connectionType: 'wifi' }),
          addListener: (_eventName, listener) => {
            listenerCb = listener;
            return { remove: () => Promise.resolve() };
          },
        },
      },
    };

    const { initNetworkListeners, useNetworkStore } = await import('./networkStore');
    expect(() => initNetworkListeners()).not.toThrow();

    await Promise.resolve();
    expect(useNetworkStore.getState().isOnline).toBe(true);

    listenerCb?.({ connected: false });
    expect(useNetworkStore.getState().isOnline).toBe(false);

    listenerCb?.({ connected: true });
    expect(useNetworkStore.getState().isOnline).toBe(true);
  });
});
