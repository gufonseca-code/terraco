import { Tab, TabContent, TabList, TabPanel, Tabs } from '@angular/aria/tabs';
import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import {
  type Lancamento,
  type LaunchEntornoItem,
  type LaunchPilarGroup,
  isValidGeoCoordinates,
} from '../../core';
import { EditorialLinkComponent } from '../shared/editorial-link.component';
import {
  M3GroupDirective,
  M3GroupItemDirective,
  M3TabDirective,
} from '../shared/m3-tactile.directives';
import { NonFocusableTabPanelDirective } from '../shared/non-focusable-tab-panel.directive';
import { TerracoIconComponent } from '../shared/terraco-icon.component';
import { LaunchMapComponent } from './launch-map.component';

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

  readonly hasValidGeo = computed(() => isValidGeoCoordinates(this.item().geo));

  readonly mapLaunches = computed(() => (this.hasValidGeo() ? [this.item()] : []));

  readonly googleMapsHref = computed(() => {
    const current = this.item();
    if (isValidGeoCoordinates(current.geo)) {
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${current.geo.lat},${current.geo.lng}`)}`;
    }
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
