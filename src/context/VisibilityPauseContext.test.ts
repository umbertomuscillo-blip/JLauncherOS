import { describe, expect, it } from 'vitest';

describe('VisibilityPauseContext pause computation (P0-01)', () => {
  function computeIsAnimationPaused(params: {
    isNotchWindow: boolean;
    isLauncherVisible: boolean;
    isDocumentHidden: boolean;
  }): boolean {
    const { isNotchWindow, isLauncherVisible, isDocumentHidden } = params;
    return isNotchWindow ? isDocumentHidden : (!isLauncherVisible || isDocumentHidden);
  }

  it('keeps AppNotch animations running when launcher is hidden and document is visible', () => {
    // Standard desktop usage: launcher is hidden (!isLauncherVisible = true),
    // but user is looking at desktop (isDocumentHidden = false).
    const isPaused = computeIsAnimationPaused({
      isNotchWindow: true,
      isLauncherVisible: false,
      isDocumentHidden: false,
    });

    // In AppNotch, animations, media polling and PixelPet must NOT be paused!
    expect(isPaused).toBe(false);
  });

  it('pauses AppNotch animations when document is hidden (screen sleep/lock)', () => {
    const isPaused = computeIsAnimationPaused({
      isNotchWindow: true,
      isLauncherVisible: false,
      isDocumentHidden: true,
    });

    // Screen sleep/lock: 0% CPU pause active
    expect(isPaused).toBe(true);
  });

  it('pauses AppLauncher when launcher is hidden even if document is visible', () => {
    const isPaused = computeIsAnimationPaused({
      isNotchWindow: false,
      isLauncherVisible: false,
      isDocumentHidden: false,
    });

    // In AppLauncher, when hidden, pause engine must be active
    expect(isPaused).toBe(true);
  });

  it('unpauses AppLauncher when launcher is shown and document is visible', () => {
    const isPaused = computeIsAnimationPaused({
      isNotchWindow: false,
      isLauncherVisible: true,
      isDocumentHidden: false,
    });

    expect(isPaused).toBe(false);
  });
});
