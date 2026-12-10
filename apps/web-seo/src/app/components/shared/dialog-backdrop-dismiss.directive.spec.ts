import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { DialogBackdropDismissDirective } from './dialog-backdrop-dismiss.directive';

@Component({
  imports: [DialogBackdropDismissDirective],
  template: `
    <dialog
      #dialogRef
      (appDialogBackdropDismiss)="onDismiss()"
      [backdropTargets]="useStageTarget() ? [stageRef] : []"
    >
      <div #stageRef class="stage">
        <button type="button" class="inside">Inside</button>
      </div>
    </dialog>
  `,
})
class DialogBackdropHostComponent {
  readonly useStageTarget = signal(false);
  dismissCount = 0;

  onDismiss(): void {
    this.dismissCount += 1;
  }
}

function createPointerEvent(type: 'pointerdown' | 'pointerup', x: number, y: number): PointerEvent {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
  });
  return event as unknown as PointerEvent;
}

describe('DialogBackdropDismissDirective', () => {
  it('emits on pointerdown and pointerup outside the dialog bounding box when closedBy is unsupported', async () => {
    TestBed.configureTestingModule({
      imports: [DialogBackdropHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(DialogBackdropHostComponent);
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 400,
      top: 100,
      bottom: 400,
      width: 300,
      height: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });

    dialog.dispatchEvent(createPointerEvent('pointerdown', 20, 20));
    dialog.dispatchEvent(createPointerEvent('pointerup', 25, 25));

    expect(fixture.componentInstance.dismissCount).toBe(1);
  });

  it('does not emit when pointerdown starts inside the dialog and releases outside', async () => {
    TestBed.configureTestingModule({
      imports: [DialogBackdropHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(DialogBackdropHostComponent);
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 100,
      right: 400,
      top: 100,
      bottom: 400,
      width: 300,
      height: 300,
      x: 100,
      y: 100,
      toJSON: () => ({}),
    });

    dialog.dispatchEvent(createPointerEvent('pointerdown', 200, 200));
    dialog.dispatchEvent(createPointerEvent('pointerup', 20, 20));

    expect(fixture.componentInstance.dismissCount).toBe(0);
  });

  it('emits when pointerdown and pointerup target an explicit backdrop target element', async () => {
    TestBed.configureTestingModule({
      imports: [DialogBackdropHostComponent],
      providers: [provideZonelessChangeDetection()],
    });

    const fixture = TestBed.createComponent(DialogBackdropHostComponent);
    fixture.componentInstance.useStageTarget.set(true);
    await fixture.whenStable();

    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    const stage = fixture.nativeElement.querySelector('.stage') as HTMLElement;
    const insideButton = fixture.nativeElement.querySelector('.inside') as HTMLButtonElement;

    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 800,
      top: 0,
      bottom: 600,
      width: 800,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    // Clicking inside button should not dismiss.
    insideButton.dispatchEvent(createPointerEvent('pointerdown', 200, 200));
    insideButton.dispatchEvent(createPointerEvent('pointerup', 200, 200));
    expect(fixture.componentInstance.dismissCount).toBe(0);

    // Clicking directly on the stage backdrop target should dismiss.
    stage.dispatchEvent(createPointerEvent('pointerdown', 200, 200));
    stage.dispatchEvent(createPointerEvent('pointerup', 200, 200));
    expect(fixture.componentInstance.dismissCount).toBe(1);
  });
});
