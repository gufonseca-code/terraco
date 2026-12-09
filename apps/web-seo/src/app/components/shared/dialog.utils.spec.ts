import {
  captureActiveElement,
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
