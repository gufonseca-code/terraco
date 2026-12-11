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
  TERRACO_IMAGE_INTRINSIC_WIDTHS,
  TERRACO_IMAGE_WIDTH_VARIANTS,
  buildResponsiveSrcset,
  terracoImageLoader,
} from '../../app.config';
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

const HERO_IMAGE_SIZES =
  '(max-width: 639px) calc(100vw - 32px), (max-width: 1023px) calc(100vw - 48px), 50vw';
const HERO_PREVIEW_SIZES = '(min-width: 1280px) 176px, 15vw';
const HERO_PREVIEW_MAX_WIDTH = 640;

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
  readonly heroImageSizes = HERO_IMAGE_SIZES;
  readonly previewImageSizes = HERO_PREVIEW_SIZES;
  readonly heroImageSrcset = computed(() => buildResponsiveSrcset(this.item().imagem));

  previewSrc(src: string): string {
    return terracoImageLoader({ src, width: 400 });
  }

  previewSrcset(src: string): string | null {
    if (!Object.hasOwn(TERRACO_IMAGE_WIDTH_VARIANTS, src)) {
      return null;
    }

    const variants = TERRACO_IMAGE_WIDTH_VARIANTS[src] ?? [];
    if (variants.length === 0) {
      return null;
    }

    const intrinsicWidth = Object.hasOwn(TERRACO_IMAGE_INTRINSIC_WIDTHS, src)
      ? TERRACO_IMAGE_INTRINSIC_WIDTHS[src]
      : undefined;

    const candidateWidths = new Set<number>();
    for (const width of variants) {
      if (
        width > 0 &&
        width <= HERO_PREVIEW_MAX_WIDTH &&
        (intrinsicWidth === undefined || width < intrinsicWidth)
      ) {
        candidateWidths.add(width);
      }
    }

    if (
      typeof intrinsicWidth === 'number' &&
      Number.isFinite(intrinsicWidth) &&
      intrinsicWidth > 0 &&
      intrinsicWidth <= HERO_PREVIEW_MAX_WIDTH
    ) {
      candidateWidths.add(intrinsicWidth);
    }

    if (candidateWidths.size === 0) {
      return null;
    }

    return Array.from(candidateWidths)
      .sort((a, b) => a - b)
      .map((width) => `${terracoImageLoader({ src, width })} ${width}w`)
      .join(', ');
  }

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
