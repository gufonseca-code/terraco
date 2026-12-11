import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractMainHtml,
  hasFaqPageJsonLd,
  verifyBairroDetailHtml,
  verifyLaunchDetailHtml,
  verifyLaunchFaqAndStickyNav,
} from './verify-prerender-html.mjs';

const SAMPLE_BAIRROS = [
  { slug: 'estoril', nome: 'Estoril', matchBairros: ['Estoril'] },
  { slug: 'prado', nome: 'Prado', matchBairros: ['Prado'] },
  { slug: 'buritis', nome: 'Buritis', matchBairros: ['Buritis'] },
];

const SAMPLE_LAUNCHES = [
  {
    slug: 'prime-view',
    bairro: 'Estoril',
    precoAPartirDe: 550000,
    plantas: [{ titulo: 'Tipo 2 Quartos' }],
  },
  {
    slug: 'horizon',
    bairro: 'Prado',
    precoAPartirDe: 480000,
    plantas: [{ titulo: 'Tipo 3 Quartos' }],
  },
];

const FOOTER_WITH_BAIRRO_LINKS = `
  <footer>
    <a href="/bairros/estoril">Estoril</a>
    <a href="/bairros/prado">Prado</a>
    <a href="/bairros/buritis">Buritis</a>
    <a href="/lancamentos/horizon">Horizon</a>
  </footer>
`;

describe('verify-prerender-html', () => {
  it('extracts only <main> content and excludes global footer links', () => {
    const html = `
      <header><a href="/bairros/prado">Prado</a></header>
      <main id="main-content"><section>Inside main</section></main>
      ${FOOTER_WITH_BAIRRO_LINKS}
    `;
    const main = extractMainHtml(html);
    assert.equal(main, '<section>Inside main</section>');
    assert.ok(!main.includes('/bairros/estoril'));
  });

  it('passes launch detail verification when <main> has hero bairro link, Guia do bairro link, and sibling launch cards', () => {
    const html = `
      <html><body>
        <main id="main-content">
          <app-launch-hero-header>
            <a href="/bairros/estoril">Estoril</a>
          </app-launch-hero-header>
          <section id="plantas"><app-launch-floor-plans>Tipo 2 Quartos</app-launch-floor-plans></section>
          <section id="simulador"><app-launch-simulator></app-launch-simulator></section>
          <section id="outros-lancamentos">
            <app-editorial-link><a href="/bairros/estoril">Guia do bairro Estoril</a></app-editorial-link>
            <a href="/lancamentos/horizon">Horizon</a>
          </section>
        </main>
        ${FOOTER_WITH_BAIRRO_LINKS}
      </body></html>
    `;

    const result = verifyLaunchDetailHtml(
      SAMPLE_LAUNCHES[0],
      html,
      SAMPLE_LAUNCHES,
      SAMPLE_BAIRROS,
    );
    assert.deepEqual(result.errors, []);
    assert.equal(result.verifiedFloorPlans, 1);
  });

  it('fails launch detail verification when cross-links exist only in <footer> and are omitted from <main>', () => {
    const html = `
      <html><body>
        <main id="main-content">
          <app-launch-hero-header>
            <span>Estoril</span>
          </app-launch-hero-header>
          <section id="plantas"><app-launch-floor-plans>Tipo 2 Quartos</app-launch-floor-plans></section>
          <section id="simulador"><app-launch-simulator></app-launch-simulator></section>
        </main>
        ${FOOTER_WITH_BAIRRO_LINKS}
      </body></html>
    `;

    const result = verifyLaunchDetailHtml(
      SAMPLE_LAUNCHES[0],
      html,
      SAMPLE_LAUNCHES,
      SAMPLE_BAIRROS,
    );
    assert.ok(result.errors.some((err) => err.includes('missing hero neighborhood link')));
    assert.ok(result.errors.some((err) => err.includes('id="outros-lancamentos"')));
  });

  it('fails launch detail verification when #outros-lancamentos omits the Guia do bairro link', () => {
    const html = `
      <html><body>
        <main id="main-content">
          <app-launch-hero-header>
            <a href="/bairros/estoril">Estoril</a>
          </app-launch-hero-header>
          <section id="plantas"><app-launch-floor-plans>Tipo 2 Quartos</app-launch-floor-plans></section>
          <section id="simulador"><app-launch-simulator></app-launch-simulator></section>
          <section id="outros-lancamentos">
            <a href="/lancamentos/horizon">Horizon</a>
          </section>
        </main>
        ${FOOTER_WITH_BAIRRO_LINKS}
      </body></html>
    `;

    const result = verifyLaunchDetailHtml(
      SAMPLE_LAUNCHES[0],
      html,
      SAMPLE_LAUNCHES,
      SAMPLE_BAIRROS,
    );
    assert.ok(result.errors.some((err) => err.includes('missing "Guia do bairro" link')));
  });

  it('passes bairro detail verification when <main> has #outros-bairros-heading with all sibling chips', () => {
    const html = `
      <html><body>
        <main id="main-content">
          <h1 id="bairro-heading">Morar em Estoril</h1>
          <h2 id="bairro-guia-heading">Guia</h2>
          <section id="bairro-lancamentos"></section>
          <section id="bairro-faq">
            <h2 id="outros-bairros-heading">Outros bairros em Belo Horizonte</h2>
            <a href="/bairros/prado">Prado</a>
            <a href="/bairros/buritis">Buritis</a>
          </section>
        </main>
        ${FOOTER_WITH_BAIRRO_LINKS}
      </body></html>
    `;

    const errors = verifyBairroDetailHtml(SAMPLE_BAIRROS[0], html, SAMPLE_BAIRROS);
    assert.deepEqual(errors, []);
  });

  it('fails bairro detail verification when #outros-bairros-heading is empty even if <footer> has all bairro links', () => {
    const html = `
      <html><body>
        <main id="main-content">
          <h1 id="bairro-heading">Morar em Estoril</h1>
          <h2 id="bairro-guia-heading">Guia</h2>
          <section id="bairro-lancamentos"></section>
          <section id="bairro-faq">
            <h2 id="outros-bairros-heading">Outros bairros em Belo Horizonte</h2>
          </section>
        </main>
        ${FOOTER_WITH_BAIRRO_LINKS}
      </body></html>
    `;

    const errors = verifyBairroDetailHtml(SAMPLE_BAIRROS[0], html, SAMPLE_BAIRROS);
    assert.equal(errors.length, 2);
    assert.ok(errors.some((err) => err.includes('/bairros/prado')));
    assert.ok(errors.some((err) => err.includes('/bairros/buritis')));
  });

  it('returns false from hasFaqPageJsonLd when only malformed JSON-LD blocks are present', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">{ invalid json </script>
        <script type="application/ld+json">   </script>
      </head><body></body></html>
    `;
    assert.equal(hasFaqPageJsonLd(html), false);
  });

  it('skips malformed JSON-LD blocks in hasFaqPageJsonLd and matches a later valid FAQPage node', () => {
    const html = `
      <html><head>
        <script type="application/ld+json">{ malformed </script>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "FAQPage",
                "mainEntity": [{ "@type": "Question", "name": "Aceita FGTS?" }]
              }
            ]
          }
        </script>
      </head><body></body></html>
    `;
    assert.equal(hasFaqPageJsonLd(html), true);
  });

  it('passes verifyLaunchFaqAndStickyNav when FAQ section, FAQPage JSON-LD, and sticky nav anchors match', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">
            {
              "@context": "https://schema.org",
              "@type": "FAQPage",
              "mainEntity": [{ "@type": "Question", "name": "Quando entrega?" }]
            }
          </script>
        </head>
        <body>
          <app-launch-section-nav>
            <a href="#plantas">Plantas</a>
            <a href="#perguntas-frequentes">FAQ</a>
          </app-launch-section-nav>
          <section id="plantas"></section>
          <section id="perguntas-frequentes"></section>
        </body>
      </html>
    `;
    const errors = [];
    verifyLaunchFaqAndStickyNav('prime-view', html, [{ pergunta: 'Quando entrega?' }], errors);
    assert.deepEqual(errors, []);
  });

  it('reports FAQ and sticky nav errors in verifyLaunchFaqAndStickyNav when targets or JSON-LD are missing or malformed', () => {
    const html = `
      <html>
        <head>
          <script type="application/ld+json">{ broken json </script>
        </head>
        <body>
          <app-launch-section-nav>
            <a href="#plantas">Plantas</a>
            <a href="#inexistente">Inexistente</a>
          </app-launch-section-nav>
          <section id="plantas"></section>
          <section id="perguntas-frequentes" aria-hidden="true"></section>
        </body>
      </html>
    `;
    const errors = [];
    verifyLaunchFaqAndStickyNav('prime-view', html, [{ pergunta: 'Quando entrega?' }], errors);
    assert.ok(errors.some((err) => err.includes('aria-hidden="true"')));
    assert.ok(errors.some((err) => err.includes('missing valid FAQPage JSON-LD')));
    assert.ok(errors.some((err) => err.includes('href="#inexistente"')));
  });

  it('reports missing sticky nav and skips FAQ checks when expectedFaqs is empty', () => {
    const html = '<html><body><section id="plantas"></section></body></html>';
    const errors = [];
    verifyLaunchFaqAndStickyNav('prime-view', html, [], errors);
    assert.equal(errors.length, 1);
    assert.ok(errors[0].includes('missing <app-launch-section-nav> anchor links'));
  });
});
