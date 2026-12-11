import { expect, test, type Locator, type Page } from '@playwright/test';
import { openStackedOverlays, waitForTwoAnimationFrames } from './helpers';

const REQUIRED_OUTWARD_RING_PX = 4;

interface FocusBleedMetrics {
  readonly outlineWidthPx: number;
  readonly outlineOffsetPx: number;
  readonly outlineColor: string;
  readonly borderTopLeftRadius: string;
  readonly borderBottomLeftRadius: string;
  readonly clippedByAncestor: string | null;
  readonly minTopClearancePx: number;
  readonly minBottomClearancePx: number;
  readonly minLeftClearancePx: number;
  readonly minRightClearancePx: number;
}

async function measureFocusRingBleed(
  locator: Locator,
  options?: { readonly requiredClearancePx?: number; readonly checkHorizontal?: boolean },
): Promise<FocusBleedMetrics> {
  const required = options?.requiredClearancePx ?? REQUIRED_OUTWARD_RING_PX;
  const checkHorizontal = options?.checkHorizontal ?? true;

  return locator.evaluate(
    (el, { minPx, checkX }) => {
      const style = window.getComputedStyle(el);
      const outlineWidthPx = Number.parseFloat(style.outlineWidth) || 0;
      const outlineOffsetPx = Number.parseFloat(style.outlineOffset) || 0;
      const rect = el.getBoundingClientRect();

      let minTop = Number.POSITIVE_INFINITY;
      let minBottom = Number.POSITIVE_INFINITY;
      let minLeft = Number.POSITIVE_INFINITY;
      let minRight = Number.POSITIVE_INFINITY;
      let clippedByAncestor: string | null = null;

      let parent = el.parentElement;
      while (parent && parent !== document.documentElement) {
        const ps = window.getComputedStyle(parent);
        const clipsY =
          ps.overflowY === 'hidden' ||
          ps.overflowY === 'clip' ||
          ps.overflowY === 'auto' ||
          ps.overflowY === 'scroll';
        const clipsX =
          ps.overflowX === 'hidden' ||
          ps.overflowX === 'clip' ||
          ps.overflowX === 'auto' ||
          ps.overflowX === 'scroll';

        if (clipsY || clipsX) {
          const pRect = parent.getBoundingClientRect();
          const topClear = rect.top - pRect.top;
          const bottomClear = pRect.bottom - rect.bottom;
          const leftClear = rect.left - pRect.left;
          const rightClear = pRect.right - rect.right;

          if (clipsY) {
            minTop = Math.min(minTop, topClear);
            minBottom = Math.min(minBottom, bottomClear);
            if ((topClear < minPx - 0.5 || bottomClear < minPx - 0.5) && !clippedByAncestor) {
              clippedByAncestor = `${parent.tagName.toLowerCase()}.${Array.from(parent.classList).join('.')} (top=${topClear.toFixed(1)}px, bottom=${bottomClear.toFixed(1)}px)`;
            }
          }
          if (clipsX && checkX) {
            minLeft = Math.min(minLeft, leftClear);
            minRight = Math.min(minRight, rightClear);
            if ((leftClear < minPx - 0.5 || rightClear < minPx - 0.5) && !clippedByAncestor) {
              clippedByAncestor = `${parent.tagName.toLowerCase()}.${Array.from(parent.classList).join('.')} (left=${leftClear.toFixed(1)}px, right=${rightClear.toFixed(1)}px)`;
            }
          }
        }
        parent = parent.parentElement;
      }

      return {
        outlineWidthPx,
        outlineOffsetPx,
        outlineColor: style.outlineColor,
        borderTopLeftRadius: style.borderTopLeftRadius,
        borderBottomLeftRadius: style.borderBottomLeftRadius,
        clippedByAncestor,
        minTopClearancePx: Number.isFinite(minTop) ? minTop : 999,
        minBottomClearancePx: Number.isFinite(minBottom) ? minBottom : 999,
        minLeftClearancePx: Number.isFinite(minLeft) ? minLeft : 999,
        minRightClearancePx: Number.isFinite(minRight) ? minRight : 999,
      };
    },
    { minPx: required, checkX: checkHorizontal },
  );
}

async function dismissConsentIfPresent(page: Page): Promise<void> {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      'terraco-consent',
      JSON.stringify({ choice: 'declined', timestamp: new Date().toISOString() }),
    );
  });
}

async function expectZeroHorizontalOverflow(page: Page, context: string): Promise<void> {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected on ${context}: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
  ).toBeLessThanOrEqual(metrics.innerWidth);
}

async function keyboardFocus(page: Page, target: Locator): Promise<void> {
  await target.scrollIntoViewIfNeeded();
  await page.keyboard.press('Tab');
  await target.focus();
  await expect(target).toBeFocused();
}

interface ObscurationViolation {
  readonly step: number;
  readonly direction: 'forward' | 'reverse';
  readonly tag: string;
  readonly text: string;
  readonly overlay: string;
  readonly overlapPx: number;
}

/**
 * Checks whether the currently focused element (if outside overlays and dialogs)
 * is partially or completely obscured by any visible sticky/fixed overlay.
 */
async function measureActiveElementObscuration(
  page: Page,
): Promise<Omit<ObscurationViolation, 'step' | 'direction'> | null> {
  return page.evaluate(() => {
    const active = document.activeElement;
    if (
      !(active instanceof HTMLElement) ||
      active === document.body ||
      active === document.documentElement
    ) {
      return null;
    }

    if (active.closest('dialog[open]')) {
      return null;
    }

    const overlaySelectors: readonly { name: string; selector: string }[] = [
      { name: 'navbar', selector: 'header[data-testid="site-header"]' },
      {
        name: 'section-nav',
        selector: 'nav[aria-label="Seções do empreendimento"]',
      },
      {
        name: 'consent-banner',
        selector: 'section[aria-labelledby="consent-banner-title"]',
      },
      {
        name: 'favorites-tray',
        selector: 'aside[aria-label="Lançamentos salvos"]',
      },
    ];

    // If focus is inside one of the overlays itself, skip self-obscuration checks.
    for (const item of overlaySelectors) {
      const overlayEl = document.querySelector<HTMLElement>(item.selector);
      if (overlayEl && overlayEl.contains(active)) {
        return null;
      }
    }

    const rect = active.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      return null;
    }

    for (const item of overlaySelectors) {
      const overlayEl = document.querySelector<HTMLElement>(item.selector);
      if (!overlayEl) {
        continue;
      }
      const style = window.getComputedStyle(overlayEl);
      if (style.display === 'none' || style.visibility === 'hidden') {
        continue;
      }

      const overlayRect = overlayEl.getBoundingClientRect();
      if (overlayRect.width === 0 || overlayRect.height === 0) {
        continue;
      }

      const horizontalOverlap =
        Math.min(rect.right, overlayRect.right) - Math.max(rect.left, overlayRect.left);
      const verticalOverlap =
        Math.min(rect.bottom, overlayRect.bottom) - Math.max(rect.top, overlayRect.top);

      // Treat > 1px overlap in both axes as focus obscuration (WCAG 2.4.12 Enhanced).
      if (horizontalOverlap > 1 && verticalOverlap > 1) {
        return {
          tag: active.tagName.toLowerCase(),
          text: (active.getAttribute('aria-label') || active.textContent || '').trim().slice(0, 60),
          overlay: item.name,
          overlapPx: Math.round(verticalOverlap),
        };
      }
    }

    return null;
  });
}

async function runKeyboardSweep(
  page: Page,
  direction: 'forward' | 'reverse',
  maxSteps: number,
): Promise<ObscurationViolation[]> {
  const violations: ObscurationViolation[] = [];
  const key = direction === 'forward' ? 'Tab' : 'Shift+Tab';

  for (let step = 1; step <= maxSteps; step++) {
    await page.keyboard.press(key);
    // Wait two animation frames so native focus-scroll and ViewportInsetsService rAF safeguard settle.
    await waitForTwoAnimationFrames(page);

    const violation = await measureActiveElementObscuration(page);
    if (violation) {
      violations.push({ step, direction, ...violation });
    }
  }

  return violations;
}

const VIEWPORTS = [
  { label: 'desktop 1280x800', width: 1280, height: 800 },
  { label: 'mobile 390x844', width: 390, height: 844 },
] as const;

test.describe('Dynamic scroll-padding & focus-not-obscured (WCAG 2.4.11 / 2.4.12)', () => {
  for (const vp of VIEWPORTS) {
    test(`zero obscured controls during Tab and Shift+Tab sweeps on /lancamentos/prime-view (${vp.label})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/lancamentos/prime-view');

      // Open consent banner and save a launch. On desktop, both overlays stack cleanly;
      // on mobile (< 640px), the favorites tray defers while the consent banner is open.
      if (vp.width >= 640) {
        const { consentBanner, favoritesTray } = await openStackedOverlays(page);

        // Verify stacked bottom overlays do not overlap each other.
        const [bannerBox, trayBox] = await Promise.all([
          consentBanner.boundingBox(),
          favoritesTray.boundingBox(),
        ]);
        expect(bannerBox).not.toBeNull();
        expect(trayBox).not.toBeNull();
        expect(trayBox!.y + trayBox!.height).toBeLessThanOrEqual(bannerBox!.y + 1);
      } else {
        const consentBanner = page.getByRole('region', { name: 'Seus dados, sua escolha' });
        await expect(consentBanner).toBeVisible();

        const saveButton = page
          .getByRole('button', { name: /Salvar .* nos favoritos|Salvar/i })
          .first();
        await saveButton.click();

        const favoritesTray = page.locator('aside[aria-label="Lançamentos salvos"]');
        await expect(favoritesTray).toBeHidden();

        const bannerBox = await consentBanner.boundingBox();
        expect(bannerBox).not.toBeNull();
        expect(bannerBox!.height / vp.height).toBeLessThan(0.25);
      }

      // Start forward Tab sweep from the top of the page.
      await page.evaluate(() => window.scrollTo(0, 0));
      const firstHeaderLink = page.locator('header[data-testid="site-header"] a').first();
      await firstHeaderLink.focus();

      const forwardViolations = await runKeyboardSweep(page, 'forward', 55);
      expect(
        forwardViolations,
        `Forward Tab violations on ${vp.label}: ${JSON.stringify(forwardViolations)}`,
      ).toEqual([]);

      // Start reverse Shift+Tab sweep from the last footer interactive control.
      // Scrolling directly to the footer triggers @defer (on viewport) hydration of the
      // WhatsApp intent strip right above <footer>; wait for it to settle so
      // its expansion does not shift the focused control after focus().
      const footerControls = page.locator('footer a, footer button');
      const lastFooterControl = footerControls.last();
      await lastFooterControl.scrollIntoViewIfNeeded();
      await expect(page.getByRole('heading', { name: /Converse direto sobre o/i })).toBeVisible();
      await lastFooterControl.scrollIntoViewIfNeeded();
      await lastFooterControl.focus();
      await waitForTwoAnimationFrames(page);

      const footerStartViolation = await measureActiveElementObscuration(page);
      expect(footerStartViolation).toBeNull();

      const reverseViolations = await runKeyboardSweep(page, 'reverse', 55);
      expect(
        reverseViolations,
        `Reverse Shift+Tab violations on ${vp.label}: ${JSON.stringify(reverseViolations)}`,
      ).toEqual([]);
    });
  }

  test('footer links remain fully visible above stacked overlays, section chips align cleanly, and dismissing overlays resets bottom inset to 0px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/lancamentos/prime-view');

    const { consentBanner, favoritesTray } = await openStackedOverlays(page);

    // 1. Clicking sticky section chips scrolls target section headings cleanly below stacked top bars.
    const sectionNav = page.locator('nav[aria-label="Seções do empreendimento"]');
    for (const chipName of ['Sobre', 'Plantas', 'Galeria']) {
      const chip = sectionNav.getByRole('link', { name: chipName });
      const sectionId = await chip.getAttribute('data-section-id');
      expect(sectionId).toBeTruthy();
      await chip.click();

      await expect
        .poll(async () =>
          page.evaluate((id) => {
            const header = document.querySelector<HTMLElement>('header[data-testid="site-header"]');
            const nav = document.querySelector<HTMLElement>(
              'nav[aria-label="Seções do empreendimento"]',
            );
            const target = document.getElementById(id);
            const topBarBottom = Math.max(
              header?.getBoundingClientRect().bottom ?? 0,
              nav?.getBoundingClientRect().bottom ?? 0,
            );
            const targetTop = target?.getBoundingClientRect().top ?? 0;
            return targetTop >= topBarBottom - 1;
          }, sectionId!),
        )
        .toBe(true);
    }

    // 2. Footer links (Privacidade, Termos, Cookies, neighborhood guides) stay visible above overlays.
    for (const label of ['Estoril', 'Privacidade', 'Termos', 'Cookies']) {
      const control = page
        .locator('footer')
        .locator(`a:has-text("${label}"), button:has-text("${label}")`)
        .first();
      await control.focus();
      await waitForTwoAnimationFrames(page);
      const violation = await measureActiveElementObscuration(page);
      expect(violation, `Footer control "${label}" was obscured`).toBeNull();
    }

    // 3. Dismissing ConsentBannerComponent and clearing FavoritesTrayComponent resets --terraco-bottom-inset to 0px.
    const bottomInsetBefore = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--terraco-bottom-inset').trim(),
    );
    expect(Number.parseFloat(bottomInsetBefore)).toBeGreaterThan(100);

    await consentBanner.getByRole('button', { name: 'Recusar' }).click();
    await expect(consentBanner).toBeHidden();

    const bottomInsetAfterConsent = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--terraco-bottom-inset').trim(),
    );
    expect(Number.parseFloat(bottomInsetAfterConsent)).toBeGreaterThan(0);
    expect(Number.parseFloat(bottomInsetAfterConsent)).toBeLessThan(
      Number.parseFloat(bottomInsetBefore),
    );

    await favoritesTray.getByRole('button', { name: /Limpar/i }).click();
    await expect(favoritesTray).toBeHidden();

    await expect
      .poll(async () =>
        page.evaluate(() => ({
          bottomVar: document.documentElement.style.getPropertyValue('--terraco-bottom-inset'),
          bodyPaddingBottom: getComputedStyle(document.body).paddingBottom,
        })),
      )
      .toEqual({
        bottomVar: '0px',
        bodyPaddingBottom: '0px',
      });
  });
});

test.describe('Focus-safe bleed margins across shared primitives', () => {
  test('desktop (1280x800): hero cover link and dark visit disclosure render unclipped focus rings with zero overflow', async ({
    page,
  }) => {
    await dismissConsentIfPresent(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // 1. Desktop hero cover link on /
    const heroCoverLink = page
      .locator('app-hero-search article a')
      .filter({ has: page.getByTestId('hero-lead-cover-image') });
    await expect(heroCoverLink).toBeVisible();
    await keyboardFocus(page, heroCoverLink);

    const heroMetrics = await measureFocusRingBleed(heroCoverLink);
    expect(heroMetrics.outlineWidthPx).toBe(2);
    expect(heroMetrics.outlineOffsetPx).toBe(2);
    expect(heroMetrics.clippedByAncestor).toBeNull();

    // 2. Dark visit disclosure inside #como-funciona on /
    const concierge = page.locator('#como-funciona');
    await concierge.scrollIntoViewIfNeeded();
    const visitIntentChip = concierge.getByRole('button', { name: 'Agendar visita' });
    await visitIntentChip.click();

    const disclosure = page.getByTestId('home-visit-disclosure');
    await expect(disclosure).toHaveAttribute('data-expanded', 'true');

    const presencialBtn = disclosure.locator('[data-visit-format="presencial"]');
    await expect(presencialBtn).toBeVisible();
    await keyboardFocus(page, presencialBtn);

    const formatMetrics = await measureFocusRingBleed(presencialBtn);
    expect(formatMetrics.outlineWidthPx).toBe(2);
    expect(formatMetrics.outlineOffsetPx).toBe(2);
    expect(formatMetrics.outlineColor).toBe('rgb(247, 201, 87)'); // #F7C957
    expect(formatMetrics.clippedByAncestor).toBeNull();

    // Active date chip (scale 1.02) and bottom window control remain unclipped
    const activeDateChip = disclosure.locator('[data-visit-date][aria-pressed="true"]').first();
    await keyboardFocus(page, activeDateChip);
    const dateMetrics = await measureFocusRingBleed(activeDateChip);
    expect(dateMetrics.clippedByAncestor).toBeNull();

    const firstWindowBtn = disclosure.locator('[data-visit-window]').first();
    await keyboardFocus(page, firstWindowBtn);
    const windowMetrics = await measureFocusRingBleed(firstWindowBtn);
    expect(windowMetrics.clippedByAncestor).toBeNull();

    await expectZeroHorizontalOverflow(page, '/ desktop 1280x800');
  });

  test('desktop (1280x800): FAQ accordions and launch WhatsApp visit disclosure render unclipped outward focus rings', async ({
    page,
  }) => {
    await dismissConsentIfPresent(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/lancamentos/prime-view');

    // 1. FAQ accordion triggers on launch detail page (collapsed & expanded)
    const faqSection = page.locator('#perguntas-frequentes');
    await faqSection.scrollIntoViewIfNeeded();
    const firstFaqTrigger = faqSection.locator('button.terraco-m3-accordion-trigger').first();
    await expect(firstFaqTrigger).toBeVisible();
    await keyboardFocus(page, firstFaqTrigger);

    const collapsedMetrics = await measureFocusRingBleed(firstFaqTrigger);
    expect(collapsedMetrics.outlineWidthPx).toBe(2);
    expect(collapsedMetrics.outlineOffsetPx).toBe(2);
    expect(collapsedMetrics.borderTopLeftRadius).toBe('24px');
    expect(collapsedMetrics.clippedByAncestor).toBeNull();

    // Expand first FAQ item -> trigger inherits 24px corners and remains unclipped
    await expect(async () => {
      if ((await firstFaqTrigger.getAttribute('aria-expanded')) !== 'true') {
        await firstFaqTrigger.click();
      }
      await expect(firstFaqTrigger).toHaveAttribute('aria-expanded', 'true', { timeout: 500 });
    }).toPass({ timeout: 10_000 });
    await keyboardFocus(page, firstFaqTrigger);

    const expandedMetrics = await measureFocusRingBleed(firstFaqTrigger);
    expect(expandedMetrics.outlineWidthPx).toBe(2);
    expect(expandedMetrics.outlineOffsetPx).toBe(2);
    expect(expandedMetrics.borderTopLeftRadius).toBe('24px');
    expect(expandedMetrics.borderBottomLeftRadius).toBe('24px');
    expect(expandedMetrics.clippedByAncestor).toBeNull();

    // 2. Dark visit disclosure inside #contato-whatsapp
    const whatsappSection = page.locator('#contato-whatsapp');
    await whatsappSection.scrollIntoViewIfNeeded();
    const launchDisclosure = page.getByTestId('launch-whatsapp-visit-disclosure');
    await expect(async () => {
      if ((await launchDisclosure.getAttribute('data-expanded')) !== 'true') {
        await whatsappSection.getByRole('button', { name: 'Agendar visita' }).click();
      }
      await expect(launchDisclosure).toHaveAttribute('data-expanded', 'true', { timeout: 500 });
    }).toPass({ timeout: 10_000 });

    const launchFormatBtn = launchDisclosure.locator('[data-visit-format]').first();
    await keyboardFocus(page, launchFormatBtn);
    const launchFormatMetrics = await measureFocusRingBleed(launchFormatBtn);
    expect(launchFormatMetrics.outlineColor).toBe('rgb(247, 201, 87)');
    expect(launchFormatMetrics.clippedByAncestor).toBeNull();

    await expectZeroHorizontalOverflow(page, '/lancamentos/prime-view desktop 1280x800');

    // 3. FAQ accordion on neighborhood page (/bairros/estoril)
    await page.goto('/bairros/estoril');
    const bairroFaqTrigger = page
      .locator('app-faq-accordion button.terraco-m3-accordion-trigger')
      .first();
    await bairroFaqTrigger.scrollIntoViewIfNeeded();
    await keyboardFocus(page, bairroFaqTrigger);
    const bairroFaqMetrics = await measureFocusRingBleed(bairroFaqTrigger);
    expect(bairroFaqMetrics.outlineWidthPx).toBe(2);
    expect(bairroFaqMetrics.outlineOffsetPx).toBe(2);
    expect(bairroFaqMetrics.borderTopLeftRadius).toBe('24px');
    expect(bairroFaqMetrics.clippedByAncestor).toBeNull();
  });

  test('mobile (390x844): mobile rails, scroll strips, and gallery carousel preserve focus rings with zero horizontal overflow', async ({
    page,
  }) => {
    await dismissConsentIfPresent(page);
    await page.setViewportSize({ width: 390, height: 844 });

    // 1. Catalog .terraco-mobile-rail on /lancamentos
    await page.goto('/lancamentos');
    const firstRailLink = page
      .locator('[data-testid="lancamentos-grid"] app-launch-card a')
      .first();
    await expect(firstRailLink).toBeVisible();
    await keyboardFocus(page, firstRailLink);

    const railMetrics = await measureFocusRingBleed(firstRailLink, { checkHorizontal: false });
    expect(railMetrics.minTopClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(railMetrics.minBottomClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    await expectZeroHorizontalOverflow(page, '/lancamentos mobile 390x844');

    // 2. Launch detail scroll strips & mobile gallery carousel on /lancamentos/prime-view
    await page.goto('/lancamentos/prime-view');

    // Sticky section nav (.terraco-scroll-strip)
    const firstSectionLink = page.locator('nav[aria-label="Seções do empreendimento"] a').first();
    await expect(firstSectionLink).toBeVisible();
    await keyboardFocus(page, firstSectionLink);
    const sectionNavMetrics = await measureFocusRingBleed(firstSectionLink, {
      checkHorizontal: false,
    });
    expect(sectionNavMetrics.minTopClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(sectionNavMetrics.minBottomClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(sectionNavMetrics.minLeftClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);

    // #pilares tablist (.terraco-scroll-strip)
    const firstPilarTab = page
      .getByRole('tablist', { name: 'Dimensões do empreendimento' })
      .getByRole('tab')
      .first();
    await keyboardFocus(page, firstPilarTab);
    const pilarMetrics = await measureFocusRingBleed(firstPilarTab, { checkHorizontal: false });
    expect(pilarMetrics.minTopClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(pilarMetrics.minBottomClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(pilarMetrics.minLeftClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);

    // Mobile floor plan selector (.terraco-scroll-strip)
    const firstPlanChip = page.locator('[aria-label="Selecionar planta"] button').first();
    await keyboardFocus(page, firstPlanChip);
    const planMetrics = await measureFocusRingBleed(firstPlanChip, { checkHorizontal: false });
    expect(planMetrics.minTopClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(planMetrics.minBottomClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(planMetrics.minLeftClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);

    // Mobile gallery carousel
    const firstGalleryTile = page
      .locator('#galeria button[appm3mediatile], #galeria button.terraco-m3-media-tile')
      .first();
    await keyboardFocus(page, firstGalleryTile);
    const galleryMetrics = await measureFocusRingBleed(firstGalleryTile, {
      checkHorizontal: false,
    });
    expect(galleryMetrics.minTopClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(galleryMetrics.minBottomClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);
    expect(galleryMetrics.minLeftClearancePx).toBeGreaterThanOrEqual(REQUIRED_OUTWARD_RING_PX);

    await expectZeroHorizontalOverflow(page, '/lancamentos/prime-view mobile 390x844');
  });
});
