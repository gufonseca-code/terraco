import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BairrosService } from '../../core/bairros.service';
import { type BairroSummary } from '../../core/bairros.types';
import { UtmService } from '../../core/utm.service';
import { M3ButtonDirective, M3ChipDirective } from '../shared/m3-tactile.directives';
import { TerracoIconComponent } from '../shared/terraco-icon.component';

interface DecisionProfileOption {
  readonly id: string;
  readonly label: string;
  readonly summary: string;
  readonly recommendedSlugs: readonly string[];
  readonly whatsappMessage: string;
}

const DECISION_PROFILES: readonly [DecisionProfileOption, ...DecisionProfileOption[]] = [
  {
    id: 'vista-calma',
    label: 'Vista e ruas tranquilas',
    summary:
      'Estoril e Serrano oferecem cota elevada, áreas verdes e acesso rápido sem trânsito interno pesado.',
    recommendedSlugs: ['estoril', 'serrano'],
    whatsappMessage:
      'Olá! Estou comparando bairros em BH e busco um apartamento em rua tranquila com boa vista (como Estoril ou Serrano). Pode me orientar?',
  },
  {
    id: 'pe-metro',
    label: 'Fazer tudo a pé e região central',
    summary:
      'Prado e Santa Efigênia oferecem acesso rápido ao Centro, polos hospitalares, serviços e alta demanda por studios e apartamentos compactos.',
    recommendedSlugs: ['prado', 'santa-efigenia'],
    whatsappMessage:
      'Olá! Tenho interesse em morar ou investir perto da região central e polos de serviços em BH, como no Prado ou Santa Efigênia. Quais opções você recomenda?',
  },
  {
    id: 'vida-bairro',
    label: 'Gastronomia e parques',
    summary:
      'Buritis e o entorno imediato do Estoril concentram bares, escolas, UniBH e o Parque Aggeo Pio Sobrinho.',
    recommendedSlugs: ['buritis', 'estoril'],
    whatsappMessage:
      'Olá! Estou avaliando o Buritis e o Estoril para morar perto de parques, escolas e gastronomia. Quais lançamentos combinam com esse perfil?',
  },
];

@Component({
  selector: 'app-bairro-decision-profile-cta',
  imports: [M3ButtonDirective, M3ChipDirective, RouterLink, TerracoIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'block',
  },
  templateUrl: './bairro-decision-profile-cta.component.html',
})
export class BairroDecisionProfileCtaComponent {
  private readonly bairrosService = inject(BairrosService);
  private readonly utmService = inject(UtmService);

  readonly decisionProfiles = DECISION_PROFILES;
  readonly selectedProfileId = signal<string>(DECISION_PROFILES[0].id);

  readonly selectedProfile = computed<DecisionProfileOption>(
    () =>
      this.decisionProfiles.find((profile) => profile.id === this.selectedProfileId()) ??
      this.decisionProfiles[0],
  );

  readonly recommendedBairros = computed<readonly BairroSummary[]>(() => {
    const bySlug = new Map(this.bairrosService.bairros().map((item) => [item.slug, item]));
    return this.selectedProfile()
      .recommendedSlugs.map((slug) => bySlug.get(slug))
      .filter((item): item is BairroSummary => item !== undefined);
  });

  readonly decisionWhatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(this.selectedProfile().whatsappMessage),
  );

  selectProfile(id: string): void {
    this.selectedProfileId.set(id);
  }
}
