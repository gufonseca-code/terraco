import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { LaunchCardComponent } from './launch-card.component';

describe('LaunchCardComponent', () => {
  let fixture: ComponentFixture<LaunchCardComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchCardComponent],
      providers: [provideZonelessChangeDetection(), provideRouter([])],
    });
    fixture = TestBed.createComponent(LaunchCardComponent);
  });

  it('exposes the development name in the footer editorial link accessible name', async () => {
    const launch = LANCAMENTOS[0];
    if (!launch) {
      throw new Error('Expected LANCAMENTOS[0] fixture');
    }
    fixture.componentRef.setInput('launch', launch);
    await fixture.whenStable();

    const editorialLink = fixture.nativeElement.querySelector(
      'app-editorial-link a',
    ) as HTMLAnchorElement;
    expect(editorialLink).not.toBeNull();
    expect(editorialLink.getAttribute('href')).toBe(`/lancamentos/${launch.slug}`);
    expect(editorialLink.textContent?.trim()).toBe(`Conhecer lançamento ${launch.nome}`);

    const visibleSpan = editorialLink.querySelector('span:not(.sr-only)') as HTMLSpanElement;
    const srOnlySpan = editorialLink.querySelector('span.sr-only') as HTMLSpanElement;
    const svg = editorialLink.querySelector('svg') as SVGElement;

    expect(visibleSpan.textContent).toBe('Conhecer lançamento');
    expect(srOnlySpan.textContent).toBe(` ${launch.nome}`);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('class')).toContain('group-hover:translate-x-1');
  });
});
