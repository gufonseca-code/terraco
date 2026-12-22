import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FooterComponent } from '../components/layout/footer.component';
import { NavbarComponent } from '../components/layout/navbar.component';
import { ConsentService } from '../core/consent.service';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';

export type LegalDocumentKind = 'privacidade' | 'termos';

interface LegalSection {
  readonly title: string;
  readonly paragraphs: readonly string[];
  readonly showCookieControls?: boolean;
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
      'Transparência sobre navegação, medição de acesso, armazenamento local no navegador e atendimento externo via WhatsApp no Terraço.',
    updatedAt: 'Atualizada em dezembro de 2026',
    sections: [
      {
        title: '1. O que coletamos e para quê',
        paragraphs: [
          'O Terraço não usa formulários de cadastro e não pede nome, e-mail ou telefone no site.',
          'Para entender como as pessoas usam o site, medir a divulgação dos lançamentos e melhorar o conteúdo, usamos ferramentas de medição: Google Analytics 4 (Google), que registra páginas visitadas, tempo de navegação, tipo de dispositivo e navegador, cidade/região aproximada e origem da visita, por meio de cookies (_ga e relacionados); e Meta Pixel (Meta Platforms), que registra visualizações de página e cliques nos botões de WhatsApp, para medir quantas conversas os anúncios geram, por meio de cookies (_fbp, _fbc).',
          'Essas ferramentas só são carregadas depois que você aceita os cookies de medição e marketing no banner exibido na sua primeira visita. Se você recusar, o site continua funcionando normalmente, sem esses cookies.',
        ],
      },
      {
        title: '2. Armazenamento local no navegador',
        paragraphs: [
          'Para melhorar sua experiência de comparação, o navegador pode armazenar localmente apenas sua lista de empreendimentos favoritos (via localStorage) e parâmetros técnicos de navegação da sessão (via sessionStorage). Esses dados ficam no seu próprio navegador e não são enviados a nenhum servidor.',
        ],
      },
      {
        title: '3. Atendimento externo via WhatsApp',
        paragraphs: [
          'Caso você opte por iniciar uma conversa clicando nos botões de WhatsApp, o atendimento passa a ocorrer diretamente na plataforma WhatsApp, sujeita às políticas de privacidade da própria plataforma (Meta). O número exibido no site é (31) 99551-9487.',
        ],
      },
      {
        title: '4. Com quem compartilhamos',
        paragraphs: [
          'Os dados de medição descritos na seção 1 são compartilhados apenas com o Google e com a Meta, empresas que operam essas ferramentas e podem processar os dados fora do Brasil (art. 33 da LGPD). Não vendemos, alugamos ou compartilhamos seus dados com nenhum outro terceiro, e não os usamos para nenhuma finalidade além das descritas aqui.',
        ],
      },
      {
        title: '5. Seus direitos (LGPD, art. 18)',
        paragraphs: [
          'Você pode, a qualquer momento: confirmar se tratamos dados seus; acessar, corrigir ou pedir a exclusão deles; pedir anonimização, bloqueio ou portabilidade; ser informado sobre com quem compartilhamos; e revogar o consentimento dado no banner.',
          'Para alterar ou revogar seu consentimento de cookies agora mesmo, use o botão "Gerenciar cookies" abaixo — a mudança tem efeito imediato. Para exercer os demais direitos da LGPD, fale conosco pelo nosso canal oficial no WhatsApp. Você também pode apagar os cookies a qualquer momento nas configurações do seu navegador.',
        ],
        showCookieControls: true,
      },
      {
        title: '6. Segurança e dúvidas',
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
          'As imagens, perspectivas artísticas, metragens aproximadas, valores iniciais e previsões de entrega exibidos no site têm caráter ilustrativo e de referência comercial, estando sujeitos à disponibilidade de unidades e à atualização pelas respectivas incorporadoras.',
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

      <main id="main-content" tabindex="-1" class="flex-1 bg-canvas scroll-mt-[58px]">
        <section class="py-12 sm:py-16 lg:py-20">
          <div class="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
            <nav aria-label="Navegação estrutural" class="mb-6">
              <ol class="flex flex-wrap items-center gap-2 text-ui-meta font-normal text-ink-muted">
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
              <p class="text-ui-meta font-normal text-ink-muted">
                {{ content().updatedAt }}
              </p>
              <h1
                class="font-display text-[clamp(2rem,4vw,2.75rem)] font-medium not-italic leading-display tracking-display-xl text-ink"
              >
                {{ content().title }}
              </h1>
              <p
                class="max-w-[60ch] text-body-sm font-normal leading-editorial text-ink-muted sm:text-base"
              >
                {{ content().subtitle }}
              </p>
            </header>

            <div class="divide-y divide-border-subtle">
              @for (section of content().sections; track section.title) {
                <section class="space-y-3 py-7">
                  <h2
                    class="font-display text-[1.25rem] font-medium not-italic leading-compact tracking-title text-ink"
                  >
                    {{ section.title }}
                  </h2>
                  @for (paragraph of section.paragraphs; track paragraph) {
                    <p class="text-body-sm font-normal leading-editorial text-ink-muted">
                      {{ paragraph }}
                    </p>
                  }
                  @if (section.showCookieControls) {
                    <div
                      class="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface px-4 py-3.5"
                    >
                      <div class="flex flex-wrap items-center gap-2 text-ui-label">
                        <span class="font-medium text-ink">Status atual dos cookies:</span>
                        @if (consentService.status() === 'accepted') {
                          <span
                            class="inline-flex items-center rounded-pill bg-success-bg px-2.5 py-0.5 text-ui-caption font-medium leading-label text-success-fg"
                          >
                            Cookies de medição ativos
                          </span>
                        } @else if (consentService.status() === 'declined') {
                          <span
                            class="inline-flex items-center rounded-pill border border-border-subtle bg-canvas px-2.5 py-0.5 text-ui-caption font-medium leading-label text-ink-muted"
                          >
                            Apenas cookies essenciais
                          </span>
                        } @else {
                          <span
                            class="inline-flex items-center rounded-pill border border-border-subtle bg-canvas px-2.5 py-0.5 text-ui-caption font-medium leading-label text-ink-muted"
                          >
                            Escolha ainda não definida
                          </span>
                        }
                      </div>

                      <button
                        #manageCookiesButton
                        type="button"
                        (click)="openCookiePreferences(manageCookiesButton)"
                        class="terraco-m3-tonal-btn inline-flex min-h-[44px] cursor-pointer items-center justify-center border border-border-strong bg-canvas px-4 py-2 text-ui-label font-medium leading-label text-ink hover:bg-elevated"
                      >
                        Gerenciar cookies
                      </button>
                    </div>
                  }
                </section>
              }
            </div>

            <div
              class="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-surface border border-border-subtle bg-surface p-6"
            >
              <div class="space-y-1">
                <p class="text-body-sm font-medium text-ink">
                  Dúvidas sobre seus dados ou condições?
                </p>
                <p class="text-ui-label font-normal text-ink-muted">
                  Fale diretamente com nossa equipe pelo WhatsApp.
                </p>
              </div>
              <a
                [href]="whatsappHref()"
                target="_blank"
                rel="noopener noreferrer"
                class="terraco-btn inline-flex min-h-[44px] items-center justify-center rounded-pill bg-brand px-5 py-2.5 text-ui-label font-medium leading-label text-ink-inverse hover:bg-brand-hover"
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
  protected readonly consentService = inject(ConsentService);
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);

  readonly kind = input<LegalDocumentKind>('privacidade');
  readonly content = computed(() => LEGAL_DOCUMENTS[this.kind()] ?? LEGAL_DOCUMENTS.privacidade);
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

  protected openCookiePreferences(trigger?: HTMLElement | null): void {
    this.consentService.openBanner(trigger);
  }
}
