import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { FocusNavigationService } from '../../core/focus-navigation.service';
import { SectionJumpDirective } from './section-jump.directive';

@Component({
  imports: [SectionJumpDirective],
  template: `
    <a
      id="explicit-link"
      href="#lancamentos-selecionados"
      appSectionJump="lancamentos-selecionados"
      [appSectionJumpFallback]="['/lancamentos']"
    >
      Ver lançamentos
    </a>
    <a id="href-derived-link" href="#descoberta-guiada" appSectionJump>
      Descubra pelo seu momento
    </a>
    <a id="offset-link" href="#plantas" appSectionJump="plantas" [appSectionJumpOffset]="142">
      Plantas
    </a>
  `,
})
class TestHostComponent {}

describe('SectionJumpDirective', () => {
  let jumpToTargetSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    jumpToTargetSpy = vi.fn().mockReturnValue(true);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: FocusNavigationService,
          useValue: {
            jumpToTarget: jumpToTargetSpy,
          },
        },
      ],
    }).compileComponents();
  });

  it('prevents default click and delegates explicit targetId and fallbackRoute to FocusNavigationService', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('#explicit-link') as HTMLAnchorElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(jumpToTargetSpy).toHaveBeenCalledWith('lancamentos-selecionados', {
      fallbackRoute: ['/lancamentos'],
      offset: undefined,
    });
  });

  it('derives targetId from host href hash when appSectionJump input is omitted', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('#href-derived-link') as HTMLAnchorElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(jumpToTargetSpy).toHaveBeenCalledWith('descoberta-guiada', {
      fallbackRoute: undefined,
      offset: undefined,
    });
  });

  it('forwards sticky offset option to FocusNavigationService', () => {
    const fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('#offset-link') as HTMLAnchorElement;
    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(event);

    expect(event.defaultPrevented).toBe(true);
    expect(jumpToTargetSpy).toHaveBeenCalledWith('plantas', {
      fallbackRoute: undefined,
      offset: 142,
    });
  });
});
