import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FavoritesService, LancamentosService, type Lancamento } from '../../core';
import { FavoritesTrayComponent } from './favorites-tray.component';

const MOCK_LAUNCHES: readonly Lancamento[] = [
  {
    slug: 'prime-view',
    nome: 'Prime View',
    tagline: '',
    bairro: 'Estoril',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '2 quartos',
    metragem: '65 m²',
    tipologias: '2 quartos',
    vagas: '1 vaga',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/prime-view.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Prime View',
    diferenciais: ['Varanda gourmet'],
    whatsappMensagem: '',
    published: true,
  },
  {
    slug: 'upside-square',
    nome: 'Upside Square',
    tagline: '',
    bairro: 'Prado',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '1 quarto',
    metragem: '45 m²',
    tipologias: 'Studio',
    vagas: '1 vaga',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/upside-square.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Upside Square',
    diferenciais: ['Rooftop'],
    whatsappMensagem: '',
    published: true,
  },
  {
    slug: 'horizon',
    nome: 'Horizon',
    tagline: '',
    bairro: 'Buritis',
    cidade: 'Belo Horizonte',
    uf: 'MG',
    endereco: '',
    badge: 'Lançamento',
    tags: [],
    quartos: '3 quartos',
    metragem: '95 m²',
    tipologias: 'Cobertura',
    vagas: '2 vagas',
    resumo: '',
    corCapa: 'moss',
    imagem: '/img/horizon.webp',
    imagemWidth: 1024,
    imagemHeight: 614,
    imagemAlt: 'Horizon',
    diferenciais: ['Piscina'],
    whatsappMensagem: '',
    published: true,
  },
];

describe('FavoritesTrayComponent focus lifecycle and scrollable table', () => {
  let fixture: ComponentFixture<FavoritesTrayComponent>;
  let component: FavoritesTrayComponent;
  let hostEl: HTMLElement;
  let mainEl: HTMLElement;
  let favoritesService: FavoritesService;
  const slugs = MOCK_LAUNCHES.map((l) => l.slug);

  function stubDialogMethods(dialog: HTMLDialogElement): void {
    dialog.showModal = () => {
      dialog.setAttribute('open', '');
    };
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };
  }

  beforeEach(async () => {
    window.localStorage.clear();
    TestBed.configureTestingModule({
      imports: [FavoritesTrayComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        {
          provide: LancamentosService,
          useValue: {
            lancamentos: signal<Lancamento[]>([...MOCK_LAUNCHES]),
            getBySlug: (slug: string) => MOCK_LAUNCHES.find((l) => l.slug === slug),
            loadBySlug: () => Promise.resolve(undefined),
          },
        },
      ],
    });

    favoritesService = TestBed.inject(FavoritesService);

    mainEl = document.createElement('main');
    mainEl.setAttribute('tabindex', '-1');
    document.body.appendChild(mainEl);

    fixture = TestBed.createComponent(FavoritesTrayComponent);
    component = fixture.componentInstance;
    hostEl = fixture.nativeElement as HTMLElement;
    document.body.appendChild(hostEl);

    const dialog = hostEl.querySelector<HTMLDialogElement>('dialog')!;
    stubDialogMethods(dialog);

    for (const slug of slugs) {
      favoritesService.toggle(slug);
    }
    await fixture.whenStable();
  });

  afterEach(() => {
    hostEl.remove();
    mainEl.remove();
    window.localStorage.clear();
  });

  it('adds keyboard-scrollable region attributes to the comparison table wrapper', async () => {
    component.open();
    await fixture.whenStable();

    const tableRegion = hostEl.querySelector<HTMLElement>(
      '[role="region"][aria-label="Tabela comparativa de lançamentos"]',
    );
    expect(tableRegion).not.toBeNull();
    expect(tableRegion?.getAttribute('tabindex')).toBe('0');
  });

  it('restores focus to the floating tray trigger button when closing the comparison dialog', async () => {
    const initialTrigger = hostEl.querySelector<HTMLButtonElement>('aside button')!;
    initialTrigger.focus();
    initialTrigger.click();
    await fixture.whenStable();
    expect(component.isOpen()).toBe(true);

    const closeButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Fechar comparador"]',
    )!;
    closeButton.focus();
    closeButton.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(false);
    const remountedTrigger = hostEl.querySelector<HTMLButtonElement>('aside button')!;
    expect(document.activeElement).toBe(remountedTrigger);
  });

  it('hands off focus to adjacent Remover button and falls back to main when last launch is removed', async () => {
    component.open();
    await fixture.whenStable();

    // Remove first launch -> focus moves to the new first Remover button (originally 2nd launch)
    const initialRemoveButtons = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(initialRemoveButtons.length).toBe(3);

    initialRemoveButtons[0]?.focus();
    initialRemoveButtons[0]?.click();
    await fixture.whenStable();

    const afterFirstRemove = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(afterFirstRemove.length).toBe(2);
    expect(document.activeElement).toBe(afterFirstRemove[0]);

    // Remove last item in remaining pair -> focus moves to the previous remaining Remover button
    afterFirstRemove[1]?.focus();
    afterFirstRemove[1]?.click();
    await fixture.whenStable();

    const afterSecondRemove = Array.from(
      hostEl.querySelectorAll<HTMLButtonElement>('button[aria-label^="Remover "]'),
    );
    expect(afterSecondRemove.length).toBe(1);
    expect(document.activeElement).toBe(afterSecondRemove[0]);

    // Remove final launch -> dialog closes and focus lands on <main>
    afterSecondRemove[0]?.click();
    await fixture.whenStable();

    expect(component.isOpen()).toBe(false);
    expect(component.savedCount()).toBe(0);
    expect(document.activeElement).toBe(mainEl);
  });

  it('moves focus to main landmark when clearAll unmounts the tray', async () => {
    const clearButton = hostEl.querySelector<HTMLButtonElement>(
      'button[aria-label="Limpar lançamentos salvos"]',
    )!;
    clearButton.focus();
    clearButton.click();
    await fixture.whenStable();

    expect(component.savedCount()).toBe(0);
    expect(hostEl.querySelector('aside')).toBeNull();
    expect(document.activeElement).toBe(mainEl);
  });
});
