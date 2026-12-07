import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LANCAMENTOS, type Lancamento } from '../../core';
import { LaunchFactsheetComponent } from './launch-factsheet.component';

function getLaunchBySlug(slug: string): Lancamento {
  const found = LANCAMENTOS.find((item) => item.slug === slug);
  if (!found) {
    throw new Error(`Launch not found: ${slug}`);
  }
  return found;
}

describe('LaunchFactsheetComponent', () => {
  let fixture: ComponentFixture<LaunchFactsheetComponent>;
  let component: LaunchFactsheetComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [LaunchFactsheetComponent],
      providers: [provideZonelessChangeDetection()],
    });
    fixture = TestBed.createComponent(LaunchFactsheetComponent);
    component = fixture.componentInstance;
  });

  it('renders all 8 fields in fixed order for Prime View with corrected quartos wording', async () => {
    fixture.componentRef.setInput('item', getLaunchBySlug('prime-view'));
    await fixture.whenStable();

    const rows = component.rows();
    expect(rows.map((r) => r.label)).toEqual([
      'Preço',
      'Metragem',
      'Quartos',
      'Vagas',
      'Entrega',
      'Condomínio',
      'ITBI',
      'Cartório',
    ]);
    expect(rows[0].value.replace(/\u00a0/g, ' ')).toBe('A partir de R$ 484.676');
    expect(rows[1].value).toBe('49,38 a 103,54 m²');
    expect(rows[2].value).toBe('1 e 2 quartos · suíte nos de 2 quartos');
    expect(rows[3].value).toBe('1 e 2 vagas');
    expect(rows[4].value).toBe('abril/2028');
    expect(rows[5].value).toBe('Consulte a tabela atualizada');
    expect(rows[6].value).toBe('Consulte a tabela atualizada');
    expect(rows[7].value).toBe('Consulte a tabela atualizada');
  });

  it('renders min-max price range and placeholder vagas for Upside Square', async () => {
    fixture.componentRef.setInput('item', getLaunchBySlug('upside-square'));
    await fixture.whenStable();

    const rows = component.rows();
    expect(rows[0].value.replace(/\u00a0/g, ' ')).toBe('R$ 596.403 a R$ 1.979.666');
    expect(rows[3].value).toBe('Sob consulta conforme tipologia');
    expect(rows[4].value).toBe('Março/2030');
  });

  it('derives entrega from fluxoDireto prazosMeses for Brumadinho 165', async () => {
    fixture.componentRef.setInput('item', getLaunchBySlug('brumadinho-165'));
    await fixture.whenStable();

    const rows = component.rows();
    expect(rows[0].value.replace(/\u00a0/g, ' ')).toBe('A partir de R$ 298.000');
    expect(rows[4].value).toBe('Chaves no mês 36 ou 40');
  });
});
