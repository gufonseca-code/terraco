import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { LancamentosService } from '../../core';
import { LANCAMENTOS } from '../../core/lancamentos.data';
import { M3SearchBarComponent } from './m3-search-bar.component';

describe('M3SearchBarComponent', () => {
  let fixture: ComponentFixture<M3SearchBarComponent>;
  let component: M3SearchBarComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [M3SearchBarComponent],
      providers: [
        provideZonelessChangeDetection(),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal([...LANCAMENTOS]),
            loadLancamentos: vi.fn().mockResolvedValue([...LANCAMENTOS]),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(M3SearchBarComponent);
    component = fixture.componentInstance;
  });

  it('reads DOM-mutated FormData value on submit and responds to WebMCP SubmitEvent via respondWith()', async () => {
    await fixture.whenStable();

    const submittedValues: string[] = [];
    component.submitted.subscribe((value) => submittedValues.push(value));

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement;

    // Mutate DOM input directly without dispatching an `input` event (simulating WebMCP agent autofill)
    input.value = '  2 quartos Estoril  ';
    expect(component.query()).toBe('');

    const respondWith = vi.fn();
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true }) as Event & {
      agentInvoked: boolean;
      respondWith: ReturnType<typeof vi.fn>;
    };
    submitEvent.agentInvoked = true;
    submitEvent.respondWith = respondWith;

    form.dispatchEvent(submitEvent);
    await fixture.whenStable();

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(submittedValues).toEqual(['2 quartos Estoril']);
    expect(component.query()).toBe('2 quartos Estoril');
    expect(component.value()).toBe('2 quartos Estoril');
    expect(respondWith).toHaveBeenCalledTimes(1);

    const responsePromise = respondWith.mock.calls[0]?.[0] as Promise<string>;
    const rawResponse = await responsePromise;
    const parsed = JSON.parse(rawResponse) as { slug: string; bairro: string; url: string }[];
    expect(parsed.map((item) => item.slug)).toEqual(['prime-view']);
    expect(parsed[0]?.bairro).toBe('Estoril');
    expect(parsed[0]?.url).toContain('/lancamentos/prime-view');
  });

  it('keeps standard SPA submit behavior without invoking respondWith for human submissions', async () => {
    await fixture.whenStable();

    const submittedValues: string[] = [];
    component.submitted.subscribe((value) => submittedValues.push(value));

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    const input = fixture.nativeElement.querySelector('input[name="q"]') as HTMLInputElement;

    input.value = 'Prado';
    const submitEvent = new Event('submit', { bubbles: true, cancelable: true });
    form.dispatchEvent(submitEvent);
    await fixture.whenStable();

    expect(submitEvent.defaultPrevented).toBe(true);
    expect(submittedValues).toEqual(['Prado']);
    expect(component.query()).toBe('Prado');
  });
});
