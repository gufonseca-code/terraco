import { NgOptimizedImage } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { type Params, RouterLink } from '@angular/router';
import { BairroDetailSkeletonComponent } from '../components/bairros/bairro-detail-skeleton.component';
import { LaunchCardComponent } from '../components/launches/launch-card.component';
import { LaunchMapComponent } from '../components/launches/launch-map.component';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { EditorialLinkComponent } from '../components/shared/editorial-link.component';
import {
  FaqAccordionComponent,
  type FaqAccordionItem,
} from '../components/shared/faq-accordion.component';
import { InlineErrorRecoveryComponent } from '../components/shared/inline-error-recovery.component';
import { M3ButtonDirective, M3ChipDirective } from '../components/shared/m3-tactile.directives';
import { SectionHandoffComponent } from '../components/shared/section-handoff.component';
import { ViewTransitionDirective } from '../components/shared/view-transition.directive';
import { type BairroSummary } from '../core/bairros.types';
import { BairrosService } from '../core/bairros.service';
import { BRL_CURRENCY_FORMATTER, normalizeSearchText } from '../core/format.utils';
import { type LancamentoSummary, isValidGeoCoordinates } from '../core/lancamentos.helpers';
import { LancamentosService } from '../core/lancamentos.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';
import { type BairroInventory, resolveBairroInventory } from './bairros-index.helpers';
import { NotFoundPageComponent } from './not-found.page';
import { TransientErrorPageComponent } from './transient-error.page';

interface EditorialPillar {
  readonly index: string;
  readonly title: string;
  readonly content: string;
}

interface CatalogLinkTarget {
  readonly label: string;
  readonly queryParams: Params | null;
}

@Component({
  selector: 'app-bairro-detail-page',
  imports: [
    NgOptimizedImage,
    PageShellComponent,
    BairroDetailSkeletonComponent,
    NotFoundPageComponent,
    TransientErrorPageComponent,
    LaunchCardComponent,
    LaunchMapComponent,
    BreadcrumbComponent,
    EditorialLinkComponent,
    FaqAccordionComponent,
    InlineErrorRecoveryComponent,
    M3ButtonDirective,
    M3ChipDirective,
    SectionHandoffComponent,
    ViewTransitionDirective,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bairro-detail.page.html',
})
export class BairroDetailPageComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);

  readonly slug = input<string>('');
  readonly boundaryAttempt = signal<number>(0);

  readonly bairro = computed(() => this.bairrosService.getBySlug(this.slug()));
  readonly isLoadingBairro = computed<boolean>(
    () => this.bairrosService.isLoadingDetail?.() ?? false,
  );
  readonly detailStatus = computed(
    () => this.bairrosService.getDetailStatus?.(this.slug()) ?? 'idle',
  );
  readonly isError = computed(() => this.detailStatus() === 'error');

  readonly breadcrumbs = computed<readonly BreadcrumbItem[]>(() => {
    const current = this.bairro();
    return [
      { label: 'Início', route: '/' },
      { label: 'Bairros', route: '/bairros' },
      { label: current?.nome ?? '' },
    ];
  });

  readonly editorialPillars = computed<readonly EditorialPillar[]>(() => {
    const current = this.bairro();
    if (!current) {
      return [];
    }
    return [
      {
        index: '01',
        title: 'Mobilidade e acesso',
        content: current.mobilidade,
      },
      {
        index: '02',
        title: 'Serviços e arredores',
        content: current.servicos,
      },
      {
        index: '03',
        title: 'Perfil dos lançamentos',
        content: current.perfilImoveis,
      },
    ];
  });

  readonly isLoadingLaunches = computed<boolean>(
    () => this.lancamentosService.isLoadingList?.() ?? false,
  );
  readonly hasLaunchesError = computed<boolean>(
    () => this.lancamentosService.listError?.() ?? false,
  );

  readonly bairroInventory = computed<BairroInventory | null>(() => {
    const current = this.bairro();
    if (!current) {
      return null;
    }
    return resolveBairroInventory(current, this.lancamentosService.lancamentos());
  });

  readonly matchingLaunches = computed<readonly LancamentoSummary[]>(
    () => this.bairroInventory()?.directMatches ?? [],
  );

  readonly nearbyLaunches = computed<readonly LancamentoSummary[]>(
    () => this.bairroInventory()?.nearbyMatches ?? [],
  );

  readonly primaryNearbyLaunch = computed<LancamentoSummary | null>(
    () => this.nearbyLaunches()[0] ?? null,
  );

  readonly primaryNearbyLaunchSummary = computed<string | null>(() => {
    const launch = this.primaryNearbyLaunch();
    if (!launch) {
      return null;
    }
    const parts = [launch.nome, launch.bairro, launch.quartos];
    if (typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0) {
      parts.push(`a partir de ${BRL_CURRENCY_FORMATTER.format(launch.precoAPartirDe)}`);
    }
    return parts.filter(Boolean).join(' · ');
  });

  readonly mapLaunches = computed<readonly LancamentoSummary[]>(() =>
    [...this.matchingLaunches(), ...this.nearbyLaunches()].filter((item) =>
      isValidGeoCoordinates(item.geo),
    ),
  );

  readonly hasNeighborhoodMap = computed<boolean>(
    () => isValidGeoCoordinates(this.bairro()?.geo) || this.mapLaunches().length > 0,
  );

  readonly headerCatalogLink = computed<CatalogLinkTarget>(() => {
    if (this.isLoadingLaunches() || this.hasLaunchesError()) {
      return { label: 'Abrir no catálogo completo', queryParams: null };
    }
    const inventory = this.bairroInventory();
    if (!inventory) {
      return { label: 'Abrir no catálogo completo', queryParams: null };
    }
    return {
      label: inventory.catalogLinkLabel,
      queryParams: inventory.catalogQuery ? { bairro: inventory.catalogQuery } : null,
    };
  });

  readonly nearbyFallbackCaption = computed<string | null>(() => {
    if (this.isLoadingLaunches() || this.hasLaunchesError()) {
      return null;
    }
    const current = this.bairro();
    const inventory = this.bairroInventory();
    if (!current || !inventory?.isNearbyOnly || !inventory.primaryNearbyBairro) {
      return null;
    }
    const optionLabel = inventory.launchCount === 1 ? 'opção vizinha' : 'opções vizinhas';
    return `Sem lançamentos abertos no ${current.nome} no momento · mostrando ${optionLabel} no ${inventory.primaryNearbyBairro}`;
  });

  readonly primaryNearbyBairroGuide = computed<BairroSummary | null>(() => {
    const current = this.bairro();
    const primaryNearby = this.bairroInventory()?.primaryNearbyBairro;
    if (!current || !primaryNearby) {
      return null;
    }
    const normalizedTarget = normalizeSearchText(primaryNearby);
    return (
      this.bairrosService
        .bairros()
        .find(
          (item) =>
            item.slug !== current.slug && normalizeSearchText(item.nome) === normalizedTarget,
        ) ?? null
    );
  });

  readonly otherBairros = computed<BairroSummary[]>(() => {
    const current = this.bairro();
    return this.bairrosService.bairros().filter((item) => item.slug !== current?.slug);
  });

  readonly bairroWhatsappHref = computed(() => {
    const current = this.bairro();
    const message = current
      ? `Olá! Estava lendo o guia do bairro ${current.nome} e gostaria de tirar dúvidas sobre lançamentos e moradia na região.`
      : 'Olá! Gostaria de tirar dúvidas sobre bairros e lançamentos em Belo Horizonte.';
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly bairroAlertWhatsappHref = computed(() => {
    const current = this.bairro();
    const message = current
      ? `Olá! Gostaria de receber aviso no WhatsApp assim que abrir um novo lançamento no bairro ${current.nome}, em Belo Horizonte.`
      : 'Olá! Gostaria de receber aviso no WhatsApp sobre novos lançamentos em Belo Horizonte.';
    return this.utmService.buildWhatsAppUrl(message);
  });

  readonly faqItems = computed<readonly FaqAccordionItem[]>(() => {
    const current = this.bairro();
    if (!current) {
      return [];
    }
    return current.faqs.map((faq) => ({
      question: faq.pergunta,
      answer: faq.resposta,
    }));
  });

  constructor() {
    effect(() => {
      const current = this.bairro();
      if (current) {
        this.seoService.updateBairroMeta(current, this.matchingLaunches(), this.nearbyLaunches());
      } else if (this.isError()) {
        this.seoService.updateTransientErrorMeta?.();
      } else if (!this.isLoadingBairro()) {
        this.seoService.updateNotFoundMeta();
      }
    });
  }

  retry(): void {
    this.boundaryAttempt.update((n) => n + 1);
    void this.bairrosService.retryBySlug?.(this.slug());
  }

  retryLaunches(): void {
    void this.lancamentosService.retryList?.();
  }
}
