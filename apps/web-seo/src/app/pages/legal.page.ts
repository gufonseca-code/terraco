import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { PageShellComponent } from '../components/layout/page-shell.component';
import {
  BreadcrumbComponent,
  type BreadcrumbItem,
} from '../components/shared/breadcrumb.component';
import { M3ButtonDirective } from '../components/shared/m3-tactile.directives';
import { ConsentService, type ConsentStatus } from '../core/consent.service';
import { LEGAL_REVISIONS, type LegalDocumentKind } from '../core/legal.data';
import { SeoService } from '../core/seo.service';
import { UtmService } from '../core/utm.service';

export type { LegalDocumentKind } from '../core/legal.data';

interface LegalSection {
  readonly id?: string;
  readonly title: string;
  readonly paragraphs: readonly string[];
}

interface LegalContent {
  readonly title: string;
  readonly subtitle: string;
  readonly updatedAt: string;
  readonly sections: readonly LegalSection[];
}

const CONSENT_STATUS_LABELS: Record<ConsentStatus, string> = {
  accepted: 'Aceito',
  declined: 'Recusado',
  pending: 'Não definido',
};

const LEGAL_DOCUMENTS: Record<LegalDocumentKind, LegalContent> = {
  privacidade: {
    title: 'Política de Privacidade',
    subtitle:
      'Transparência sobre navegação, solicitações opcionais de visita e retorno no site, medição de acesso, armazenamento local no navegador e atendimento via WhatsApp no Terraço.',
    updatedAt: LEGAL_REVISIONS.privacidade.updatedLabel,
    sections: [
      {
        title: '1. O que coletamos e para quê',
        paragraphs: [
          'Você pode consultar plantas, metragens, valores disponíveis e documentos dos empreendimentos livremente. De forma opcional, se optar por "Solicitar no site" para agendar uma visita ou pedir retorno sobre um lançamento, coletamos apenas os dados informados por você: nome completo, canal preferido de retorno (e-mail, telefone ou WhatsApp), contato correspondente, observação opcional e o contexto da consulta (empreendimento, planta selecionada, assunto e preferência de dia/período da visita). Esses dados são utilizados exclusivamente para que nossa equipe de corretores em Belo Horizonte confirme a visita ou responda à sua solicitação.',
          'Para entender como as pessoas usam o site, medir a divulgação dos lançamentos e melhorar o conteúdo, usamos ferramentas opcionais de medição e marketing: Google Analytics 4 (Google), que registra páginas visitadas, tempo de navegação, tipo de dispositivo e navegador, cidade/região aproximada e origem da visita, por meio de cookies (_ga e relacionados); e Meta Pixel (Meta Platforms), que registra visualizações de página e cliques nos botões de WhatsApp, para medir quantas conversas os anúncios geram, por meio de cookies (_fbp, _fbc).',
          'Essas ferramentas opcionais só são carregadas depois que você aceita os cookies de medição e marketing no banner exibido na sua primeira visita. Se você recusar, o site continua funcionando normalmente, sem esses rastreadores.',
          'Para o funcionamento técnico essencial do site, antes mesmo da sua escolha de consentimento, carregamos Google Fonts (para exibição da tipografia), Firebase App Check com reCAPTCHA Enterprise (para proteção contra abusos e acessos automatizados ao catálogo e ao envio de solicitações no site) e OpenStreetMap (para exibição dos mapas interativos nas páginas de lançamentos, bairros e catálogo).',
        ],
      },
      {
        title: '2. Armazenamento local no navegador',
        paragraphs: [
          'Para manter suas preferências de navegação, o navegador utiliza o localStorage nas chaves terraco:favoritos (sua lista de empreendimentos favoritos) e terraco-consent (sua escolha de consentimento de cookies e data/hora do registro). Essas informações permanecem armazenadas localmente no seu navegador.',
          'Também utilizamos o sessionStorage na chave terraco_utm_v1 para registrar parâmetros de campanha (UTMs) da sua sessão atual. Quando você opta por iniciar uma conversa pelo WhatsApp, esses parâmetros de origem armazenados na sessão são anexados ao link de saída (wa.me) para identificação da campanha.',
        ],
      },
      {
        title: '3. Atendimento externo via WhatsApp',
        paragraphs: [
          'Caso você opte por iniciar uma conversa clicando nos botões de WhatsApp, os parâmetros de campanha (UTMs) salvos na sessão (terraco_utm_v1) são anexados ao link de redirecionamento (wa.me) e o atendimento passa a ocorrer diretamente na plataforma WhatsApp, sujeita às políticas de privacidade da própria plataforma (Meta). O número exibido no site é (31) 99551-9487.',
        ],
      },
      {
        title: '4. Com quem compartilhamos',
        paragraphs: [
          'Quando você envia uma solicitação opcional de visita ou retorno pelo site, os dados são registrados em servidor seguro no Google Cloud Firestore (Firebase), protegidos por validação antifraude via reCAPTCHA Enterprise (Google), e encaminhados exclusivamente à equipe de atendimento do Terraço para retorno pelo canal escolhido. Os registros são mantidos apenas pelo tempo necessário para concluir o atendimento solicitado ou cumprir obrigações legais.',
          'Quando você aceita os cookies opcionais descritos na seção 1, os dados de medição e atribuição de campanhas são compartilhados com o Google (Google Analytics 4) e com a Meta (Meta Pixel), empresas que podem processar dados fora do Brasil (art. 33 da LGPD).',
          'Independentemente do consentimento para medição e marketing, solicitações técnicas essenciais são enviadas ao Google para carregamento de fontes (Google Fonts) e proteção contra abusos (Firebase App Check com reCAPTCHA Enterprise). Ao clicar em um botão de WhatsApp, o redirecionamento e os parâmetros de campanha da sessão são enviados ao WhatsApp (Meta).',
          'Quando um mapa interativo é exibido nas páginas de lançamentos, bairros ou catálogo, o navegador envia solicitações técnicas de imagem ao OpenStreetMap (tile.openstreetmap.org), provedor internacional (art. 33 da LGPD). Essas requisições transmitem metadados técnicos padrão de rede (endereço IP, cabeçalho User-Agent do navegador e origem da página, conforme a política Referrer-Policy strict-origin-when-cross-origin), não definem cookies de rastreamento e são usadas exclusivamente para renderizar os blocos geográficos do mapa.',
          'Não vendemos nem alugamos seus dados, e não os utilizamos para finalidades além das descritas nesta política.',
        ],
      },
      {
        id: 'direitos',
        title: '5. Seus direitos (LGPD, art. 18)',
        paragraphs: [
          'Você pode, a qualquer momento: confirmar se tratamos dados seus; acessar, corrigir ou pedir a exclusão dos registros enviados pelo formulário no site; pedir anonimização, bloqueio ou portabilidade; ser informado sobre com quem compartilhamos; e revogar o consentimento dado no banner.',
          'Como sua escolha de consentimento fica salva em localStorage (terraco-consent), apagar apenas os cookies do navegador não revoga o consentimento. Para revisar ou revogar sua escolha a qualquer momento, use o botão "Alterar preferências de cookies" abaixo, o botão "Cookies" no rodapé do site ou a opção de limpeza completa de dados do site (cookies e armazenamento local) nas configurações do seu navegador. Para exercer os demais direitos previstos na LGPD, incluindo acesso ou exclusão de solicitações enviadas no site, fale conosco pelo nosso canal oficial no WhatsApp ou pelo e-mail contato@meuterraco.com.br.',
        ],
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
    updatedAt: LEGAL_REVISIONS.termos.updatedLabel,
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
  imports: [BreadcrumbComponent, PageShellComponent, M3ButtonDirective],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-page-shell mainClass="flex-1 bg-canvas">
      <section class="py-12 sm:py-16 lg:py-20">
        <div class="mx-auto w-full max-w-3xl px-4 sm:px-6 lg:px-8">
          <app-breadcrumb [items]="breadcrumbs()" navClass="mb-6" />

          <header class="space-y-3 border-b border-border-subtle pb-8">
            <p class="type-ui-meta type-numeric text-ink-muted">
              {{ content().updatedAt }}
            </p>
            <h1 class="type-display-lg text-ink">
              {{ content().title }}
            </h1>
            <p class="type-body-md max-w-[60ch] text-ink-muted">
              {{ content().subtitle }}
            </p>
          </header>

          <div class="divide-y divide-border-subtle">
            @for (section of content().sections; track section.title) {
              <section class="space-y-3 py-7">
                <h2 class="type-heading-md text-ink">
                  {{ section.title }}
                </h2>
                @for (paragraph of section.paragraphs; track paragraph) {
                  <p class="type-body-md text-ink-muted">
                    {{ paragraph }}
                  </p>
                }
                @if (kind() === 'privacidade' && section.id === 'direitos') {
                  <div
                    role="region"
                    aria-label="Preferências de cookies"
                    class="mt-4 flex flex-col gap-3 rounded-xl border border-border-subtle bg-surface/80 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5 sm:py-4"
                  >
                    <div class="space-y-0.5">
                      <p class="type-ui-label text-ink">Preferências de cookies</p>
                      <p class="type-ui-meta font-normal text-ink-muted">
                        Status atual:
                        <span class="font-medium text-ink" data-testid="consent-status-value">{{
                          consentStatusLabel()
                        }}</span>
                        · Gerencie medição e marketing a qualquer momento.
                      </p>
                    </div>
                    <div class="shrink-0">
                      <button
                        type="button"
                        appM3Button
                        variant="outline"
                        (click)="openCookiePreferences()"
                        class="type-ui-meta inline-flex min-h-[44px] w-full items-center justify-center bg-canvas px-4 py-2 sm:w-auto"
                      >
                        Alterar preferências de cookies
                      </button>
                    </div>
                  </div>
                }
              </section>
            }
          </div>

          <div
            class="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-border-subtle bg-surface p-6"
          >
            <div class="space-y-1">
              <p class="type-ui-label text-ink">Dúvidas sobre seus dados ou condições?</p>
              <p class="type-ui-label font-normal text-ink-muted">
                Fale diretamente com nossa equipe pelo WhatsApp.
              </p>
            </div>
            <a
              [href]="whatsappHref()"
              target="_blank"
              rel="noopener noreferrer"
              appM3Button
              variant="primary"
              class="type-ui-label inline-flex min-h-[44px] items-center justify-center px-5 py-2.5"
            >
              Falar no WhatsApp
            </a>
          </div>
        </div>
      </section>
    </app-page-shell>
  `,
})
export class LegalPageComponent {
  private readonly seoService = inject(SeoService);
  private readonly utmService = inject(UtmService);
  private readonly consentService = inject(ConsentService);

  readonly kind = input<LegalDocumentKind>('privacidade');
  readonly content = computed(() => LEGAL_DOCUMENTS[this.kind()] ?? LEGAL_DOCUMENTS.privacidade);
  readonly consentStatusLabel = computed(() => CONSENT_STATUS_LABELS[this.consentService.status()]);
  readonly breadcrumbs = computed<readonly BreadcrumbItem[]>(() => [
    { label: 'Início', route: '/' },
    { label: this.content().title },
  ]);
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

  protected openCookiePreferences(): void {
    this.consentService.openBanner();
  }
}
