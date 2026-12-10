import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import {
  LAUNCH_ENTORNO_CATEGORIAS,
  type Lancamento,
  type LaunchEntornoCategoria,
  type LaunchEntornoItem,
  type LaunchPilarGroup,
  isLaunchEntornoCategoria,
  isValidGeoCoordinates,
  normalizeSearchText,
} from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import {
  M3ChipDirective,
  M3GroupDirective,
  M3GroupItemDirective,
  M3TabDirective,
} from '../shared/m3-tactile.directives';
import { NonFocusableTabPanelDirective } from '../shared/non-focusable-tab-panel.directive';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { LaunchMapComponent } from './launch-map.component';
import { type LaunchMapPoi, POI_CATEGORY_LABELS, buildGoogleMapsUrl } from './launch-map.helpers';

export interface EntornoEntry {
  readonly id: string;
  readonly item: LaunchEntornoItem;
  readonly hasGeo: boolean;
  readonly categoria: LaunchEntornoCategoria | null;
  readonly categoryLabel: string | null;
}

function buildEntornoId(item: LaunchEntornoItem, index: number): string {
  const slug = normalizeSearchText(item.local)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const modePrefix = item.modo ? `${item.modo}-` : '';
  return `${modePrefix}${slug || 'poi'}-${index}`;
}

@Component({
  selector: 'app-launch-pillars-surround',
  imports: [
    Tabs,
    TabList,
    Tab,
    TabPanel,
    TabContent,
    EditorialLinkComponent,
    LaunchMapComponent,
    M3ChipDirective,
    M3GroupDirective,
    M3GroupItemDirective,
    M3TabDirective,
    NonFocusableTabPanelDirective,
    TerracoIconComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block space-y-12 sm:space-y-14',
  },
  templateUrl: './launch-pillars-surround.component.html',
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

  readonly selectedCategory = linkedSignal<string, LaunchEntornoCategoria | null>({
    source: this.itemSlug,
    computation: () => null,
  });

  readonly selectedPoiId = linkedSignal<string, string | null>({
    source: this.itemSlug,
    computation: () => null,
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
    return list.find((p) => p.id === id) ?? list[0] ?? null;
  });

  readonly entornoItems = computed<readonly LaunchEntornoItem[]>(() => this.item().entorno ?? []);

  readonly entornoEntries = computed<readonly EntornoEntry[]>(() =>
    this.entornoItems().map((item, index) => {
      const categoria = isLaunchEntornoCategoria(item.categoria) ? item.categoria : null;
      return {
        id: buildEntornoId(item, index),
        item,
        hasGeo: isValidGeoCoordinates(item.geo) && categoria !== null,
        categoria,
        categoryLabel: categoria ? POI_CATEGORY_LABELS[categoria] : null,
      };
    }),
  );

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

  readonly modeEntornoEntries = computed<readonly EntornoEntry[]>(() => {
    const entries = this.entornoEntries();
    if (!this.hasEntornoModes()) {
      return entries;
    }
    const mode = this.entornoMode();
    return entries.filter((entry) => entry.item.modo === mode);
  });

  readonly availableCategories = computed<
    readonly { readonly id: LaunchEntornoCategoria; readonly label: string }[]
  >(() => {
    const present = new Set<LaunchEntornoCategoria>();
    for (const entry of this.modeEntornoEntries()) {
      if (entry.hasGeo && entry.categoria) {
        present.add(entry.categoria);
      }
    }
    return LAUNCH_ENTORNO_CATEGORIAS.filter((cat) => present.has(cat)).map((cat) => ({
      id: cat,
      label: POI_CATEGORY_LABELS[cat],
    }));
  });

  readonly activeCategory = computed<LaunchEntornoCategoria | null>(() => {
    const selected = this.selectedCategory();
    if (!selected) {
      return null;
    }
    return this.availableCategories().some((cat) => cat.id === selected) ? selected : null;
  });

  readonly visibleEntornoEntries = computed<readonly EntornoEntry[]>(() => {
    const entries = this.modeEntornoEntries();
    const category = this.activeCategory();
    if (!category) {
      return entries;
    }
    return entries.filter((entry) => entry.categoria === category);
  });

  readonly aPeEntornoEntries = computed<readonly EntornoEntry[]>(() => {
    const category = this.activeCategory();
    return this.entornoEntries().filter(
      (entry) => entry.item.modo === 'a-pe' && (!category || entry.categoria === category),
    );
  });

  readonly carroEntornoEntries = computed<readonly EntornoEntry[]>(() => {
    const category = this.activeCategory();
    return this.entornoEntries().filter(
      (entry) => entry.item.modo === 'carro' && (!category || entry.categoria === category),
    );
  });

  readonly visibleEntornoItems = computed<readonly LaunchEntornoItem[]>(() =>
    this.visibleEntornoEntries().map((entry) => entry.item),
  );

  readonly visibleMapPois = computed<readonly LaunchMapPoi[]>(() =>
    this.visibleEntornoEntries()
      .filter(
        (entry) =>
          entry.hasGeo && entry.categoria !== null && isValidGeoCoordinates(entry.item.geo),
      )
      .map((entry) => ({
        id: entry.id,
        label: entry.item.local,
        tempo: entry.item.tempo,
        categoria: entry.categoria!,
        geo: entry.item.geo!,
        modo: entry.item.modo,
      })),
  );

  readonly effectiveSelectedPoiId = computed<string | null>(() => {
    const id = this.selectedPoiId();
    if (!id) {
      return null;
    }
    return this.visibleMapPois().some((poi) => poi.id === id) ? id : null;
  });

  readonly hasValidGeo = computed(() => isValidGeoCoordinates(this.item().geo));

  readonly mapLaunches = computed(() => (this.hasValidGeo() ? [this.item()] : []));

  readonly googleMapsHref = computed(() => {
    const current = this.item();
    const fallbackQuery = `${current.endereco}, ${current.bairro}, ${current.cidade} - ${current.uf}`;
    return buildGoogleMapsUrl(current.geo, fallbackQuery);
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
    this.selectedPoiId.set(null);
  }

  onEntornoTabChange(value: string | undefined): void {
    if (value === 'a-pe' || value === 'carro') {
      this.setEntornoMode(value);
    }
  }

  selectCategory(category: LaunchEntornoCategoria | null): void {
    this.selectedCategory.set(category);
    this.selectedPoiId.set(null);
  }

  selectPlace(entry: EntornoEntry): void {
    if (!entry.hasGeo) {
      return;
    }
    this.selectedPoiId.set(this.effectiveSelectedPoiId() === entry.id ? null : entry.id);
  }

  onMapPoiSelected(poiId: string | null): void {
    this.selectedPoiId.set(poiId);
  }
}
