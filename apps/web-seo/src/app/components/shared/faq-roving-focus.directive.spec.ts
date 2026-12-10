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

    const [first, second, third] = Array.from(
      fixture.nativeElement.querySelectorAll('button'),
    ) as HTMLButtonElement[];
    expect(first).toBeDefined();
    expect(second).toBeDefined();
    expect(third).toBeDefined();

    first!.focus();
    first!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(second);

    second!.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(third);

    third!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(first);

    first!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(document.activeElement).toBe(third);

    third!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(first);
  });
});
