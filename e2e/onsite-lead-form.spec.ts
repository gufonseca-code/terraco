import { expect, test } from '@playwright/test';

test.describe('On-site visit and callback form alongside WhatsApp', () => {
  test('switches to Solicitar no site on /lancamentos/prime-view, submits a visit request, and shows inline confirmation with .ics download', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'terraco-consent',
        JSON.stringify({ status: 'declined', updatedAt: new Date().toISOString() }),
      );
    });

    await page.route('**/api/leads', async (route) => {
      const request = route.request();
      expect(request.method()).toBe('POST');
      const payload = request.postDataJSON() as Record<string, unknown>;
      expect(payload['launchSlug']).toBe('prime-view');
      expect(payload['intent']).toBe('agendar_visita');
      expect(payload['preferredChannel']).toBe('email');
      expect(payload['name']).toBe('Mariana Rocha');
      expect(payload['contactValue']).toBe('mariana.rocha@exemplo.com.br');
      expect(payload['visitSchedule']).toBeTruthy();

      await route.fulfill({
        status: 201,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body: JSON.stringify({
          ok: true,
          leadId: 'e2e-lead-001',
          preferredChannel: 'email',
          createdAtIso: new Date().toISOString(),
          notificationQueued: true,
        }),
      });
    });

    await page.goto('/lancamentos/prime-view', { waitUntil: 'domcontentloaded' });

    const contactBand = page.locator('#contato-whatsapp');
    await contactBand.scrollIntoViewIfNeeded();
    await expect(contactBand).toBeVisible();

    await contactBand.getByRole('button', { name: 'Agendar visita' }).click();
    await expect(contactBand.getByTestId('launch-whatsapp-visit-disclosure')).toHaveAttribute(
      'data-expanded',
      'true',
    );

    await contactBand.getByTestId('launch-channel-onsite').click();
    const form = contactBand.getByTestId('onsite-lead-form');
    await expect(form).toBeVisible();
    await expect(form.getByTestId('onsite-lead-privacy-link')).toHaveAttribute(
      'href',
      '/privacidade',
    );

    await form.getByTestId('onsite-lead-name').fill('Mariana Rocha');
    await form.getByTestId('onsite-lead-contact').fill('mariana.rocha@exemplo.com.br');
    await form.getByTestId('onsite-lead-note').fill('Prefiro retorno por e-mail.');
    await form.getByTestId('onsite-lead-submit').click();

    const confirmation = contactBand.getByTestId('onsite-lead-confirmation');
    await expect(confirmation).toBeVisible();
    await expect(confirmation).toContainText('Solicitação recebida');
    await expect(confirmation).toContainText('E-mail');
    await expect(confirmation).toContainText('Prime View');
    await expect(confirmation.getByTestId('onsite-lead-ics-button')).toBeVisible();
  });

  test('POST /api/leads enforces 400 on malformed input, 403 on invalid bot token, and Cache-Control: no-store', async ({
    request,
  }) => {
    const badRes = await request.post('/api/leads', {
      data: {
        name: 'A',
        preferredChannel: 'email',
        contactValue: 'invalid-email',
        launchSlug: 'prime-view',
        launchName: 'Prime View',
        intent: 'agendar_visita',
        source: 'web-seo:e2e',
        recaptchaToken: 'dev-bypass-token',
      },
    });
    expect(badRes.status()).toBe(400);
    expect(badRes.headers()['cache-control']).toBe('no-store');

    const botRes = await request.post('/api/leads', {
      data: {
        name: 'Carlos Eduardo',
        preferredChannel: 'email',
        contactValue: 'carlos@exemplo.com.br',
        launchSlug: 'prime-view',
        launchName: 'Prime View',
        intent: 'agendar_visita',
        source: 'web-seo:e2e',
        recaptchaToken: 'invalid-bot-token',
      },
    });
    expect(botRes.status()).toBe(403);
    expect(botRes.headers()['cache-control']).toBe('no-store');
  });
});
