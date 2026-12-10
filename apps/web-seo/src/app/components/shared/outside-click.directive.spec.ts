import {
  Component,
  ElementRef,
  provideZonelessChangeDetection,
  signal,
  viewChild,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { OutsideClickDirective } from './outside-click.directive';

@Component({
  imports: [OutsideClickDirective],
  template: `
    <div
      #primaryRef
      class="primary"
      (appOutsideClick)="onOutsideClick()"
      [outsideClickContainers]="useMultiContainers() ? [primaryRef, secondaryRef] : null"
      [outsideClickEnabled]="enabled()"
    >
      <button type="button" class="inside-primary">Primary</button>
    </div>

    <div #secondaryRef class="secondary">
      <button type="button" class="inside-secondary">Secondary</button>
    </div>

    <button type="button" class="outside">Outside</button>
  `,
})
class OutsideClickHostComponent {
  readonly primaryRef = viewChild<ElementRef<HTMLElement>>('primaryRef');
  readonly secondaryRef = viewChild<ElementRef<HTMLElement>>('secondaryRef');
  readonly useMultiContainers = signal(false);
  readonly enabled = signal(true);
  outsideClicks = 0;

  onOutsideClick(): void {
    this.outsideClicks += 1;
  }
}

describe('OutsideClickDirective', () => {
  it('emits only for clicks outside the host element by default', async () => {
    TestBed.configureTestingModule({
      imports: [OutsideClickHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(OutsideClickHostComponent);
    await fixture.whenStable();

    const insidePrimary = fixture.nativeElement.querySelector(
      '.inside-primary',
    ) as HTMLButtonElement;
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;

    insidePrimary.click();
    expect(fixture.componentInstance.outsideClicks).toBe(0);

    outside.click();
    expect(fixture.componentInstance.outsideClicks).toBe(1);
  });

  it('supports multiple container references via outsideClickContainers', async () => {
    TestBed.configureTestingModule({
      imports: [OutsideClickHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(OutsideClickHostComponent);
    fixture.componentInstance.useMultiContainers.set(true);
    await fixture.whenStable();

    const insidePrimary = fixture.nativeElement.querySelector(
      '.inside-primary',
    ) as HTMLButtonElement;
    const insideSecondary = fixture.nativeElement.querySelector(
      '.inside-secondary',
    ) as HTMLButtonElement;
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;

    insidePrimary.click();
    insideSecondary.click();
    expect(fixture.componentInstance.outsideClicks).toBe(0);

    outside.click();
    expect(fixture.componentInstance.outsideClicks).toBe(1);
  });

  it('does not emit when outsideClickEnabled is false', async () => {
    TestBed.configureTestingModule({
      imports: [OutsideClickHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(OutsideClickHostComponent);
    fixture.componentInstance.enabled.set(false);
    await fixture.whenStable();

    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;
    outside.click();

    expect(fixture.componentInstance.outsideClicks).toBe(0);
  });
});
