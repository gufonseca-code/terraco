import { vi } from 'vitest';
import {
  closeModalDialog,
  createDialogBackdropDismissHandlers,
  getDialogFocusableElements,
  handoffFocusAfterItemRemoval,
  hasOpenModalDialog,
  openModalDialog,
  resolveFallbackLandmark,
  restoreDialogFocus,
} from './dialog.utils';

describe('dialog.utils', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('detects whether any native modal dialog is open in the document', () => {
    expect(hasOpenModalDialog(null)).toBe(false);
    expect(hasOpenModalDialog(undefined)).toBe(false);
    expect(hasOpenModalDialog(document)).toBe(false);

    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
    expect(hasOpenModalDialog(document)).toBe(false);

    dialog.setAttribute('open', '');
    expect(hasOpenModalDialog(document)).toBe(true);

    dialog.removeAttribute('open');
    expect(hasOpenModalDialog(document)).toBe(false);
  });

  it('opens a closed dialog via showModal() and focuses initialFocus when provided', () => {
    const dialog = document.createElement('dialog');
    const closeBtn = document.createElement('button');
    dialog.appendChild(closeBtn);
    document.body.appendChild(dialog);

    const showModalSpy = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    dialog.showModal = showModalSpy;
    const focusSpy = vi.spyOn(closeBtn, 'focus');

    expect(openModalDialog(dialog, { initialFocus: closeBtn })).toBe(true);
    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy).toHaveBeenCalledTimes(1);

    // Calling again while already open is a no-op
    expect(openModalDialog(dialog, { initialFocus: closeBtn })).toBe(false);
    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('closes an open dialog cleanly and ignores already-closed dialogs', () => {
    const dialog = document.createElement('dialog');
    document.body.appendChild(dialog);

    const closeSpy = vi.fn(() => {
      dialog.removeAttribute('open');
    });
    dialog.close = closeSpy;

    expect(closeModalDialog(dialog)).toBe(false);
    expect(closeSpy).not.toHaveBeenCalled();

    dialog.setAttribute('open', '');
    expect(closeModalDialog(dialog)).toBe(true);
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it('restores focus to primary when live, skipping disconnected, disabled, or inert targets', () => {
    const disconnected = document.createElement('button');

    const inertWrapper = document.createElement('div');
    inertWrapper.setAttribute('inert', '');
    const inertBtn = document.createElement('button');
    inertWrapper.appendChild(inertBtn);
    document.body.appendChild(inertWrapper);

    const disabledBtn = document.createElement('button');
    disabledBtn.disabled = true;
    document.body.appendChild(disabledBtn);

    const fallback = document.createElement('button');
    document.body.appendChild(fallback);

    const focused = restoreDialogFocus(disconnected, inertBtn, disabledBtn, fallback);
    expect(focused).toBe(fallback);
    expect(document.activeElement).toBe(fallback);
  });

  it('resolves #main-content or <main> as fallback landmark', () => {
    expect(resolveFallbackLandmark(document)).toBeNull();

    const main = document.createElement('main');
    main.id = 'main-content';
    main.tabIndex = -1;
    document.body.appendChild(main);

    expect(resolveFallbackLandmark(document)).toBe(main);
  });

  it('hands off focus to next item, previous item when last removed, or fallback when empty', () => {
    const btnA = document.createElement('button');
    const btnB = document.createElement('button');
    const closeBtn = document.createElement('button');
    document.body.append(btnA, btnB, closeBtn);

    // Removed index 0 -> focuses item now at index 0 (next item)
    expect(handoffFocusAfterItemRemoval([btnA, btnB], 0, closeBtn)).toBe(btnA);
    expect(document.activeElement).toBe(btnA);

    // Removed index 2 (past end) -> focuses last remaining item (previous item)
    expect(handoffFocusAfterItemRemoval([btnA, btnB], 2, closeBtn)).toBe(btnB);
    expect(document.activeElement).toBe(btnB);

    // No remaining items -> focuses fallback
    expect(handoffFocusAfterItemRemoval([], 0, closeBtn)).toBe(closeBtn);
    expect(document.activeElement).toBe(closeBtn);
  });

  it('filters focusable elements inside a container', () => {
    const dialog = document.createElement('dialog');
    const link = document.createElement('a');
    link.href = '/lancamentos';
    const disabledBtn = document.createElement('button');
    disabledBtn.disabled = true;
    const activeBtn = document.createElement('button');
    dialog.append(link, disabledBtn, activeBtn);
    document.body.appendChild(dialog);

    expect(getDialogFocusableElements(dialog)).toEqual([link, activeBtn]);
  });

  describe('createDialogBackdropDismissHandlers', () => {
    const createPointerEvent = (clientX: number, clientY: number): PointerEvent =>
      ({ clientX, clientY }) as PointerEvent;

    const createSizedDialog = (): HTMLDialogElement => {
      const dialog = document.createElement('dialog');
      dialog.getBoundingClientRect = () =>
        ({
          left: 100,
          right: 300,
          top: 100,
          bottom: 300,
          width: 200,
          height: 200,
          x: 100,
          y: 100,
          toJSON: () => ({}),
        }) as DOMRect;
      document.body.appendChild(dialog);
      return dialog;
    };

    const withClosedBySupport = (supported: boolean, run: () => void): void => {
      const proto = HTMLDialogElement.prototype;
      const originalDescriptor = Object.getOwnPropertyDescriptor(proto, 'closedBy');
      try {
        if (supported) {
          Object.defineProperty(proto, 'closedBy', {
            configurable: true,
            get: () => 'any',
          });
        } else if (originalDescriptor) {
          delete (proto as unknown as Record<string, unknown>)['closedBy'];
        }
        run();
      } finally {
        if (originalDescriptor) {
          Object.defineProperty(proto, 'closedBy', originalDescriptor);
        } else {
          delete (proto as unknown as Record<string, unknown>)['closedBy'];
        }
      }
    };

    it('bypasses pointer fallback when native dialog closedBy is supported', () => {
      withClosedBySupport(true, () => {
        const dialog = createSizedDialog();
        const getDialog = vi.fn(() => dialog);
        const onDismiss = vi.fn();
        const handlers = createDialogBackdropDismissHandlers(getDialog, onDismiss);

        handlers.onPointerDown(createPointerEvent(20, 20));
        handlers.onPointerUp(createPointerEvent(20, 20));

        expect(getDialog).not.toHaveBeenCalled();
        expect(onDismiss).not.toHaveBeenCalled();
      });
    });

    it('dismisses on outside pointerdown followed by outside pointerup and resets state', () => {
      withClosedBySupport(false, () => {
        const dialog = createSizedDialog();
        const onDismiss = vi.fn();
        const handlers = createDialogBackdropDismissHandlers(() => dialog, onDismiss);

        handlers.onPointerDown(createPointerEvent(20, 20));
        handlers.onPointerUp(createPointerEvent(40, 40));
        expect(onDismiss).toHaveBeenCalledTimes(1);

        // A stray outside pointerup without a preceding outside pointerdown must not dismiss again.
        handlers.onPointerUp(createPointerEvent(40, 40));
        expect(onDismiss).toHaveBeenCalledTimes(1);
      });
    });

    it('cancels dismissal on drags crossing between backdrop and dialog bounds', () => {
      withClosedBySupport(false, () => {
        const dialog = createSizedDialog();
        const onDismiss = vi.fn();
        const handlers = createDialogBackdropDismissHandlers(() => dialog, onDismiss);

        // Started outside, released inside -> do not dismiss and clear pressed state.
        handlers.onPointerDown(createPointerEvent(20, 20));
        handlers.onPointerUp(createPointerEvent(150, 150));
        expect(onDismiss).not.toHaveBeenCalled();

        // Subsequent outside pointerup must remain ignored after state reset.
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();

        // Started inside, released outside -> do not dismiss.
        handlers.onPointerDown(createPointerEvent(150, 150));
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();
      });
    });

    it('safely ignores events when the dialog getter returns null or undefined', () => {
      withClosedBySupport(false, () => {
        const dialog = createSizedDialog();
        let currentDialog: HTMLDialogElement | null | undefined = null;
        const onDismiss = vi.fn();
        const handlers = createDialogBackdropDismissHandlers(() => currentDialog, onDismiss);

        // Null on both pointerdown and pointerup
        handlers.onPointerDown(createPointerEvent(20, 20));
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();

        // Undefined on pointerdown, present on pointerup
        currentDialog = undefined;
        handlers.onPointerDown(createPointerEvent(20, 20));
        currentDialog = dialog;
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();

        // Present on pointerdown outside, null on pointerup -> resets state and does not dismiss
        handlers.onPointerDown(createPointerEvent(20, 20));
        currentDialog = null;
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();

        // Restoring dialog afterwards without a new pointerdown must not dismiss
        currentDialog = dialog;
        handlers.onPointerUp(createPointerEvent(20, 20));
        expect(onDismiss).not.toHaveBeenCalled();
      });
    });
  });
});
