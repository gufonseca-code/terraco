import { NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  buildLaunchShareUrl,
  formatCurrencyBRL,
  type Lancamento,
  type LaunchMediaItem,
} from '../../core';
import { BreadcrumbComponent, type BreadcrumbItem } from '../shared/breadcrumb.component';
import { ImageLoadedDirective } from '../shared/image-loaded.directive';
import { M3ButtonDirective, M3MediaTileDirective } from '../shared/m3-tactile.directives';
import { ShareButtonComponent } from '../shared/share-button.component';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { ViewTransitionDirective } from '../shared/view-transition.directive';
import { FavoriteButtonComponent } from './favorite-button.component';

interface HeroMetricItem {
  readonly label: string;
  readonly value: string;
  readonly highlight?: boolean;
  readonly tabular?: boolean;
}

@Component({
  selector: 'app-launch-hero-header',
  imports: [
    NgOptimizedImage,
    RouterLink,
    BreadcrumbComponent,
    M3ButtonDirective,
    M3MediaTileDirective,
    ImageLoadedDirective,
    TerracoIconComponent,
    ViewTransitionDirective,
    FavoriteButtonComponent,
    ShareButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './launch-hero-header.component.html',
})
export class LaunchHeroHeaderComponent {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  readonly item = input.required<Lancamento>();
  readonly bairroGuideSlug = input<string | null>(null);
  readonly galleryCount = input<number>(0);
  readonly heroSecondaryImages = input<readonly LaunchMediaItem[]>([]);
  readonly hasPlantas = input<boolean>(false);

  readonly openGallery = output<number>();
  readonly openMedia = output<LaunchMediaItem>();
  readonly navigateToSection = output<{ event: MouseEvent; sectionId: string }>();

  readonly shareUrl = computed(() => buildLaunchShareUrl(this.item().slug, this.isBrowser));

  readonly breadcrumbs = computed<readonly BreadcrumbItem[]>(() => [
    { label: 'Início', route: '/' },
    { label: 'Lançamentos', route: '/lancamentos' },
    { label: this.item().nome },
  ]);

  readonly formattedPrice = computed<string | null>(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && price > 0 ? formatCurrencyBRL(price) : null;
  });

  readonly heroMetrics = computed<readonly HeroMetricItem[]>(() => {
    const current = this.item();
    const metrics: HeroMetricItem[] = [];

    const rawQuartos = current.quartos.trim();
    if (rawQuartos) {
      metrics.push({
        label: 'Dormitórios',
        value:
          rawQuartos === '1 e 2 quartos com suíte'
            ? '1 e 2 quartos · suíte nos de 2 quartos'
            : rawQuartos,
      });
    }
    if (current.metragem.trim()) {
      metrics.push({
        label: 'Metragem',
        value: current.metragem,
        tabular: true,
      });
    }
    const price = this.formattedPrice();
    if (price) {
      metrics.push({
        label: 'A partir de',
        value: price,
        highlight: true,
        tabular: true,
      });
    }
    const monthlyCosts = current.custosMensaisEstimados;
    if (typeof monthlyCosts?.condominioMensal === 'number' && monthlyCosts.condominioMensal > 0) {
      metrics.push({
        label: 'Condomínio (est.)',
        value: `${formatCurrencyBRL(monthlyCosts.condominioMensal)}/mês`,
        tabular: true,
      });
    }
    if (typeof monthlyCosts?.iptuMensal === 'number' && monthlyCosts.iptuMensal > 0) {
      metrics.push({
        label: 'IPTU (est.)',
        value: `${formatCurrencyBRL(monthlyCosts.iptuMensal)}/mês`,
        tabular: true,
      });
    }
    if (current.precoMetroQuadrado?.trim()) {
      metrics.push({
        label: 'Valor por m²',
        value: current.precoMetroQuadrado,
        tabular: true,
      });
    }
    if (typeof current.entradaMinima === 'number' && current.entradaMinima > 0) {
      const fluxo = current.fluxoDireto;
      metrics.push({
        label: fluxo
          ? `Sinal (${fluxo.sinalPercentual}% em ${fluxo.sinalParcelas}×)`
          : 'Entrada inicial',
        value: formatCurrencyBRL(current.entradaMinima),
        tabular: true,
      });
    }

    const entrega = current.entrega?.trim();
    const prazos = current.fluxoDireto?.prazosMeses;
    if (entrega) {
      metrics.push({
        label: 'Entrega',
        value: entrega,
        tabular: true,
      });
    } else if (prazos && prazos.length > 0) {
      metrics.push({
        label: 'Entrega',
        value: `Chaves no mês ${prazos.join(' ou ')}`,
        tabular: true,
      });
    }

    if (current.vagas.trim()) {
      metrics.push({ label: 'Vagas', value: current.vagas, tabular: true });
    }

    if (!price && current.tipologias.trim() && metrics.length < 4) {
      metrics.push({ label: 'Tipologias', value: current.tipologias });
    }

    return metrics;
  });
}
