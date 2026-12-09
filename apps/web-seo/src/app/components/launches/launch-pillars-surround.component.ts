import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { type Lancamento, type LaunchEntornoItem, type LaunchPilarGroup } from '../../core';
import { M3ChipDirective } from '../shared/m3-tactile.directives';

@Component({
  selector: 'app-launch-pillars-surround',
  imports: [Tabs, TabList, Tab, TabPanel, TabContent, M3ChipDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block space-y-12 sm:space-y-14',
  },
  template: `
    <!-- Pilares do Empreendimento por Abas/Chips M3E -->
    @if (pilaresList().length > 0) {
      <section
        id="pilares"
        ngTabs
        aria-labelledby="pilares-heading"
        class="border-t border-border-subtle pt-12 scroll-mt-28"
      >
        <div class="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div class="max-w-xl space-y-1.5">
            <h2
              id="pilares-heading"
              class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
            >
              O que o condomínio e o apartamento oferecem
            </h2>
            <p class="text-[14px] font-normal text-ink-muted sm:text-[15px]">
              Explore por dimensão para ver os itens completos sem poluir a tela.
            </p>
          </div>

          <div
            ngTabList
            aria-label="Dimensões do empreendimento"
            orientation="horizontal"
            selectionMode="follow"
            [selectedTab]="activePilar()?.id"
            (selectedTabChange)="onPilarTabChange($event)"
            class="flex flex-wrap items-center gap-2"
          >
            @for (pilar of pilaresList(); track pilar.id) {
              @let active = activePilar()?.id === pilar.id;
              <button
                type="button"
                ngTab
                [value]="pilar.id"
                appM3Chip
                tone="light"
                [active]="active"
                class="inline-flex min-h-[44px] items-center gap-2 px-4 py-1.5 text-[13px] sm:min-h-[40px] sm:text-[14px]"
              >
                <span>{{ pilar.label }}</span>
              </button>
            }
          </div>
        </div>

        @for (pilar of pilaresList(); track pilar.id) {
          <div
            ngTabPanel
            [value]="pilar.id"
            [hidden]="activePilar()?.id !== pilar.id"
            class="mt-6 border-t border-border-subtle pt-5 sm:mt-7 sm:pt-6"
          >
            <ng-template ngTabContent />
            @if (pilar.subgrupos?.length) {
              <div class="grid gap-8 md:grid-cols-2">
                @for (sub of pilar.subgrupos ?? []; track sub.titulo) {
                  <div class="space-y-3">
                    <h3
                      class="font-display text-[1.125rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
                    >
                      {{ sub.titulo }}
                    </h3>
                    <ul class="space-y-2.5">
                      @for (entry of sub.itens; track entry) {
                        <li
                          class="flex items-start gap-2.5 text-[15px] font-normal leading-[1.5] text-ink"
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 20 20"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="2"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            class="mt-1 h-4 w-4 shrink-0 text-brand"
                          >
                            <path d="M4.5 10.5 8 14l7.5-8" />
                          </svg>
                          <span>{{ entry }}</span>
                        </li>
                      }
                    </ul>
                  </div>
                }
              </div>
            } @else {
              <ul
                class="grid grid-cols-1 gap-x-10 gap-y-2.5 sm:grid-cols-2 sm:gap-y-3 lg:grid-cols-3"
              >
                @for (entry of pilar.itens; track entry) {
                  <li
                    class="flex items-start gap-2.5 text-[15px] font-normal leading-[1.5] text-ink"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      class="mt-1 h-4 w-4 shrink-0 text-brand"
                    >
                      <path d="M4.5 10.5 8 14l7.5-8" />
                    </svg>
                    <span>{{ entry }}</span>
                  </li>
                }
              </ul>
            }
          </div>
        }
      </section>
    }

    <!-- Entorno & Deslocamentos (sem iframe) -->
    @if (entornoItems().length > 0) {
      <section
        id="entorno"
        ngTabs
        aria-labelledby="entorno-heading"
        class="border-t border-border-subtle pt-12 scroll-mt-28"
      >
        <div class="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div class="space-y-2">
            <h2
              id="entorno-heading"
              class="font-display text-[clamp(1.5rem,2.6vw,2rem)] font-medium not-italic leading-[1.15] tracking-[-0.02em] text-ink"
            >
              Entorno &amp; Deslocamentos
            </h2>
            <p class="text-[14px] font-normal text-ink-muted sm:text-[15px]">
              {{ item().endereco }} · {{ item().bairro }}, {{ item().cidade }} -
              {{ item().uf }}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            @if (hasEntornoModes()) {
              <div
                ngTabList
                aria-label="Modo de deslocamento"
                orientation="horizontal"
                selectionMode="follow"
                [selectedTab]="entornoMode()"
                (selectedTabChange)="onEntornoTabChange($event)"
                class="flex items-center gap-2"
              >
                <button
                  type="button"
                  ngTab
                  value="a-pe"
                  appM3Chip
                  tone="light"
                  [active]="entornoMode() === 'a-pe'"
                  class="inline-flex min-h-[44px] items-center px-4 py-1.5 text-[13px] sm:min-h-[38px]"
                >
                  A pé
                </button>
                <button
                  type="button"
                  ngTab
                  value="carro"
                  appM3Chip
                  tone="light"
                  [active]="entornoMode() === 'carro'"
                  class="inline-flex min-h-[44px] items-center px-4 py-1.5 text-[13px] sm:min-h-[38px]"
                >
                  De carro
                </button>
              </div>
            }

            <a
              [href]="googleMapsHref()"
              target="_blank"
              rel="noopener noreferrer"
              class="terraco-link-editorial inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-brand hover:text-brand-hover sm:min-h-[38px]"
            >
              <span>Abrir rotas no Google Maps</span>
              <span aria-hidden="true" class="terraco-link-arrow">↗</span>
            </a>
          </div>
        </div>

        @if (hasEntornoModes()) {
          <div ngTabPanel value="a-pe" [hidden]="entornoMode() !== 'a-pe'">
            <ng-template ngTabContent />
            <ul
              class="mt-6 grid grid-cols-1 gap-x-10 divide-y divide-border-subtle border-y border-border-subtle sm:grid-cols-2 lg:grid-cols-3"
            >
              @for (place of aPeEntornoItems(); track place.local + place.tempo) {
                <li
                  class="flex items-baseline justify-between gap-4 py-3.5 text-[14px] sm:text-[15px]"
                >
                  <span class="font-normal text-ink">{{ place.local }}</span>
                  <span class="shrink-0 font-medium text-[#1F6F50] tabular-nums">
                    {{ place.tempo }}
                  </span>
                </li>
              }
            </ul>
          </div>
          <div ngTabPanel value="carro" [hidden]="entornoMode() !== 'carro'">
            <ng-template ngTabContent />
            <ul
              class="mt-6 grid grid-cols-1 gap-x-10 divide-y divide-border-subtle border-y border-border-subtle sm:grid-cols-2 lg:grid-cols-3"
            >
              @for (place of carroEntornoItems(); track place.local + place.tempo) {
                <li
                  class="flex items-baseline justify-between gap-4 py-3.5 text-[14px] sm:text-[15px]"
                >
                  <span class="font-normal text-ink">{{ place.local }}</span>
                  <span class="shrink-0 font-medium text-[#1F6F50] tabular-nums">
                    {{ place.tempo }}
                  </span>
                </li>
              }
            </ul>
          </div>
        } @else {
          <ul
            class="mt-6 grid grid-cols-1 gap-x-10 divide-y divide-border-subtle border-y border-border-subtle sm:grid-cols-2 lg:grid-cols-3"
          >
            @for (place of visibleEntornoItems(); track place.local + place.tempo) {
              <li
                class="flex items-baseline justify-between gap-4 py-3.5 text-[14px] sm:text-[15px]"
              >
                <span class="font-normal text-ink">{{ place.local }}</span>
                <span class="shrink-0 font-medium text-[#1F6F50] tabular-nums">
                  {{ place.tempo }}
                </span>
              </li>
            }
          </ul>
        }

        @if (item().contextoBairro; as ctx) {
          <div class="mt-8 border-t border-border-subtle pt-8">
            <div class="flex flex-col gap-1.5 sm:flex-row sm:items-baseline sm:justify-between">
              <h3
                class="font-display text-[1.25rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
              >
                {{ ctx.titulo }}
              </h3>
              <p class="text-[12px] font-normal text-ink-muted">
                {{ ctx.fonte }}
              </p>
            </div>

            <dl
              class="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-y border-border-subtle py-5 sm:grid-cols-4"
            >
              @for (stat of ctx.indicadores; track stat.rotulo) {
                <div class="flex flex-col-reverse justify-end gap-1">
                  <dt class="text-[13px] font-normal leading-[1.4] text-ink-muted">
                    {{ stat.rotulo }}
                  </dt>
                  <dd
                    class="font-display text-[clamp(1.25rem,2.2vw,1.625rem)] font-medium leading-[1.1] tracking-[-0.02em] text-ink tabular-nums"
                  >
                    {{ stat.valor }}
                  </dd>
                </div>
              }
            </dl>

            <p class="mt-4 max-w-[70ch] text-[14px] font-normal leading-[1.6] text-ink-muted">
              {{ ctx.resumoDemanda }}
            </p>
          </div>
        }
      </section>
    }
  `,
})
export class LaunchPillarsSurroundComponent {
  readonly item = input.required<Lancamento>();
  private readonly itemSlug = computed(() => this.item().slug);

  readonly selectedPilarId = linkedSignal<string, string>({
    source: this.itemSlug,
    computation: () => 'lazer',
  });

  readonly entornoMode = linkedSignal<string, 'a-pe' | 'carro'>({
    source: this.itemSlug,
    computation: () => 'a-pe',
  });

  readonly pilaresList = computed<readonly LaunchPilarGroup[]>(() => {
    const current = this.item();
    if (current.pilares?.length) {
      return current.pilares;
    }
    if (current.diferenciais.length > 0) {
      return [
        {
          id: 'lazer',
          label: 'Diferenciais',
          itens: current.diferenciais,
        },
      ];
    }
    return [];
  });

  readonly activePilar = computed<LaunchPilarGroup | null>(() => {
    const list = this.pilaresList();
    if (list.length === 0) return null;
    const id = this.selectedPilarId();
    return list.find((p) => p.id === id) ?? list[0];
  });

  readonly entornoItems = computed<readonly LaunchEntornoItem[]>(() => this.item().entorno ?? []);

  readonly hasEntornoModes = computed(
    () =>
      this.entornoItems().some((item) => item.modo === 'a-pe') &&
      this.entornoItems().some((item) => item.modo === 'carro'),
  );

  readonly aPeEntornoItems = computed<readonly LaunchEntornoItem[]>(() =>
    this.entornoItems().filter((item) => item.modo === 'a-pe'),
  );

  readonly carroEntornoItems = computed<readonly LaunchEntornoItem[]>(() =>
    this.entornoItems().filter((item) => item.modo === 'carro'),
  );

  readonly visibleEntornoItems = computed<readonly LaunchEntornoItem[]>(() => {
    const items = this.entornoItems();
    if (!this.hasEntornoModes()) {
      return items;
    }
    const mode = this.entornoMode();
    return items.filter((item) => item.modo === mode);
  });

  readonly googleMapsHref = computed(() => {
    const current = this.item();
    const q = `${current.endereco}, ${current.bairro}, ${current.cidade} - ${current.uf}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
  });

  selectPilar(id: string): void {
    this.selectedPilarId.set(id);
  }

  onPilarTabChange(value: string | undefined): void {
    if (value) {
      this.selectedPilarId.set(value);
    }
  }

  setEntornoMode(mode: 'a-pe' | 'carro'): void {
    this.entornoMode.set(mode);
  }

  onEntornoTabChange(value: string | undefined): void {
    if (value === 'a-pe' || value === 'carro') {
      this.entornoMode.set(value);
    }
  }
}
