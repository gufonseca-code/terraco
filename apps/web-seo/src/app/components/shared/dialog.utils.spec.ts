import { vi } from 'vitest';
import {
  closeModalDialog,
  getDialogFocusableElements,
  handoffFocusAfterItemRemoval,
  openModalDialog,
  resolveFallbackLandmark,
  restoreDialogFocus,
} from './dialog.utils';

describe('dialog.utils', () => {
  afterEach(() => {
    document.body.innerHTML = '';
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
});
