import {
  DestroyRef,
  EnvironmentInjector,
  createEnvironmentInjector,
  runInInjectionContext,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import {
  DEFAULT_EXIT_CLEANUP_FALLBACK_MS,
  captureActiveElement,
  createDialogExitTransitionController,
  focusAdjacentOrFallback,
  getFocusableElements,
  getPageFocusFallback,
  restoreFocus,
  trapFocusOnTab,
} from './dialog.utils';

describe('dialog.utils focus helpers', () => {
  let root: HTMLDivElement;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
  });

  afterEach(() => {
    root.remove();
  });

  it('captures the currently focused HTMLElement', () => {
    const button = document.createElement('button');
    root.appendChild(button);
    button.focus();

    expect(captureActiveElement()).toBe(button);
  });

  it('restores focus to a connected target and falls back when target is body or disconnected', () => {
    const main = document.createElement('main');
    const trigger = document.createElement('button');
    const fallback = document.createElement('button');
    root.append(main, trigger, fallback);

    expect(restoreFocus(trigger, fallback)).toBe(true);
    expect(document.activeElement).toBe(trigger);

    trigger.remove();
    expect(restoreFocus(trigger, fallback)).toBe(true);
    expect(document.activeElement).toBe(fallback);

    fallback.remove();
    expect(restoreFocus(document.body, null)).toBe(true);
    expect(document.activeElement).toBe(main);
    expect(main.getAttribute('tabindex')).toBe('-1');
  });

  it('resolves skip link when no main landmark exists', () => {
    const skipLink = document.createElement('a');
    skipLink.href = '#content';
    skipLink.className = 'skip-link';
    root.appendChild(skipLink);

    expect(getPageFocusFallback()).toBe(skipLink);
  });

  it('returns visible focusable elements and excludes disabled, hidden, and inert nodes', () => {
    root.innerHTML = `
      <a href="/a" id="link-a">A</a>
      <button id="btn-disabled" disabled>Disabled</button>
      <button id="btn-hidden" style="display: none">Hidden</button>
      <div inert><button id="btn-inert">Inert</button></div>
      <button id="btn-ok">OK</button>
      <div tabindex="-1" id="non-tab">Non-tab</div>
      <div tabindex="0" id="tab-zero">Tab 0</div>
    `;

    const focusable = getFocusableElements(root).map((el) => el.id);
    expect(focusable).toEqual(['link-a', 'btn-ok', 'tab-zero']);
  });

  it('traps Tab and Shift+Tab within container without blocking Escape', () => {
    root.innerHTML = `
      <button id="first">First</button>
      <button id="middle">Middle</button>
      <button id="last">Last</button>
    `;
    const first = root.querySelector<HTMLButtonElement>('#first')!;
    const last = root.querySelector<HTMLButtonElement>('#last')!;

    last.focus();
    const tabForward = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapFocusOnTab(tabForward, root)).toBe(true);
    expect(tabForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    first.focus();
    const tabBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    });
    expect(trapFocusOnTab(tabBackward, root)).toBe(true);
    expect(tabBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    const escapeEvent = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    expect(trapFocusOnTab(escapeEvent, root)).toBe(false);
    expect(escapeEvent.defaultPrevented).toBe(false);
  });

  it('hands off focus to adjacent remaining item or fallback when list empties', () => {
    const btnA = document.createElement('button');
    const btnB = document.createElement('button');
    const closeBtn = document.createElement('button');
    root.append(btnA, btnB, closeBtn);

    expect(focusAdjacentOrFallback([btnA, btnB], 0, closeBtn)).toBe(true);
    expect(document.activeElement).toBe(btnA);

    expect(focusAdjacentOrFallback([btnA, btnB], 5, closeBtn)).toBe(true);
    expect(document.activeElement).toBe(btnB);

    expect(focusAdjacentOrFallback([], 0, closeBtn)).toBe(true);
    expect(document.activeElement).toBe(closeBtn);
  });
});

describe('createDialogExitTransitionController', () => {
  let originalCssDescriptor: PropertyDescriptor | undefined;
  let dialog: HTMLDialogElement;

  function mockActiveCssTransition(active: boolean): void {
    Object.defineProperty(globalThis, 'CSS', {
      configurable: true,
      writable: true,
      value: {
        supports: vi.fn((property: string, value: string) =>
          active ? property === 'transition-behavior' && value === 'allow-discrete' : false,
        ),
      },
    });
    vi.spyOn(window, 'getComputedStyle').mockReturnValue({
      transitionDuration: active ? '0.25s' : '0s',
    } as CSSStyleDeclaration);
  }

  function createTransitionEvent(target: EventTarget | null): TransitionEvent {
    const event = new Event('transitionend');
    Object.defineProperty(event, 'target', { value: target });
    return event as TransitionEvent;
  }

  function createManualDestroyRef(): {
    destroyRef: DestroyRef;
    triggerDestroy: () => void;
  } {
    const callbacks = new Set<() => void>();
    let destroyed = false;
    const destroyRef: DestroyRef = {
      get destroyed() {
        return destroyed;
      },
      onDestroy(callback: () => void): () => void {
        callbacks.add(callback);
        return () => {
          callbacks.delete(callback);
        };
      },
    };
    return {
      destroyRef,
      triggerDestroy: () => {
        destroyed = true;
        for (const cb of callbacks) {
          cb();
        }
        callbacks.clear();
      },
    };
  }

  beforeEach(() => {
    vi.useFakeTimers();
    originalCssDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'CSS');
    dialog = document.createElement('dialog');
    document.body.appendChild(dialog);
  });

  afterEach(() => {
    dialog.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    if (originalCssDescriptor) {
      Object.defineProperty(globalThis, 'CSS', originalCssDescriptor);
    } else {
      Reflect.deleteProperty(globalThis, 'CSS');
    }
  });

  it('unmounts synchronously without scheduling a timer when no CSS transition is active', () => {
    mockActiveCssTransition(false);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });

    controller.markOpened();
    expect(controller.showContent()).toBe(true);

    isOpen.set(false);
    controller.handleClosed(dialog);

    expect(controller.showContent()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('keeps content mounted during an active exit transition and unmounts after the 450 ms fallback', () => {
    mockActiveCssTransition(true);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });

    controller.markOpened();
    isOpen.set(false);
    controller.handleClosed(dialog);

    expect(controller.showContent()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(DEFAULT_EXIT_CLEANUP_FALLBACK_MS - 1);
    expect(controller.showContent()).toBe(true);

    vi.advanceTimersByTime(1);
    expect(controller.showContent()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('guards onTransitionEnd against missing dialog, non-dialog targets, open dialog, and isOpen()', () => {
    mockActiveCssTransition(true);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });
    const child = document.createElement('div');
    dialog.appendChild(child);

    controller.markOpened();
    isOpen.set(false);
    controller.handleClosed(dialog);
    expect(controller.showContent()).toBe(true);

    // Null/undefined dialog
    controller.onTransitionEnd(createTransitionEvent(dialog), null);
    expect(controller.showContent()).toBe(true);

    // Child element target (bubbled transitionend)
    controller.onTransitionEnd(createTransitionEvent(child), dialog);
    expect(controller.showContent()).toBe(true);

    // Dialog still marked open
    dialog.setAttribute('open', '');
    controller.onTransitionEnd(createTransitionEvent(dialog), dialog);
    expect(controller.showContent()).toBe(true);
    dialog.removeAttribute('open');

    // isOpen() is true
    isOpen.set(true);
    controller.onTransitionEnd(createTransitionEvent(dialog), dialog);
    expect(controller.showContent()).toBe(true);
    isOpen.set(false);

    // Matching closed dialog unmounts immediately and cancels fallback timer
    controller.onTransitionEnd(createTransitionEvent(dialog), dialog);
    expect(controller.showContent()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cancels the pending fallback timer when reopened with markOpened()', () => {
    mockActiveCssTransition(true);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });

    controller.markOpened();
    isOpen.set(false);
    controller.handleClosed(dialog);
    expect(vi.getTimerCount()).toBe(1);

    isOpen.set(true);
    controller.markOpened();
    expect(vi.getTimerCount()).toBe(0);

    // Even if isOpen flips back without handleClosed, the old timer must not fire
    isOpen.set(false);
    vi.advanceTimersByTime(DEFAULT_EXIT_CLEANUP_FALLBACK_MS);
    expect(controller.showContent()).toBe(true);
  });

  it('does not unmount when fallback fires if isOpen() became true before expiration', () => {
    mockActiveCssTransition(true);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });

    controller.markOpened();
    isOpen.set(false);
    controller.handleClosed(dialog);

    // Reopen without calling markOpened yet
    isOpen.set(true);
    vi.advanceTimersByTime(DEFAULT_EXIT_CLEANUP_FALLBACK_MS);
    expect(controller.showContent()).toBe(true);

    // contentMounted should still be true because fallback respected isOpen()
    isOpen.set(false);
    expect(controller.showContent()).toBe(true);
  });

  it('unmounts synchronously and clears any pending timer when allowDeferredUnmount is false', () => {
    mockActiveCssTransition(true);
    const isOpen = signal(true);
    const { destroyRef } = createManualDestroyRef();
    const controller = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });

    controller.markOpened();
    isOpen.set(false);
    controller.handleClosed(dialog, true);
    expect(controller.showContent()).toBe(true);
    expect(vi.getTimerCount()).toBe(1);

    controller.handleClosed(dialog, false);
    expect(controller.showContent()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('clears pending timers on DestroyRef teardown via injection context and direct destroy()', () => {
    mockActiveCssTransition(true);
    const parentInjector = TestBed.inject(EnvironmentInjector);
    const childInjector = createEnvironmentInjector([], parentInjector);
    const isOpen = signal(true);

    const injectedController = runInInjectionContext(childInjector, () =>
      createDialogExitTransitionController({
        isOpen: () => isOpen(),
      }),
    );

    injectedController.markOpened();
    isOpen.set(false);
    injectedController.handleClosed(dialog);
    expect(vi.getTimerCount()).toBe(1);

    childInjector.destroy();
    expect(vi.getTimerCount()).toBe(0);

    // Also verify direct destroy() cleanup
    const { destroyRef } = createManualDestroyRef();
    const standaloneController = createDialogExitTransitionController({
      isOpen: () => isOpen(),
      destroyRef,
    });
    standaloneController.markOpened();
    standaloneController.handleClosed(dialog);
    expect(vi.getTimerCount()).toBe(1);

    standaloneController.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });
});
