import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { FaqRovingFocusDirective, resolveRovingFocusIndex } from './faq-roving-focus.directive';

@Component({
  imports: [FaqRovingFocusDirective],
  template: `
    <div appFaqRovingFocus>
      <button type="button" aria-expanded="false">FAQ 1</button>
      <button type="button" aria-expanded="false">FAQ 2</button>
      <button type="button" aria-expanded="false">FAQ 3</button>
    </div>
  `,
})
class FaqHostComponent {}

describe('resolveRovingFocusIndex', () => {
  it('computes wrapping ArrowDown, ArrowUp, Home, and End indices', () => {
    expect(resolveRovingFocusIndex('ArrowDown', 0, 3)).toBe(1);
    expect(resolveRovingFocusIndex('ArrowDown', 2, 3)).toBe(0);
    expect(resolveRovingFocusIndex('ArrowUp', 0, 3)).toBe(2);
    expect(resolveRovingFocusIndex('ArrowUp', 2, 3)).toBe(1);
    expect(resolveRovingFocusIndex('Home', 2, 3)).toBe(0);
    expect(resolveRovingFocusIndex('End', 0, 3)).toBe(2);
  });

  it('returns null for unrelated keys or lists with fewer than two items', () => {
    expect(resolveRovingFocusIndex('Enter', 0, 3)).toBeNull();
    expect(resolveRovingFocusIndex('ArrowDown', 0, 1)).toBeNull();
    expect(resolveRovingFocusIndex('ArrowDown', -1, 3)).toBeNull();
  });
});

describe('FaqRovingFocusDirective', () => {
  it('moves focus across accordion triggers with ArrowDown, ArrowUp, Home, and End', async () => {
    TestBed.configureTestingModule({
      imports: [FaqHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(FaqHostComponent);
    await fixture.whenStable();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    expect(buttons).toHaveLength(3);

    buttons[0].focus();
    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[1]);

    buttons[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(buttons[2]);

    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(buttons[0]);

    buttons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(buttons[2]);

    buttons[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(buttons[0]);
  });
});
