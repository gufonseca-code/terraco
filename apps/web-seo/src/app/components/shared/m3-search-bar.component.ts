import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  linkedSignal,
  model,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  BAIRROS_BH,
  BairrosService,
  LancamentosService,
  formatCurrencyBRL,
  matchesTipologiaFilter,
  normalizeSearchText,
} from '../../core';

interface LaunchSuggestion {
  readonly kind: 'launch';
  readonly slug: string;
  readonly name: string;
  readonly bairro: string;
  readonly quartos: string;
  readonly showQuartos: boolean;
  readonly quartosPrefix: string;
  readonly quartosMatch: string;
  readonly quartosSuffix: string;
  readonly priceLabel: string | null;
  readonly prefix: string;
  readonly match: string;
  readonly suffix: string;
}

interface NeighborhoodSuggestion {
  readonly kind: 'neighborhood';
  readonly name: string;
  readonly count: number;
  readonly guideSlug: string | null;
  readonly prefix: string;
  readonly match: string;
  readonly suffix: string;
}

type SearchSuggestion = LaunchSuggestion | NeighborhoodSuggestion;

function splitHighlight(
  text: string,
  normalizedQuery: string,
): { prefix: string; match: string; suffix: string } {
  if (!normalizedQuery) {
    return { prefix: text, match: '', suffix: '' };
  }

  // Build accent-stripped index map back to original string positions.
  const chars = Array.from(text);
  let normalized = '';
  const indexMap: number[] = [];

  for (let i = 0; i < chars.length; i++) {
    const stripped = chars[i]
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    for (const ch of stripped) {
      normalized += ch;
      indexMap.push(i);
    }
  }

  const matchStart = normalized.indexOf(normalizedQuery);
  if (matchStart === -1) {
    return { prefix: text, match: '', suffix: '' };
  }

  const origStart = indexMap[matchStart];
  const origEnd = indexMap[matchStart + normalizedQuery.length - 1] + 1;

  return {
    prefix: chars.slice(0, origStart).join(''),
    match: chars.slice(origStart, origEnd).join(''),
    suffix: chars.slice(origEnd).join(''),
  };
}

@Component({
  selector: 'app-m3-search-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block relative z-20',
    '[class.z-40]': 'isDropdownVisible()',
    style: 'view-transition-name: terraco-search-bar',
    '(document:click)': 'onDocumentClick($event)',
  },
  template: `
    <div #containerRef (focusout)="onContainerFocusOut($event)" class="relative w-full">
      <form
        (submit)="handleSubmit($event)"
        role="search"
        toolname="search_launches"
        tooldescription="Busca lançamentos imobiliários em Belo Horizonte por bairro, nome do empreendimento ou tipologia."
        toolautosubmit
        [attr.aria-label]="ariaLabel()"
        [class]="barClasses()"
      >
        <label [attr.for]="inputId()" class="sr-only">
          {{ labelText() }}
        </label>

        <!-- Leading Search Icon (M3 Expressive) -->
        <span
          aria-hidden="true"
          [class]="
            isFocused() || query().length > 0
              ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-brand transition-colors duration-150'
              : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors duration-150'
          "
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            class="h-[19px] w-[19px]"
          >
            <circle cx="11" cy="11" r="7.5" />
            <path d="m20 20-3.8-3.8" />
          </svg>
        </span>

        <input
          #inputRef
          [id]="inputId()"
          name="q"
          type="search"
          toolparamdescription="Nome do bairro em BH (ex: Estoril, Buritis, Santa Efigênia, Serrano), nome do lançamento ou tipologia (ex: 2 quartos)."
          role="combobox"
          autocomplete="off"
          aria-autocomplete="list"
          [attr.aria-expanded]="isDropdownVisible()"
          [attr.aria-controls]="isDropdownVisible() && hasSuggestions() ? listboxId() : null"
          [attr.aria-activedescendant]="activeOptionId()"
          enterkeyhint="search"
          [value]="query()"
          (focus)="onFocus()"
          (blur)="onBlur($event)"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
          [placeholder]="placeholder()"
          class="w-full min-w-0 bg-transparent py-2.5 pr-1 text-[15px] font-normal text-[#1C1B19] placeholder:text-[#5C5852] sm:text-base [&::-webkit-search-cancel-button]:hidden"
        />

        @if (query().length > 0) {
          <button
            type="button"
            (mousedown)="$event.preventDefault()"
            (click)="handleClear()"
            aria-label="Limpar busca"
            animate.enter="terraco-chip-enter"
            animate.leave="terraco-chip-leave"
            class="terraco-m3-icon-btn inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F3EFE6] text-[#5C5852] hover:bg-[#EAE3D5] hover:text-[#1C1B19] active:scale-[0.94] motion-reduce:transition-none motion-reduce:active:scale-100 sm:h-9 sm:w-9"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              stroke-width="1.85"
              stroke-linecap="round"
              stroke-linejoin="round"
              class="h-4 w-4"
            >
              <path d="M15 5 5 15" />
              <path d="m5 5 10 10" />
            </svg>
          </button>
        }

        <button type="submit" [class]="submitButtonClasses()">
          <span>{{ submitLabel() }}</span>
          @if (submitSuffix()) {
            <span class="hidden sm:inline">&nbsp;{{ submitSuffix() }}</span>
          }
        </button>
      </form>

      @if (isDropdownVisible()) {
        <div
          animate.enter="terraco-dropdown-panel-enter"
          animate.leave="terraco-dropdown-panel-leave"
          class="origin-top absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden rounded-[24px] border border-[#1C1B19]/10 bg-[#FAF8F4] p-2 shadow-floating"
        >
          @if (hasSuggestions()) {
            <div [id]="listboxId()" role="listbox" aria-label="Sugestões de busca">
              @if (matchingLaunches().length > 0) {
                <div role="group" aria-label="Lançamentos" class="flex flex-col gap-1">
                  <p
                    aria-hidden="true"
                    class="px-3 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C5852]"
                  >
                    Lançamentos
                  </p>

                  @for (item of matchingLaunches(); track item.slug; let i = $index) {
                    @let isActive = activeIndex() === i;
                    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- ARIA combobox option managed via aria-activedescendant; keyboard navigation and selection are handled on the combobox input. -->
                    <div
                      [id]="optionId(i)"
                      role="option"
                      [attr.aria-selected]="isActive"
                      (mousedown)="$event.preventDefault()"
                      (mouseenter)="setActiveIndex(i)"
                      (click)="selectSuggestion(item)"
                      [class]="
                        isActive
                          ? 'flex min-h-[48px] cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-[14px] border border-control-border-active bg-[#F3EFE6] px-3 py-2 text-[#1C1B19] shadow-[inset_0_0_0_1px_var(--color-control-border-active)] transition-colors duration-150 motion-reduce:transition-none'
                          : 'flex min-h-[48px] cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-[14px] border border-transparent px-3 py-2 text-[#1C1B19] transition-colors duration-150 hover:bg-[#F3EFE6] motion-reduce:transition-none'
                      "
                    >
                      <span class="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          [class]="
                            isActive
                              ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-action-soft text-control-border-active transition-colors duration-150 motion-reduce:transition-none'
                              : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3EFE6] text-[#1C1B19] transition-colors duration-150 motion-reduce:transition-none'
                          "
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            class="h-4 w-4"
                          >
                            <path
                              d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 12v.01M9 15v.01M9 18v.01"
                            />
                          </svg>
                        </span>

                        <span class="min-w-0">
                          <span class="terraco-wrap-text block text-[14px] leading-[1.35]">
                            @if (item.match) {
                              <span class="font-medium text-[#1C1B19]">{{ item.prefix }}</span><span
                                class="font-semibold text-[#C84B1B]"
                                >{{ item.match }}</span
                              ><span class="font-medium text-[#1C1B19]">{{ item.suffix }}</span>
                            } @else {
                              <span class="font-medium text-[#1C1B19]">{{ item.name }}</span>
                            }
                          </span>
                          <span
                            class="terraco-wrap-text block text-[12px] leading-[1.3] text-[#5C5852]"
                          >
                            {{ item.bairro }}
                            @if (item.showQuartos) {
                              <span aria-hidden="true"> · </span>
                              @if (item.quartosMatch) {
                                <span>{{ item.quartosPrefix }}</span><span
                                  class="font-semibold text-[#C84B1B]"
                                  >{{ item.quartosMatch }}</span
                                ><span>{{ item.quartosSuffix }}</span>
                              } @else {
                                <span>{{ item.quartos }}</span>
                              }
                            }
                          </span>
                        </span>
                      </span>

                      @if (item.priceLabel) {
                        <span
                          class="shrink-0 rounded-pill bg-[#F3EFE6] px-2.5 py-0.5 text-[12px] font-medium text-[#1C1B19] tabular-nums"
                        >
                          {{ item.priceLabel }}
                        </span>
                      }
                    </div>
                  }
                </div>
              }

              @if (matchingLaunches().length > 0 && matchingNeighborhoods().length > 0) {
                <div aria-hidden="true" class="my-1.5 border-t border-[#1C1B19]/10"></div>
              }

              @if (matchingNeighborhoods().length > 0) {
                <div role="group" aria-label="Bairros" class="flex flex-col gap-1">
                  <p
                    aria-hidden="true"
                    class="px-3 pt-1 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#5C5852]"
                  >
                    Bairros
                  </p>

                  @for (item of matchingNeighborhoods(); track item.name; let i = $index) {
                    @let globalIdx = matchingLaunches().length + i;
                    @let isActive = activeIndex() === globalIdx;
                    <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- ARIA combobox option managed via aria-activedescendant; keyboard navigation and selection are handled on the combobox input. -->
                    <div
                      [id]="optionId(globalIdx)"
                      role="option"
                      [attr.aria-selected]="isActive"
                      (mousedown)="$event.preventDefault()"
                      (mouseenter)="setActiveIndex(globalIdx)"
                      (click)="selectSuggestion(item)"
                      [class]="
                        isActive
                          ? 'flex min-h-[48px] cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-[14px] border border-control-border-active bg-[#F3EFE6] px-3 py-2 text-[#1C1B19] shadow-[inset_0_0_0_1px_var(--color-control-border-active)] transition-colors duration-150 motion-reduce:transition-none'
                          : 'flex min-h-[48px] cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-[14px] border border-transparent px-3 py-2 text-[#1C1B19] transition-colors duration-150 hover:bg-[#F3EFE6] motion-reduce:transition-none'
                      "
                    >
                      <span class="flex min-w-0 items-center gap-3">
                        <span
                          aria-hidden="true"
                          [class]="
                            isActive
                              ? 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-action-soft text-control-border-active transition-colors duration-150 motion-reduce:transition-none'
                              : 'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E5F2EC] text-[#1F6F50] transition-colors duration-150 motion-reduce:transition-none'
                          "
                        >
                          <svg
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            class="h-4 w-4"
                          >
                            <path
                              d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"
                            />
                            <circle cx="12" cy="10" r="3" />
                          </svg>
                        </span>

                        <span class="terraco-wrap-text text-[14px] leading-[1.35]">
                          @if (item.match) {
                            <span class="font-normal text-[#1C1B19]">{{ item.prefix }}</span><span
                              class="font-medium text-[#C84B1B]"
                              >{{ item.match }}</span
                            ><span class="font-normal text-[#1C1B19]">{{ item.suffix }}</span>
                          } @else {
                            <span class="font-normal text-[#1C1B19]">{{ item.name }}</span>
                          }
                        </span>
                      </span>

                      @if (item.count > 0) {
                        <span
                          [class]="
                            isActive
                              ? 'shrink-0 rounded-pill bg-[#E5F2EC] px-2.5 py-0.5 text-[12px] font-medium text-[#1F6F50] tabular-nums transition-colors duration-150 motion-reduce:transition-none'
                              : 'shrink-0 rounded-pill bg-[#F3EFE6] px-2.5 py-0.5 text-[12px] font-medium text-[#1C1B19] tabular-nums transition-colors duration-150 motion-reduce:transition-none'
                          "
                        >
                          {{ item.count }}
                          {{ item.count === 1 ? 'lançamento' : 'lançamentos' }}
                        </span>
                      } @else {
                        <span class="shrink-0 text-[12px] font-medium text-[#C84B1B]">
                          Ver guia
                        </span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          } @else {
            <div role="status" class="flex flex-col gap-3 px-3 py-3 text-left">
              <div class="space-y-1">
                <p class="terraco-wrap-text text-[14px] font-medium leading-[1.35] text-[#1C1B19]">
                  Nenhum lançamento encontrado para "{{ trimmedQuery() }}"
                </p>
                <p class="text-[12px] leading-[1.45] text-[#5C5852]">
                  Tente buscar por bairro atendido (como Estoril, Prado, Santa Efigênia ou Serrano),
                  nome do empreendimento ou tipologia (como 2 quartos ou studio).
                </p>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (mousedown)="$event.preventDefault()"
                  (click)="handleClear()"
                  class="terraco-m3-chip inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-pill border border-[#1C1B19]/15 bg-[#F3EFE6] px-3.5 py-1.5 text-[13px] font-medium text-[#1C1B19] transition-colors duration-150 hover:bg-[#EAE3D5] motion-reduce:transition-none"
                >
                  Limpar busca
                </button>
                <button
                  type="button"
                  (mousedown)="$event.preventDefault()"
                  (click)="handleViewAllLaunches()"
                  class="terraco-btn inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-pill bg-[#1C1B19] px-4 py-1.5 text-[13px] font-medium text-[#FAF8F4] transition-colors duration-150 hover:bg-[#1C1B19]/90 motion-reduce:transition-none"
                >
                  Ver todos os lançamentos
                </button>
              </div>
            </div>
          }
        </div>
      }
    </div>
  `,
})
export class M3SearchBarComponent {
  private readonly lancamentosService = inject(LancamentosService);
  private readonly bairrosService = inject(BairrosService);

  readonly inputId = input<string>('terraco-search');
  readonly ariaLabel = input<string>('Buscar lançamentos');
  readonly labelText = input<string>('Buscar por bairro, lançamento ou tipologia');
  readonly placeholder = input<string>('Bairro, lançamento ou tipologia');
  readonly submitLabel = input<string>('Explorar');
  readonly submitSuffix = input<string>('');
  readonly value = model<string>('');
  readonly size = input<'hero' | 'compact'>('hero');

  readonly submitted = output<string>();
  readonly neighborhoodSelected = output<string>();
  readonly launchSelected = output<string>();
  readonly guideSelected = output<string>();
  readonly cleared = output<void>();

  private readonly containerRef = viewChild<ElementRef<HTMLElement>>('containerRef');
  private readonly inputRef = viewChild<ElementRef<HTMLInputElement>>('inputRef');

  readonly query = linkedSignal(() => this.value());
  readonly isFocused = signal<boolean>(false);
  readonly isDismissed = signal<boolean>(false);
  readonly activeIndex = signal<number>(-1);

  readonly listboxId = computed(() => `${this.inputId()}-suggestions-listbox`);

  /** Unique neighborhoods combining active launches and neighborhood guides. */
  private readonly availableNeighborhoods = computed<
    readonly { readonly name: string; readonly count: number; readonly guideSlug: string | null }[]
  >(() => {
    const entries = new Map<string, { name: string; count: number; guideSlug: string | null }>();
    for (const launch of this.lancamentosService.lancamentos()) {
      const name = launch.bairro.trim();
      if (!name) continue;
      const key = normalizeSearchText(name);
      const existing = entries.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        entries.set(key, { name, count: 1, guideSlug: null });
      }
    }

    const loadedGuides = this.bairrosService.bairros();
    const guides =
      loadedGuides.length > 0
        ? loadedGuides
        : BAIRROS_BH.filter((guide) => guide.published !== false);

    for (const guide of guides) {
      const name = guide.nome.trim();
      if (!name) continue;
      const key = normalizeSearchText(name);
      const existing = entries.get(key);
      if (existing) {
        existing.guideSlug = guide.slug;
      } else {
        entries.set(key, { name, count: 0, guideSlug: guide.slug });
      }
    }

    return Array.from(entries.values());
  });

  readonly matchingLaunches = computed<readonly LaunchSuggestion[]>(() => {
    const normalized = normalizeSearchText(this.query());
    if (!normalized) {
      return [];
    }

    return this.lancamentosService
      .lancamentos()
      .map((launch) => {
        const normName = normalizeSearchText(launch.nome);
        const normBairro = normalizeSearchText(launch.bairro);
        const typologyHaystack = [launch.quartos, launch.tipologias, ...launch.tags].join(' ');
        const matchesNamePrefix = normName.startsWith(normalized);
        const matchesName = normName.includes(normalized);
        const matchesBairro = normBairro.includes(normalized);
        const matchesTypology =
          normalized !== 'todas' && matchesTipologiaFilter(typologyHaystack, normalized);

        const rank = matchesNamePrefix
          ? 0
          : matchesName
            ? 1
            : matchesBairro
              ? 2
              : matchesTypology
                ? 3
                : -1;

        return {
          launch,
          rank,
          matchesTypology,
          matchesBairro,
        };
      })
      .filter((entry) => entry.rank >= 0)
      .sort((a, b) => {
        if (a.rank !== b.rank) return a.rank - b.rank;
        return a.launch.nome.localeCompare(b.launch.nome, 'pt-BR');
      })
      .map(({ launch, matchesTypology, matchesBairro }) => {
        const quartos = launch.quartos.trim();
        const showQuartos = matchesTypology && !matchesBairro && quartos.length > 0;
        const quartosHighlight = showQuartos
          ? splitHighlight(quartos, normalized)
          : { prefix: quartos, match: '', suffix: '' };

        return {
          kind: 'launch' as const,
          slug: launch.slug,
          name: launch.nome,
          bairro: launch.bairro,
          quartos,
          showQuartos,
          quartosPrefix: quartosHighlight.prefix,
          quartosMatch: quartosHighlight.match,
          quartosSuffix: quartosHighlight.suffix,
          priceLabel:
            typeof launch.precoAPartirDe === 'number' && launch.precoAPartirDe > 0
              ? `A partir de ${formatCurrencyBRL(launch.precoAPartirDe)}`
              : null,
          ...splitHighlight(launch.nome, normalized),
        };
      });
  });

  readonly matchingNeighborhoods = computed<readonly NeighborhoodSuggestion[]>(() => {
    const normalized = normalizeSearchText(this.query());
    if (!normalized) {
      return [];
    }

    return this.availableNeighborhoods()
      .filter((entry) => normalizeSearchText(entry.name).includes(normalized))
      .sort((a, b) => {
        const aStarts = normalizeSearchText(a.name).startsWith(normalized) ? 0 : 1;
        const bStarts = normalizeSearchText(b.name).startsWith(normalized) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        if (a.count > 0 !== b.count > 0) return a.count > 0 ? -1 : 1;
        return a.name.localeCompare(b.name, 'pt-BR');
      })
      .map((entry) => ({
        kind: 'neighborhood' as const,
        name: entry.name,
        count: entry.count,
        guideSlug: entry.guideSlug,
        ...splitHighlight(entry.name, normalized),
      }));
  });

  readonly allSuggestions = computed<readonly SearchSuggestion[]>(() => [
    ...this.matchingLaunches(),
    ...this.matchingNeighborhoods(),
  ]);

  readonly trimmedQuery = computed(() => this.query().trim());

  readonly hasNormalizedQuery = computed(() => normalizeSearchText(this.query()).length > 0);

  readonly hasSuggestions = computed(() => this.allSuggestions().length > 0);

  readonly isDropdownVisible = computed(
    () => this.isFocused() && !this.isDismissed() && this.hasNormalizedQuery(),
  );

  readonly activeOptionId = computed<string | null>(() => {
    if (!this.isDropdownVisible()) return null;
    const idx = this.activeIndex();
    if (idx < 0 || idx >= this.allSuggestions().length) {
      return null;
    }
    return this.optionId(idx);
  });

  readonly barClasses = computed(() => {
    const open = this.isDropdownVisible();
    const isHero = this.size() === 'hero';
    const padding = isHero ? 'p-1.5 pl-2.5' : 'p-1.5 pl-2';
    const openState = open
      ? 'terraco-m3-search--open border-control-border-active shadow-floating'
      : 'border-control-border shadow-chip hover:border-control-border-hover focus-within:border-control-border-active focus-within:shadow-card';

    return `terraco-m3-search flex w-full items-center gap-1.5 border bg-[#FAF8F4] ${padding} ${openState}`;
  });

  readonly submitButtonClasses = computed(() => {
    const isHero = this.size() === 'hero';
    return isHero
      ? 'terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill bg-action px-5 py-2.5 text-[14px] font-medium leading-[1.35] text-white hover:bg-action-hover sm:px-6'
      : 'terraco-btn inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-pill bg-action px-5 py-2 text-[14px] font-medium leading-[1.35] text-white hover:bg-action-hover sm:min-h-[40px]';
  });

  optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }

  focusInput(): void {
    this.inputRef()?.nativeElement.focus();
  }

  onFocus(): void {
    this.isFocused.set(true);
    this.isDismissed.set(false);
  }

  onBlur(event?: FocusEvent): void {
    const container = this.containerRef()?.nativeElement;
    const relatedTarget = (event?.relatedTarget as Node | null) ?? null;
    if (container && relatedTarget && container.contains(relatedTarget)) {
      return;
    }
    this.isFocused.set(false);
    this.activeIndex.set(-1);
  }

  onContainerFocusOut(event: FocusEvent): void {
    const container = this.containerRef()?.nativeElement;
    const relatedTarget = (event.relatedTarget as Node | null) ?? null;
    if (container && relatedTarget && container.contains(relatedTarget)) {
      return;
    }
    this.isFocused.set(false);
    this.activeIndex.set(-1);
  }

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const nextValue = target?.value ?? '';
    this.query.set(nextValue);
    this.isDismissed.set(false);
    this.activeIndex.set(-1);
    this.value.set(nextValue);
  }

  onKeydown(event: KeyboardEvent): void {
    const options = this.allSuggestions();
    const open = this.isDropdownVisible();

    if (event.key === 'Escape') {
      if (open) {
        event.preventDefault();
        this.isDismissed.set(true);
        this.activeIndex.set(-1);
      }
      return;
    }

    if (options.length === 0) {
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        this.isDismissed.set(false);
        this.activeIndex.set(0);
        return;
      }
      this.activeIndex.update((idx) => (idx + 1) % options.length);
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        this.isDismissed.set(false);
        this.activeIndex.set(options.length - 1);
        return;
      }
      this.activeIndex.update((idx) => (idx <= 0 ? options.length - 1 : idx - 1));
      return;
    }

    if (!open) {
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      this.activeIndex.set(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      this.activeIndex.set(options.length - 1);
      return;
    }

    if (event.key === 'Enter' && this.activeIndex() >= 0) {
      const selected = options[this.activeIndex()];
      if (selected) {
        event.preventDefault();
        this.selectSuggestion(selected);
      }
    }
  }

  setActiveIndex(index: number): void {
    this.activeIndex.set(index);
  }

  selectSuggestion(suggestion: SearchSuggestion): void {
    if (suggestion.kind === 'launch') {
      this.query.set(suggestion.name);
      this.isDismissed.set(true);
      this.activeIndex.set(-1);
      this.value.set(suggestion.name);
      this.launchSelected.emit(suggestion.slug);
      return;
    }

    if (suggestion.count === 0 && suggestion.guideSlug) {
      this.query.set(suggestion.name);
      this.isDismissed.set(true);
      this.activeIndex.set(-1);
      this.value.set(suggestion.name);
      this.guideSelected.emit(suggestion.guideSlug);
      return;
    }

    this.selectNeighborhood(suggestion.name);
  }

  selectNeighborhood(name: string): void {
    this.query.set(name);
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.value.set(name);
    this.neighborhoodSelected.emit(name);
  }

  handleSubmit(event: Event): void {
    event.preventDefault();
    const trimmed = this.query().trim();
    this.query.set(trimmed);
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.submitted.emit(trimmed);
  }

  handleClear(): void {
    this.query.set('');
    this.isDismissed.set(false);
    this.activeIndex.set(-1);
    this.value.set('');
    this.cleared.emit();
    this.focusInput();
  }

  handleViewAllLaunches(): void {
    this.query.set('');
    this.isDismissed.set(true);
    this.activeIndex.set(-1);
    this.value.set('');
    this.submitted.emit('');
  }

  onDocumentClick(event: Event): void {
    const container = this.containerRef()?.nativeElement;
    const target = event.target as Node | null;
    if (container && target && !container.contains(target)) {
      this.isFocused.set(false);
      this.activeIndex.set(-1);
    }
  }
}
