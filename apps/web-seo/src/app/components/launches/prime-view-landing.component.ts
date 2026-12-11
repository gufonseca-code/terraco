import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import {
  BairrosService,
  FocusNavigationService,
  LancamentosService,
  UtmService,
  ViewportInsetsService,
  isAllowedMediaEmbedUrl,
  type BairroSummary,
  type Lancamento,
  type LancamentoSummary,
  type LaunchEmbedMediaItem,
  type LaunchFloorPlan,
  type LaunchMediaCategoryFilter,
  type LaunchMediaItem,
  type LaunchMediaMode,
} from '../../core';
import { captureActiveElement } from '../shared/dialog.utils';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import { M3ButtonDirective } from '../shared/m3-tactile.directives';
import { ImageLightboxComponent } from './image-lightbox.component';
import { LaunchCardComponent } from './launch-card.component';
import { LaunchFloorPlansComponent } from './launch-floor-plans.component';
import { LaunchGalleryGridComponent } from './launch-gallery-grid.component';
import { LaunchHeroHeaderComponent } from './launch-hero-header.component';
import { LaunchJourneyComponent } from './launch-journey.component';
import { LaunchPaymentConditionsComponent } from './launch-payment-conditions.component';
import { LaunchPillarsSurroundComponent } from './launch-pillars-surround.component';
import { LaunchSectionNavComponent } from './launch-section-nav.component';
import { LaunchSimulatorComponent } from './launch-simulator.component';
import { LaunchWhatsappIntentStripComponent } from './launch-whatsapp-intent-strip.component';

export type { LaunchIntentKey } from './launch-whatsapp-intent-strip.component';

@Component({
  selector: 'app-prime-view-landing',
  imports: [
    EditorialLinkComponent,
    M3ButtonDirective,
    ImageLightboxComponent,
    LaunchCardComponent,
    LaunchFloorPlansComponent,
    LaunchGalleryGridComponent,
    LaunchHeroHeaderComponent,
    LaunchJourneyComponent,
    LaunchPaymentConditionsComponent,
    LaunchPillarsSurroundComponent,
    LaunchSectionNavComponent,
    LaunchSimulatorComponent,
    LaunchWhatsappIntentStripComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './prime-view-landing.component.html',
})
export class PrimeViewLandingComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);
  private readonly focusNavigation = inject(FocusNavigationService);
  private readonly viewportInsets = inject(ViewportInsetsService);

  private readonly sectionNav = viewChild<LaunchSectionNavComponent>('sectionNav');

  readonly item = input.required<Lancamento>();
  readonly itemSlug = computed(() => this.item().slug);

  readonly otherLaunches = computed<readonly LancamentoSummary[]>(() =>
    this.lancamentosService.lancamentos().filter((launch) => launch.slug !== this.item().slug),
  );

  readonly hasPrice = computed(() => {
    const price = this.item().precoAPartirDe;
    return typeof price === 'number' && price > 0;
  });

  readonly hasPilares = computed(
    () => Boolean(this.item().pilares?.length) || this.item().diferenciais.length > 0,
  );

  readonly hasEntorno = computed(() => Boolean(this.item().entorno?.length));

  readonly hasPlantas = computed(() => Boolean(this.item().plantas?.length));

  readonly galleryImages = computed<readonly LaunchMediaItem[]>(() => this.item().galeria ?? []);

  readonly galleryVideos = computed<readonly LaunchEmbedMediaItem[]>(() =>
    (this.item().videos ?? []).filter((video) => isAllowedMediaEmbedUrl(video.url)),
  );

  readonly galleryTour360 = computed<LaunchEmbedMediaItem | null>(() => {
    const tour = this.item().tour360;
    return tour && isAllowedMediaEmbedUrl(tour.url) ? tour : null;
  });

  readonly hasVideos = computed(() => this.galleryVideos().length > 0);
  readonly hasTour360 = computed(() => this.galleryTour360() !== null);

  readonly featuredGalleryImages = computed<readonly LaunchMediaItem[]>(() =>
    this.galleryImages().slice(0, 8),
  );

  readonly heroSecondaryImages = computed<readonly LaunchMediaItem[]>(() => {
    const coverUrl = this.item().imagem;
    return this.galleryImages()
      .filter((media) => media.url !== coverUrl)
      .slice(0, 2);
  });

  readonly hasGallery = computed(
    () => this.galleryImages().length > 0 || this.hasVideos() || this.hasTour360(),
  );

  readonly hasFaqs = computed(() => Boolean(this.item().faqs?.length));

  readonly bairroGuideSlug = computed<string | null>(() => {
    const currentBairro = this.item().bairro;
    const match = this.bairrosService
      .bairros()
      .find((guide: BairroSummary) => guide.matchBairros.includes(currentBairro));
    return match?.slug ?? null;
  });

  readonly lightboxOpen = linkedSignal({
    source: this.itemSlug,
    computation: () => false,
  });
  readonly lightboxIndex = linkedSignal({
    source: this.itemSlug,
    computation: () => 0,
  });
  readonly lightboxCategory = linkedSignal<string, LaunchMediaCategoryFilter>({
    source: this.itemSlug,
    computation: () => 'all',
  });
  readonly lightboxMode = linkedSignal<string, LaunchMediaMode>({
    source: this.itemSlug,
    computation: () => 'photos',
  });
  readonly lightboxOpener = linkedSignal<string, HTMLElement | null>({
    source: this.itemSlug,
    computation: () => null,
  });
  readonly selectedPlanForWhatsapp = linkedSignal<string, LaunchFloorPlan | null>({
    source: this.itemSlug,
    computation: () => null,
  });

  readonly specialConditionsWhatsappHref = computed(() => {
    const currentItem = this.item();
    return this.utmService.buildWhatsAppUrl(
      `Oi! Quero receber a tabela atualizada e condições de pagamento do ${currentItem.nome} (${currentItem.bairro}).`,
    );
  });

  onFloorPlanInquiry(plan: LaunchFloorPlan): void {
    this.selectedPlanForWhatsapp.set(plan);
    this.focusNavigation.jumpToTarget('contato-whatsapp', {
      offset: () => {
        const sharedTopInset = this.viewportInsets.topInset();
        return sharedTopInset > 0 ? sharedTopInset + 24 : 142;
      },
      settleDelayMs: 550,
    });
  }

  clearSelectedPlanForWhatsapp(): void {
    this.selectedPlanForWhatsapp.set(null);
  }

  openLightbox(index: number, category: LaunchMediaCategoryFilter = 'all'): void {
    if (!this.hasGallery()) return;
    this.lightboxOpener.set(captureActiveElement());
    this.lightboxMode.set('photos');
    this.lightboxCategory.set(category);
    this.lightboxIndex.set(index);
    this.lightboxOpen.set(true);
  }

  openLightboxForCategory(payload: { category: LaunchMediaCategoryFilter; index: number }): void {
    this.openLightbox(payload.index, payload.category);
  }

  openMediaHub(mode: LaunchMediaMode): void {
    if (mode === 'video' && !this.hasVideos()) return;
    if (mode === 'tour360' && !this.hasTour360()) return;
    if (mode === 'photos' && this.galleryImages().length === 0) return;
    this.lightboxOpener.set(captureActiveElement());
    this.lightboxMode.set(mode);
    this.lightboxCategory.set('all');
    this.lightboxIndex.set(0);
    this.lightboxOpen.set(true);
  }

  openLightboxForMedia(media: LaunchMediaItem): void {
    const idx = this.galleryImages().findIndex((item) => item.url === media.url);
    this.openLightbox(idx >= 0 ? idx : 0, 'all');
  }

  closeLightbox(): void {
    this.lightboxOpen.set(false);
  }

  scrollToSection(event: MouseEvent, sectionId: string): void {
    this.sectionNav()?.scrollToSection(event, sectionId);
  }
}
