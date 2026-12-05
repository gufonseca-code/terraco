import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';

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
      'Transparência sobre navegação, armazenamento local no navegador e atendimento externo via WhatsApp no Terraço.',
    updatedAt: 'Atualizada em novembro de 2026',
    sections: [
      {
        title: '1. Navegação sem coleta de dados',
        paragraphs: [
          'O Terraço não realiza coleta de dados pessoais por meio de formulários de cadastro no site.',
          'Para melhorar sua experiência de comparação, o navegador pode armazenar localmente apenas sua lista de empreendimentos favoritos (via localStorage) e parâmetros técnicos de navegação da sessão (via sessionStorage), sem envio automático para servidores de terceiros.',
        ],
      },
      {
        title: '2. Atendimento externo via WhatsApp',
        paragraphs: [
          'Caso você opte por iniciar uma conversa clicando nos botões de WhatsApp, o atendimento passa a ocorrer diretamente na plataforma WhatsApp, sujeito às políticas de privacidade da própria plataforma.',
        ],
      },
      {
        title: '3. Segurança e dúvidas',
        paragraphs: [
          'Todo o tráfego do site é servido via conexão criptografada (HTTPS). Caso tenha qualquer dúvida sobre esta política, entre em contato diretamente pelo nosso canal oficial no WhatsApp.',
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
                class="font-display text-[clamp(2rem,4vw,2.75rem)] font-medium not-italic leading-[1.08] tracking-[-0.03em] text-ink"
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
                    class="font-display text-[1.25rem] font-medium not-italic leading-[1.25] tracking-[-0.015em] text-ink"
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
                [href]="whatsappHref()"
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
  private readonly utmService = inject(UtmService);

  readonly kind = input<LegalDocumentKind>('privacidade');
  readonly content = computed(
    () => LEGAL_DOCUMENTS[this.kind()] ?? LEGAL_DOCUMENTS.privacidade,
  );
  readonly whatsappHref = computed(() =>
    this.utmService.buildWhatsAppUrl(
      'Olá! Gostaria de falar sobre privacidade ou termos de uso do Terraço.',
    ),
  );

  constructor() {
    effect(() => {
      this.seoService.updateLegalMeta(this.kind());
    });
  }
}
