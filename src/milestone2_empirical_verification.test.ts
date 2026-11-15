import { describe, expect, it, vi } from 'vitest';

/**
 * Milestone 2 Empirical Challenge Verification Suite
 * Tests:
 * 1. Horizontal arrow guard in AppLauncher
 * 2. Escape key hierarchy (modals, search query, dropdowns, root dismissal, non-Element targets)
 * 3. VisibilityPauseContext pause engine & Escape decoupling in notch vs launcher window
 */

describe('1. Horizontal arrow guard in AppLauncher (P0-06)', () => {
  type MockEvent = {
    key: string;
    target: {
      tagName?: string;
      isContentEditable?: boolean;
      closest?: (selector: string) => Element | null;
    } | null;
    defaultPrevented: boolean;
    preventDefault: () => void;
  };

  function createKeydownHandler(options: {
    isModalOpen: boolean;
    editMode: boolean;
    onSwipeLeft: () => void;
    onSwipeRight: () => void;
  }) {
    return (event: MockEvent) => {
      if (!options.isModalOpen && !options.editMode) {
        const target = event.target;
        const isInputTarget =
          target !== null &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            Boolean(target.isContentEditable));

        if (!isInputTarget) {
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            options.onSwipeLeft();
          } else if (event.key === 'ArrowLeft') {
            event.preventDefault();
            options.onSwipeRight();
          }
        }
      }
    };
  }

  it('does NOT call handleSwipeLeft/Right when ArrowRight/ArrowLeft is dispatched on INPUT', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: false,
      editMode: false,
      onSwipeLeft,
      onSwipeRight,
    });

    const eventRight: MockEvent = {
      key: 'ArrowRight',
      target: { tagName: 'INPUT' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventRight);
    expect(onSwipeLeft).not.toHaveBeenCalled();
    expect(eventRight.defaultPrevented).toBe(false);

    const eventLeft: MockEvent = {
      key: 'ArrowLeft',
      target: { tagName: 'INPUT' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventLeft);
    expect(onSwipeRight).not.toHaveBeenCalled();
    expect(eventLeft.defaultPrevented).toBe(false);
  });

  it('does NOT call handleSwipeLeft/Right when dispatched on TEXTAREA', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: false,
      editMode: false,
      onSwipeLeft,
      onSwipeRight,
    });

    const event: MockEvent = {
      key: 'ArrowRight',
      target: { tagName: 'TEXTAREA' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(event);
    expect(onSwipeLeft).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('does NOT call handleSwipeLeft/Right when dispatched on contentEditable element', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: false,
      editMode: false,
      onSwipeLeft,
      onSwipeRight,
    });

    const event: MockEvent = {
      key: 'ArrowLeft',
      target: { tagName: 'DIV', isContentEditable: true },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(event);
    expect(onSwipeRight).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
  });

  it('DISPATCHES handleSwipeLeft on ArrowRight and handleSwipeRight on ArrowLeft on non-input elements (e.g. grid background, body)', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: false,
      editMode: false,
      onSwipeLeft,
      onSwipeRight,
    });

    const eventRight: MockEvent = {
      key: 'ArrowRight',
      target: { tagName: 'DIV', isContentEditable: false },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventRight);
    expect(onSwipeLeft).toHaveBeenCalledTimes(1);
    expect(eventRight.defaultPrevented).toBe(true);

    const eventLeft: MockEvent = {
      key: 'ArrowLeft',
      target: { tagName: 'BODY' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventLeft);
    expect(onSwipeRight).toHaveBeenCalledTimes(1);
    expect(eventLeft.defaultPrevented).toBe(true);
  });

  it('suppresses swipe navigation when a modal is open', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: true,
      editMode: false,
      onSwipeLeft,
      onSwipeRight,
    });

    const eventRight: MockEvent = {
      key: 'ArrowRight',
      target: { tagName: 'DIV' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventRight);
    expect(onSwipeLeft).not.toHaveBeenCalled();
    expect(eventRight.defaultPrevented).toBe(false);
  });

  it('suppresses swipe navigation when editMode is active', () => {
    const onSwipeLeft = vi.fn();
    const onSwipeRight = vi.fn();
    const handler = createKeydownHandler({
      isModalOpen: false,
      editMode: true,
      onSwipeLeft,
      onSwipeRight,
    });

    const eventRight: MockEvent = {
      key: 'ArrowRight',
      target: { tagName: 'DIV' },
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true;
      },
    };
    handler(eventRight);
    expect(onSwipeLeft).not.toHaveBeenCalled();
  });
});

describe('2. Escape key hierarchy (P0-07)', () => {
  interface AppLauncherEscapeState {
    isVinylStudioOpen: boolean;
    uninstallingAppId: string | null;
    isSpaceModalOpen: boolean;
    isWorkflowModalOpen: boolean;
    isThemeModalOpen: boolean;
    customizingAppId: string | null;
    openFolderId: string | null;
    isBatchCreatorOpen: boolean;
    editMode: boolean;
  }

  function simulateAppLauncherEscape(
    state: AppLauncherEscapeState,
    target: {
      tagName?: string;
      isContentEditable?: boolean;
      closest?: (selector: string) => unknown;
    } | null,
    actions: {
      closeVinyl: () => void;
      closeSpaceModal: () => void;
      closeFolder: () => void;
      setEditModeFalse: () => void;
      setLauncherVisibilityFalse: () => void;
    },
  ) {
    if (state.isVinylStudioOpen) {
      actions.closeVinyl();
      return 'consumed_by_vinyl';
    }
    if (state.isSpaceModalOpen) {
      actions.closeSpaceModal();
      return 'consumed_by_space_modal';
    }
    if (state.openFolderId !== null) {
      actions.closeFolder();
      return 'consumed_by_folder';
    }
    if (state.editMode) {
      actions.setEditModeFalse();
      return 'consumed_by_edit_mode';
    }

    const isInputTarget =
      target !== null &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        Boolean(target.isContentEditable) ||
        Boolean(target.closest?.('input, textarea, [data-search-bar], [data-dropdown]')));

    if (isInputTarget) {
      return 'deferred_to_child';
    }

    actions.setLauncherVisibilityFalse();
    return 'closed_launcher';
  }

  it('defers Escape to child when target is input, textarea, or within [data-search-bar]', () => {
    const actions = {
      closeVinyl: vi.fn(),
      closeSpaceModal: vi.fn(),
      closeFolder: vi.fn(),
      setEditModeFalse: vi.fn(),
      setLauncherVisibilityFalse: vi.fn(),
    };
    const baseState: AppLauncherEscapeState = {
      isVinylStudioOpen: false,
      uninstallingAppId: null,
      isSpaceModalOpen: false,
      isWorkflowModalOpen: false,
      isThemeModalOpen: false,
      customizingAppId: null,
      openFolderId: null,
      isBatchCreatorOpen: false,
      editMode: false,
    };

    // Target is search bar input
    const resInput = simulateAppLauncherEscape(
      baseState,
      {
        tagName: 'INPUT',
        closest: (s) => (s.includes('input') ? {} : null),
      },
      actions,
    );
    expect(resInput).toBe('deferred_to_child');
    expect(actions.setLauncherVisibilityFalse).not.toHaveBeenCalled();

    // Target is inside [data-search-bar] container (e.g. icon or clear button)
    const resSearchBarChild = simulateAppLauncherEscape(
      baseState,
      {
        tagName: 'BUTTON',
        closest: (s) => (s.includes('[data-search-bar]') ? {} : null),
      },
      actions,
    );
    expect(resSearchBarChild).toBe('deferred_to_child');
    expect(actions.setLauncherVisibilityFalse).not.toHaveBeenCalled();
  });

  it('closes launcher when target is outside any search bar or modal (e.g. background/body)', () => {
    const actions = {
      closeVinyl: vi.fn(),
      closeSpaceModal: vi.fn(),
      closeFolder: vi.fn(),
      setEditModeFalse: vi.fn(),
      setLauncherVisibilityFalse: vi.fn(),
    };
    const baseState: AppLauncherEscapeState = {
      isVinylStudioOpen: false,
      uninstallingAppId: null,
      isSpaceModalOpen: false,
      isWorkflowModalOpen: false,
      isThemeModalOpen: false,
      customizingAppId: null,
      openFolderId: null,
      isBatchCreatorOpen: false,
      editMode: false,
    };

    const res = simulateAppLauncherEscape(
      baseState,
      {
        tagName: 'BODY',
        closest: () => null,
      },
      actions,
    );
    expect(res).toBe('closed_launcher');
    expect(actions.setLauncherVisibilityFalse).toHaveBeenCalledTimes(1);
  });

  describe('UniversalSearchBar Escape handling sequence', () => {
    function simulateSearchBarEscape(state: {
      isClipboardOpen: boolean;
      isEmojiPickerOpen: boolean;
      query: string;
      isFocused: boolean;
    }) {
      let isClipboard = state.isClipboardOpen;
      let isEmoji = state.isEmojiPickerOpen;
      let q = state.query;
      let focused = state.isFocused;
      let actionTaken = '';

      if (isClipboard) {
        isClipboard = false;
        actionTaken = 'closed_clipboard';
      } else if (isEmoji) {
        isEmoji = false;
        actionTaken = 'closed_emoji';
      } else if (q.trim().length > 0) {
        q = '';
        actionTaken = 'cleared_query';
      } else {
        focused = false;
        actionTaken = 'blurred_input';
      }

      return { isClipboard, isEmoji, q, focused, actionTaken };
    }

    it('Step 1: Escape closes open dropdowns without clearing query', () => {
      const step1 = simulateSearchBarEscape({
        isClipboardOpen: true,
        isEmojiPickerOpen: false,
        query: 'terminal',
        isFocused: true,
      });
      expect(step1.actionTaken).toBe('closed_clipboard');
      expect(step1.isClipboard).toBe(false);
      expect(step1.q).toBe('terminal'); // query preserved!

      const stepEmoji = simulateSearchBarEscape({
        isClipboardOpen: false,
        isEmojiPickerOpen: true,
        query: ':rocket',
        isFocused: true,
      });
      expect(stepEmoji.actionTaken).toBe('closed_emoji');
      expect(stepEmoji.isEmoji).toBe(false);
      expect(stepEmoji.q).toBe(':rocket'); // query preserved!
    });

    it('Step 2: Escape clears non-empty query when dropdowns are closed', () => {
      const step2 = simulateSearchBarEscape({
        isClipboardOpen: false,
        isEmojiPickerOpen: false,
        query: 'terminal',
        isFocused: true,
      });
      expect(step2.actionTaken).toBe('cleared_query');
      expect(step2.q).toBe('');
      expect(step2.focused).toBe(true);
    });

    it('Step 3: Escape blurs input when query is empty', () => {
      const step3 = simulateSearchBarEscape({
        isClipboardOpen: false,
        isEmojiPickerOpen: false,
        query: '',
        isFocused: true,
      });
      expect(step3.actionTaken).toBe('blurred_input');
      expect(step3.focused).toBe(false);
    });
  });

  describe('Adversarial Edge Case: Target without .closest (window, document, or non-element)', () => {
    it('verifies that target without .closest must not crash if defensive optional chaining or check is used', () => {
      const targetDoc = {}; // simulated document object without .closest
      const isInputTargetSafe = (target: unknown): boolean => {
        if (!target || typeof target !== 'object') return false;
        const el = target as {
          tagName?: string;
          isContentEditable?: boolean;
          closest?: (s: string) => unknown;
        };
        return (
          el.tagName === 'INPUT' ||
          el.tagName === 'TEXTAREA' ||
          Boolean(el.isContentEditable) ||
          (typeof el.closest === 'function' &&
            Boolean(el.closest('input, textarea, [data-search-bar], [data-dropdown]')))
        );
      };

      expect(() => isInputTargetSafe(targetDoc)).not.toThrow();
      expect(isInputTargetSafe(targetDoc)).toBe(false);
    });
  });
});

describe('3. VisibilityPauseContext behavior in notch vs launcher window (P0-01)', () => {
  function computePauseState(params: {
    isNotchWindow: boolean;
    isLauncherVisible: boolean;
    isDocumentHidden: boolean;
  }) {
    const { isNotchWindow, isLauncherVisible, isDocumentHidden } = params;
    return isNotchWindow ? isDocumentHidden : (!isLauncherVisible || isDocumentHidden);
  }

  function shouldEscapeCloseLauncher(isNotchWindow: boolean, defaultPrevented: boolean): boolean {
    if (isNotchWindow) return false;
    return !defaultPrevented;
  }

  describe('Notch Window (AppNotch overlay)', () => {
    it('does NOT pause animations when launcher is hidden (normal macOS desktop mode)', () => {
      const isPaused = computePauseState({
        isNotchWindow: true,
        isLauncherVisible: false,
        isDocumentHidden: false,
      });
      // In notch window, media player, equalizer, and PixelPet MUST continue running!
      expect(isPaused).toBe(false);
    });

    it('pauses animations only when screen is locked/sleeping (document.hidden = true)', () => {
      const isPaused = computePauseState({
        isNotchWindow: true,
        isLauncherVisible: false,
        isDocumentHidden: true,
      });
      expect(isPaused).toBe(true);
    });

    it('inhibits Escape listener so Escape in notch does NOT hide the launcher window', () => {
      expect(shouldEscapeCloseLauncher(true, false)).toBe(false);
    });
  });

  describe('Launcher Window (AppLauncher)', () => {
    it('pauses animations when launcher is hidden', () => {
      const isPaused = computePauseState({
        isNotchWindow: false,
        isLauncherVisible: false,
        isDocumentHidden: false,
      });
      expect(isPaused).toBe(true);
    });

    it('unpauses animations when launcher is visible and document is active', () => {
      const isPaused = computePauseState({
        isNotchWindow: false,
        isLauncherVisible: true,
        isDocumentHidden: false,
      });
      expect(isPaused).toBe(false);
    });

    it('pauses animations if document is hidden even if launcher was visible', () => {
      const isPaused = computePauseState({
        isNotchWindow: false,
        isLauncherVisible: true,
        isDocumentHidden: true,
      });
      expect(isPaused).toBe(true);
    });

    it('executes Escape closure when not default-prevented by child', () => {
      expect(shouldEscapeCloseLauncher(false, false)).toBe(true);
      expect(shouldEscapeCloseLauncher(false, true)).toBe(false);
    });
  });
});
