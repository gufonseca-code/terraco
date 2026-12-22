import type { Page } from '@playwright/test';

export async function dismissConsentIfVisible(
  page: Page,
  options?: { timeout?: number },
): Promise<void> {
  const timeout = options?.timeout ?? 1500;
  const declineButton = page.getByRole('button', { name: 'Recusar' });
  if (await declineButton.isVisible({ timeout }).catch(() => false)) {
    await declineButton.click();
  }
}
