import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FooterComponent, NavbarComponent } from '../components/layout';
import { SeoService, buildWhatsAppUrl } from '../core';

export type LegalDocumentKind = 'privacidade' | 'termos';

interface LegalSection {
  readonly title: string;
  readonly paragraphs: readonly string[];
}

interface LegalContent {
  readonly title: string;
  readonly subtitle: string;
  readonly updatedAt: string;
  readonly sections: readonly LegalSection[];
}

const LEGAL_DOCUMENTS: Record<LegalDocumentKind, LegalContent> = {
  privacidade: {
    title: 'Política de Privacidade',
    subtitle:
      'Como o Terraço coleta, utiliza e protege os seus dados pessoais em conformidade com a LGPD (Lei nº 13.709/2018).',
    updatedAt: 'Atualizada em novembro de 2026',
    sections: [
      {
        title: '1. Dados coletados',
        paragraphs: [
          'Ao solicitar informações sobre empreendimentos, simular condições ou enviar seu contato pelo site, coletamos os dados informados voluntariamente por você, como nome (opcional) e número de telefone/WhatsApp, além da referência do empreendimento de interesse.',
          'Também podemos registrar dados técnicos essenciais de navegação no navegador, como sua lista local de empreendimentos favoritos (armazenada em localStorage) e parâmetros de origem da campanha (UTMs, armazenados em sessionStorage).',
        ],
      },
      {
        title: '2. Finalidade do tratamento',
        paragraphs: [
          'Os dados coletados são utilizados exclusivamente para viabilizar o atendimento solicitado por você — como envio de plantas, tabelas de valores, disponibilidade de unidades e agendamento de visitas — diretamente por nossos especialistas via WhatsApp.',
          'Não vendemos, alugamos ou compartilhamos seus dados pessoais com terceiros para fins alheios ao atendimento imobiliário solicitado.',
        ],
      },
      {
        title: '3. Armazenamento e segurança',
        paragraphs: [
          'As informações enviadas pelos formulários são transmitidas via conexão criptografada (HTTPS) e armazenadas em infraestrutura gerenciada em nuvem com controle de acesso restrito.',
          'Mantemos os registros apenas pelo tempo necessário para cumprir a finalidade de atendimento ou obrigações legais aplicáveis.',
        ],
      },
      {
        title: '4. Seus direitos (LGPD)',
        paragraphs: [
          'Você pode, a qualquer momento, solicitar confirmação da existência de tratamento, acesso, correção ou eliminação dos seus dados pessoais, bem como revogar o consentimento para contato.',
          'Para exercer seus direitos, entre em contato diretamente pelo nosso canal oficial de atendimento no WhatsApp.',
        ],
      },
    ],
  },
  termos: {
    title: 'Termos de Uso',
    subtitle:
      'Condições gerais para navegação e consulta de informações sobre lançamentos imobiliários no Terraço.',
    updatedAt: 'Atualizado em novembro de 2026',
    sections: [
      {
        title: '1. Finalidade do site',
        paragraphs: [
          'O Terraço atua como plataforma de curadoria e intermediação informativa de lançamentos imobiliários residenciais em Belo Horizonte (MG), conectando interessados a atendimento especializado via WhatsApp.',
        ],
      },
      {
        title: '2. Caráter informativo dos empreendimentos',
        paragraphs: [
          'As imagens, perspectivas artísticas, metragens aproximadas, valores iniciais, simulações de entrada e previsões de entrega exibidos no site têm caráter ilustrativo e de referência comercial, estando sujeitos à disponibilidade de unidades e à atualização pelas respectivas incorporadoras.',
          'As condições definitivas de aquisição constam exclusivamente nos memoriais descritivos, quadros de áreas e contratos oficiais de cada empreendimento.',
        ],
      },
      {
        title: '3. Propriedade intelectual',
        paragraphs: [
          'A marca Terraço, a identidade visual, os textos editoriais e a organização do catálogo são protegidos pela legislação de propriedade intelectual. Os materiais gráficos e plantas dos empreendimentos pertencem às respectivas construtoras e incorporadoras.',
        ],
      },
      {
        title: '4. Alterações e contato',
        paragraphs: [
          'Estes Termos de Uso podem ser atualizados periodicamente para refletir melhorias no serviço ou adequações legais. Dúvidas podem ser esclarecidas diretamente pelo nosso WhatsApp oficial.',
        ],
      },
    ],
  },
};

@Component({
  selector: 'app-legal-page',
  imports: [RouterLink, NavbarComponent, FooterComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex min-h-dvh flex-col bg-canvas">
      <app-navbar />

      <main id="legal-content" tabindex="-1" class="flex-1 bg-canvas">
        <section class="py-12 sm:py-16 lg:py-20">
          <div class="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
            <nav aria-label="Navegação estrutural" class="mb-6">
              <ol
                class="flex flex-wrap items-center gap-2 text-[13px] font-normal text-ink-muted"
              >
                <li>
                  <a
                    routerLink="/"
                    class="transition-colors duration-150 motion-reduce:transition-none hover:text-ink"
                  >
                    Início
                  </a>
                </li>
                <li aria-hidden="true" class="text-ink-muted/60">/</li>
                <li aria-current="page" class="text-ink">
                  {{ content().title }}
                </li>
              </ol>
            </nav>

            <header class="space-y-3 border-b border-border-subtle pb-8">
              <p class="text-[13px] font-normal text-ink-muted">
                {{ content().updatedAt }}
              </p>
              <h1
                class="font-display text-[clamp(2rem,4vw,2.75rem)] font-medium not-italic leading-[1.08] tracking-[-0.03em] text-ink text-balance"
              >
                {{ content().title }}
              </h1>
              <p
                class="max-w-[60ch] text-[15px] font-normal leading-[1.6] text-ink-muted sm:text-base"
              >
                {{ content().subtitle }}
              </p>
            </header>

            <div class="divide-y divide-border-subtle">
              @for (section of content().sections; track section.title) {
                <section class="space-y-3 py-7">
                  <h2
                    class="font-display text-[1.25rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink text-balance"
                  >
                    {{ section.title }}
                  </h2>
                  @for (paragraph of section.paragraphs; track paragraph) {
                    <p
                      class="text-[15px] font-normal leading-[1.65] text-ink-muted"
                    >
                      {{ paragraph }}
                    </p>
                  }
                </section>
              }
            </div>

            <div
              class="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-[18px] border border-border-subtle bg-surface p-6"
            >
              <div class="space-y-1">
                <p class="text-[15px] font-medium text-ink">
                  Dúvidas sobre seus dados ou condições?
                </p>
                <p class="text-[14px] font-normal text-ink-muted">
                  Fale diretamente com nossa equipe pelo WhatsApp.
                </p>
              </div>
              <a
                [href]="whatsappHref"
                target="_blank"
                rel="noopener noreferrer"
                class="terraco-btn inline-flex min-h-[44px] items-center justify-center rounded-pill bg-brand px-5 py-2.5 text-[14px] font-medium leading-[1.35] text-ink-inverse hover:bg-brand-hover"
              >
                Falar no WhatsApp
              </a>
            </div>
          </div>
        </section>
      </main>

      <app-footer />
    </div>
  `,
})
export class LegalPageComponent {
  private readonly seoService = inject(SeoService);

  readonly kind = input<LegalDocumentKind>('privacidade');
  readonly content = computed(
    () => LEGAL_DOCUMENTS[this.kind()] ?? LEGAL_DOCUMENTS.privacidade,
  );
  readonly whatsappHref = buildWhatsAppUrl(
    'Olá! Gostaria de falar sobre privacidade ou termos de uso do Terraço.',
  );

  constructor() {
    effect(() => {
      this.seoService.updateLegalMeta(this.kind());
    });
  }
}
