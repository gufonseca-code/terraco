import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LaunchComparisonTableComponent } from '../components/launches/launch-comparison-table.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { focusAdjacentOrFallback, getPageFocusFallback } from '../components/shared/dialog.utils';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import { ShareButtonComponent } from '../components/shared/share-button.component';
import { TerracoIconComponent } from '../components/shared/terraco-icon.component';
import {
  COMPARISON_QUERY_PARAM,
  FavoritesService,
  type Lancamento,
  type LancamentoSummary,
  LancamentosService,
  LiveAnnouncerService,
  MAX_COMPARISON_SLUGS,
  SeoService,
  ToastService,
  UtmService,
  parseComparisonParam,
} from '../core';

@Component({
  selector: 'app-comparar-page',
  imports: [
    RouterLink,
    PageShellComponent,
    BreadcrumbComponent,
    LaunchComparisonTableComponent,
    M3ButtonDirective,
    ShareButtonComponent,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './comparar.page.html',
})
export class CompararPageComponent {
  private readonly router = inject(Router);
  private readonly favoritesService = inject(FavoritesService);
  private readonly lancamentosService = inject(LancamentosService);
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);
  private readonly toast = inject(ToastService);
  private readonly liveAnnouncer = inject(LiveAnnouncerService);

  readonly comparar = input<string | undefined>(undefined);
  readonly comparisonLaunches = input<readonly Lancamento[]>([]);
  readonly lancamentos = input<readonly LancamentoSummary[]>([]);

  readonly maxComparisonSlugs = MAX_COMPARISON_SLUGS;
  readonly selectedPickerSlug = signal('');

  private readonly comparisonTableRef = viewChild(LaunchComparisonTableComponent);
  private readonly emptyPickerSelectRef =
    viewChild<ElementRef<HTMLSelectElement>>('emptyPickerSelect');
  private readonly emptyCatalogLinkRef =
    viewChild<ElementRef<HTMLAnchorElement>>('emptyCatalogLink');

  private readonly browserReady = signal(false);
  private pendingRemoval: { readonly slug: string; readonly index: number } | null = null;

  readonly breadcrumbs: readonly BreadcrumbItem[] = [
    { label: 'Início', route: '/' },
    { label: 'Lançamentos', route: '/lancamentos' },
    { label: 'Comparativo' },
  ];

  readonly requestedSlugs = computed(() => parseComparisonParam(this.comparar()));
  readonly launches = computed(() => this.comparisonLaunches());
  readonly launchCount = computed(() => this.launches().length);
  readonly canAddLaunch = computed(() => this.launchCount() < MAX_COMPARISON_SLUGS);
  readonly catalogLaunches = computed<readonly LancamentoSummary[]>(() => {
    const resolved = this.lancamentos();
    return resolved.length > 0 ? resolved : this.lancamentosService.lancamentos();
  });
  readonly availableLaunches = computed<readonly LancamentoSummary[]>(() => {
    if (!this.canAddLaunch()) {
      return [];
    }
    const selectedSlugs = new Set(this.launches().map((launch) => launch.slug));
    return this.catalogLaunches().filter((launch) => !selectedSlugs.has(launch.slug));
  });
  readonly showInlinePicker = computed(() => this.availableLaunches().length > 0);
  readonly missingCount = computed(() =>
    Math.max(0, this.requestedSlugs().length - this.launches().length),
  );
  readonly hadRequestedSlugs = computed(() => this.requestedSlugs().length > 0);

  readonly allSavedToFavorites = computed(() => {
    if (!this.browserReady()) {
      return false;
    }
    const current = this.launches();
    if (current.length === 0) {
      return false;
    }
    const saved = new Set(this.favoritesService.favorites());
    return current.every((launch) => saved.has(launch.slug));
  });

  readonly comparisonShareUrl = computed(() => {
    const slugs = this.launches().map((launch) => launch.slug);
    return slugs.length > 0 ? this.favoritesService.buildComparisonUrl(slugs) : '';
  });

  readonly comparisonShareTitle = computed(() => {
    const current = this.launches();
    if (current.length === 1 && current[0]) {
      return `${current[0].nome} — Terraço`;
    }
    return `Comparativo de ${current.length} lançamentos — Terraço`;
  });

  readonly comparisonShareText = computed(() => {
    const current = this.launches();
    if (current.length === 0) {
      return 'Confira os lançamentos da Terraço em Belo Horizonte.';
    }
    if (current.length === 1 && current[0]) {
      return `Confira ${current[0].nome} (${current[0].bairro}) na Terraço.`;
    }
    const names = current.map((launch) => launch.nome).join(', ');
    return `Compare estes lançamentos na Terraço: ${names}.`;
  });

  readonly whatsappHref = computed(() => {
    const current = this.launches();
    if (current.length === 0) {
      return this.utmService.buildWhatsAppUrl(
        'Oi! Gostaria de receber informações sobre os lançamentos da Terraço.',
      );
    }

    const formattedItems = current.map((launch) => `${launch.nome} (${launch.bairro})`);
    if (formattedItems.length === 1) {
      return this.utmService.buildWhatsAppUrl(
        `Oi! Estou vendo o lançamento ${formattedItems[0]} na Terraço e gostaria de receber plantas e condições no meu WhatsApp.`,
      );
    }

    const lastItem = formattedItems[formattedItems.length - 1];
    const headItems = formattedItems.slice(0, -1).join(', ');
    return this.utmService.buildWhatsAppUrl(
      `Oi! Estou comparando estes lançamentos na Terraço: ${headItems} e ${lastItem}. Pode me enviar esse comparativo no meu WhatsApp?`,
    );
  });

  readonly subtitleText = computed(() => {
    const count = this.launchCount();
    if (count === 1) {
      return '1 lançamento selecionado em Belo Horizonte. Você pode adicionar outros empreendimentos pelo catálogo.';
    }
    return `${count} lançamentos lado a lado em Belo Horizonte com plantas, metragem, entrega e condições abertas.`;
  });

  constructor() {
    afterNextRender(() => {
      this.browserReady.set(true);
    });

    effect(() => {
      this.seoService.updateComparisonMeta(this.launches(), this.requestedSlugs());
    });

    afterRenderEffect({
      write: () => {
        const currentLaunches = this.launches();
        const comparisonTable = this.comparisonTableRef();
        const emptyPickerSelect = this.emptyPickerSelectRef()?.nativeElement ?? null;
        const emptyCatalogLink = this.emptyCatalogLinkRef()?.nativeElement ?? null;

        const pending = this.pendingRemoval;
        if (!pending) {
          return;
        }

        if (currentLaunches.some((launch) => launch.slug === pending.slug)) {
          return;
        }

        this.pendingRemoval = null;
        focusAdjacentOrFallback(
          comparisonTable?.getRemoveButtonElements() ?? [],
          pending.index,
          emptyPickerSelect ?? emptyCatalogLink ?? getPageFocusFallback(),
        );
      },
    });
  }

  saveAllToFavorites(): void {
    const slugs = this.launches().map((launch) => launch.slug);
    if (slugs.length === 0) {
      return;
    }

    this.favoritesService.addMany(slugs);
    const message =
      slugs.length === 1
        ? 'Lançamento salvo nos seus favoritos'
        : `${slugs.length} lançamentos salvos nos seus favoritos`;
    this.toast.success(message);
    this.liveAnnouncer.announce(message);
  }

  onPickerSelectionChange(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.selectedPickerSlug.set(target?.value ?? '');
  }

  onAddLaunch(slug: string): void {
    const trimmed = slug.trim();
    if (!trimmed || !this.canAddLaunch()) {
      return;
    }

    const currentSlugs = this.launches().map((launch) => launch.slug);
    if (currentSlugs.includes(trimmed)) {
      this.selectedPickerSlug.set('');
      return;
    }

    const nextSlugs = [...currentSlugs, trimmed].slice(0, MAX_COMPARISON_SLUGS);
    const added = this.catalogLaunches().find((launch) => launch.slug === trimmed);
    if (added) {
      this.liveAnnouncer.announce(`${added.nome} adicionado ao comparativo.`);
    }

    this.selectedPickerSlug.set('');

    void this.router.navigate(['/comparar'], {
      queryParams: { [COMPARISON_QUERY_PARAM]: nextSlugs.join(',') },
      replaceUrl: true,
    });
  }

  onRemoveLaunch(slug: string, index?: number): void {
    const current = this.launches();
    const removedIndex = current.findIndex((launch) => launch.slug === slug);
    const removed = removedIndex >= 0 ? current[removedIndex] : undefined;
    const remainingSlugs = current
      .filter((launch) => launch.slug !== slug)
      .map((launch) => launch.slug);

    if (removed) {
      this.liveAnnouncer.announce(`${removed.nome} removido do comparativo.`);
    }

    const pending =
      removed !== undefined
        ? {
            slug,
            index: typeof index === 'number' && index >= 0 ? index : Math.max(0, removedIndex),
          }
        : null;
    this.pendingRemoval = pending;

    void Promise.resolve(
      this.router.navigate(['/comparar'], {
        queryParams:
          remainingSlugs.length > 0 ? { [COMPARISON_QUERY_PARAM]: remainingSlugs.join(',') } : {},
        replaceUrl: true,
      }),
    ).then(
      (navigated) => {
        if (navigated === false && pending && this.pendingRemoval === pending) {
          this.pendingRemoval = null;
        }
      },
      () => {
        if (pending && this.pendingRemoval === pending) {
          this.pendingRemoval = null;
        }
      },
    );
  }
}
