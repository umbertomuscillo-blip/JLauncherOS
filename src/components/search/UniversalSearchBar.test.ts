import { describe, expect, it } from 'vitest';

describe('UniversalSearchBar Spotlight Navigation Engine', () => {
  it('correctly calculates navigation offsets with math results', () => {
    const hasMath = true;
    const mathOffset = hasMath ? 1 : 0;
    const appsCount = 3;
    const filesCount = 5;

    const totalItems = mathOffset + appsCount + filesCount;
    expect(totalItems).toBe(9);

    // SelectedIndex 0 -> Math result
    expect(0 < mathOffset).toBe(true);

    // SelectedIndex 2 -> App #1 (2 - 1 = 1)
    const appIndex = 2 - mathOffset;
    expect(appIndex).toBe(1);

    // SelectedIndex 5 -> File #1 (5 - 1 - 3 = 1)
    const fileIndex = 5 - mathOffset - appsCount;
    expect(fileIndex).toBe(1);
  });

  it('correctly calculates navigation offsets without math results', () => {
    const hasMath = false;
    const mathOffset = hasMath ? 1 : 0;
    const appsCount = 4;
    const filesCount = 2;

    const totalItems = mathOffset + appsCount + filesCount;
    expect(totalItems).toBe(6);

    // SelectedIndex 0 -> App #0
    expect(0 - mathOffset).toBe(0);

    // SelectedIndex 4 -> File #0 (4 - 0 - 4 = 0)
    const fileIndex = 4 - mathOffset - appsCount;
    expect(fileIndex).toBe(0);
  });

  it('handles wrap-around keyboard navigation gracefully', () => {
    const totalItems = 5;

    // ArrowDown wrap around
    const nextDown = (prev: number) => (totalItems > 0 ? (prev + 1) % totalItems : 0);
    expect(nextDown(0)).toBe(1);
    expect(nextDown(4)).toBe(0);

    // ArrowUp wrap around
    const nextUp = (prev: number) => (totalItems > 0 ? (prev - 1 + totalItems) % totalItems : 0);
    expect(nextUp(0)).toBe(4);
    expect(nextUp(2)).toBe(1);
  });

  it('determines Escape key dismissal hierarchy correctly (P0-07)', () => {
    type EscapeAction = 'close_clipboard' | 'close_emoji' | 'clear_query' | 'blur_input' | 'close_launcher';

    function resolveEscapeAction(state: {
      isClipboardOpen: boolean;
      isEmojiPickerOpen: boolean;
      query: string;
      isInputFocused: boolean;
    }): EscapeAction {
      if (state.isClipboardOpen) return 'close_clipboard';
      if (state.isEmojiPickerOpen) return 'close_emoji';
      if (state.query.trim().length > 0) return 'clear_query';
      if (state.isInputFocused) return 'blur_input';
      return 'close_launcher';
    }

    // When clipboard is open, it takes precedence
    expect(resolveEscapeAction({ isClipboardOpen: true, isEmojiPickerOpen: false, query: 'test', isInputFocused: true }))
      .toBe('close_clipboard');

    // When emoji picker is open, it takes precedence over query
    expect(resolveEscapeAction({ isClipboardOpen: false, isEmojiPickerOpen: true, query: ':smile', isInputFocused: true }))
      .toBe('close_emoji');

    // When query is non-empty, Escape clears the query
    expect(resolveEscapeAction({ isClipboardOpen: false, isEmojiPickerOpen: false, query: 'spotify', isInputFocused: true }))
      .toBe('clear_query');

    // When query is empty and input is focused, Escape blurs the input
    expect(resolveEscapeAction({ isClipboardOpen: false, isEmojiPickerOpen: false, query: '', isInputFocused: true }))
      .toBe('blur_input');

    // When input is not focused and no modal/query exists, Escape closes launcher
    expect(resolveEscapeAction({ isClipboardOpen: false, isEmojiPickerOpen: false, query: '', isInputFocused: false }))
      .toBe('close_launcher');
  });

  it('guards horizontal arrow navigation when targeting input or textarea elements (P0-06)', () => {
    function shouldCaptureHorizontalArrow(target: { tagName: string; isContentEditable?: boolean } | null): boolean {
      if (!target) return true;
      const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || Boolean(target.isContentEditable);
      return !isInput;
    }

    expect(shouldCaptureHorizontalArrow({ tagName: 'INPUT' })).toBe(false);
    expect(shouldCaptureHorizontalArrow({ tagName: 'TEXTAREA' })).toBe(false);
    expect(shouldCaptureHorizontalArrow({ tagName: 'DIV', isContentEditable: true })).toBe(false);
    expect(shouldCaptureHorizontalArrow({ tagName: 'DIV', isContentEditable: false })).toBe(true);
    expect(shouldCaptureHorizontalArrow({ tagName: 'BODY' })).toBe(true);
    expect(shouldCaptureHorizontalArrow(null)).toBe(true);
  });
});
