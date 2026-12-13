import { expect, test, type Page } from "@playwright/test";

async function dismissConsentIfVisible(page: Page): Promise<void> {
  const rejectButton = page.getByRole("button", { name: "Recusar" });
  if (await rejectButton.isVisible().catch(() => false)) {
    await rejectButton.click();
  }
}

test.describe("Mobile lightbox, zoom, swipe, and synced media", () => {
  test("renders edge-to-edge mobile floor plan lightbox with zoom, pan, swipe, and inline plan sync", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/lancamentos/prime-view", { waitUntil: "networkidle" });
    await dismissConsentIfVisible(page);

    const floorPlansSection = page.locator("#plantas");
    await floorPlansSection.scrollIntoViewIfNeeded();

    const inlineStage = page.locator('[data-testid="floor-plan-stage"]');
    const inlineImg = page.locator('[data-testid="active-floor-plan-image"]');
    await expect(inlineImg).toBeVisible();

    const inlineStageBox = await inlineStage.boundingBox();
    expect(inlineStageBox?.height ?? 0).toBeGreaterThanOrEqual(300);

    const inlineBox = await inlineImg.boundingBox();
    expect(inlineBox).not.toBeNull();
    const inlineWidth = inlineBox?.width ?? 0;
    expect(inlineWidth).toBeGreaterThan(0);

    // Tapping the inline floor plan image opens the lightbox
    await inlineImg.click();

    const dialog = page.locator("dialog.terraco-lightbox-dialog[open]");
    await expect(dialog).toBeVisible();

    const lightboxImg = dialog.locator('[data-testid="lightbox-image"]');
    await expect(lightboxImg).toBeVisible();
    await expect(lightboxImg).toHaveAttribute(
      "src",
      /planta-tipo-49m2\.webp$/
    );

    const lightboxBox = await lightboxImg.boundingBox();
    expect(lightboxBox).not.toBeNull();
    const lightboxWidth = lightboxBox?.width ?? 0;
    expect(lightboxWidth).toBeGreaterThanOrEqual(350);
    expect(lightboxWidth).toBeGreaterThan(inlineWidth);

    // Verify all visible mobile toolbar buttons meet 44x44px minimum touch target
    const toolbarButtons = dialog.locator(
      '[data-testid="lightbox-toolbar"] button:visible'
    );
    const buttonCount = await toolbarButtons.count();
    expect(buttonCount).toBe(5);
    for (let i = 0; i < buttonCount; i++) {
      const btnBox = await toolbarButtons.nth(i).boundingBox();
      expect(btnBox?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(btnBox?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    // Zoom to 2x (200%), pan, and reset to 1x (100%)
    const zoomInBtn = dialog.getByRole("button", { name: "Aumentar zoom" });
    const zoomResetBtn = dialog.locator('[data-testid="lightbox-zoom-reset"]');
    await zoomInBtn.click();
    await zoomInBtn.click();
    await expect(zoomResetBtn).toHaveText("200%");

    const zoomedStyle = await lightboxImg.evaluate(
      (el) => (el as HTMLElement).style.transform
    );
    expect(zoomedStyle).toContain("scale(2)");

    const stage = dialog.locator('[data-testid="lightbox-stage"]');
    const stageBox = await stage.boundingBox();
    expect(stageBox).not.toBeNull();
    const cx = (stageBox?.x ?? 0) + (stageBox?.width ?? 0) / 2;
    const cy = (stageBox?.y ?? 0) + (stageBox?.height ?? 0) / 2;

    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 60, cy + 40, { steps: 6 });
    await page.mouse.up();

    const pannedStyle = await lightboxImg.evaluate(
      (el) => (el as HTMLElement).style.transform
    );
    expect(pannedStyle).not.toContain("translate3d(0px, 0px, 0)");

    await zoomResetBtn.click();
    await expect(zoomResetBtn).toHaveText("100%");

    // Swipe left at 1x zoom to navigate to Tipo 51,67 m²
    await page.mouse.move(cx + 90, cy);
    await page.mouse.down();
    await page.mouse.move(cx - 90, cy, { steps: 8 });
    await page.mouse.up();

    await expect(dialog.getByText("2 / 7")).toBeVisible();
    await expect(lightboxImg).toHaveAttribute(
      "src",
      /planta-tipo-51m2\.webp$/
    );

    // Close lightbox and confirm inline floor plan synced to Tipo 51,67 m²
    await dialog.getByRole("button", { name: "Fechar galeria" }).click();
    await expect(dialog).toBeHidden();

    await expect(inlineImg).toHaveAttribute("src", /planta-tipo-51m2\.webp$/);
    await expect(
      floorPlansSection.getByRole("heading", { level: 3, name: "Tipo 51,67 m²" })
    ).toBeVisible();

    const postSyncStageBox = await inlineStage.boundingBox();
    expect(postSyncStageBox?.height ?? 0).toBeGreaterThanOrEqual(300);
  });

  for (const launch of [
    { slug: "prime-view", nome: "Prime View" },
    { slug: "upside-square", nome: "Upside Square" },
    { slug: "horizon", nome: "Horizon" },
    { slug: "brumadinho-165", nome: "Brumadinho 165" },
  ]) {
    test(`opens cover.webp at index 0 when tapping hero photo on /lancamentos/${launch.slug}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`/lancamentos/${launch.slug}`, {
        waitUntil: "networkidle",
      });
      await dismissConsentIfVisible(page);

      const heroBtn = page.getByRole("button", {
        name: `Abrir galeria de imagens de ${launch.nome}`,
      });
      await expect(heroBtn).toHaveCount(1);
      await heroBtn.click();

      const dialog = page.locator("dialog.terraco-lightbox-dialog[open]");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(/^\s*1 \/ \d+\s*$/)).toBeVisible();

      const lightboxImg = dialog.locator('[data-testid="lightbox-image"]');
      await expect(lightboxImg).toHaveAttribute(
        "src",
        new RegExp(`/images/lancamentos/${launch.slug}/cover\\.webp$`)
      );

      await dialog.getByRole("button", { name: "Fechar galeria" }).click();
      await expect(dialog).toBeHidden();
    });
  }
});
