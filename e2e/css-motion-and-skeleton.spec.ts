import { expect, test } from "@playwright/test";

test.describe("CSS skeleton layers, motion tokens, and reduced-motion icon transforms", () => {
  test("animates skeleton shimmer and resolves bg-accent on route progress bar with standard motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.goto("/lancamentos", { waitUntil: "networkidle" });

    const styles = await page.evaluate(() => {
      const skeleton = document.createElement("div");
      skeleton.className = "terraco-skeleton h-4 w-32";

      const progressBar = document.createElement("div");
      progressBar.className =
        "terraco-skeleton pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5 bg-accent";

      document.body.append(skeleton, progressBar);

      const skeletonBg = getComputedStyle(skeleton).backgroundColor;
      const shimmerAnimation = getComputedStyle(skeleton, "::after").animationName;
      const progressBg = getComputedStyle(progressBar).backgroundColor;

      skeleton.remove();
      progressBar.remove();

      return { skeletonBg, shimmerAnimation, progressBg };
    });

    // Surface background (#F3EFE6) on default skeleton, solar accent (#F7C957) when paired with bg-accent
    expect(styles.skeletonBg).toBe("rgb(243, 239, 230)");
    expect(styles.progressBg).toBe("rgb(247, 201, 87)");
    expect(styles.shimmerAnimation).toBe("terraco-skeleton-shimmer");
  });

  test("stops skeleton shimmer, resets motion tokens, and preserves expanded icon transforms under reduced motion", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/lancamentos", { waitUntil: "networkidle" });

    // Dismiss consent banner if present so interactive controls are never obstructed
    const rejectBtn = page.getByRole("button", { name: "Recusar" });
    if (await rejectBtn.isVisible().catch(() => false)) {
      await rejectBtn.click();
    }

    const tokenAndSkeletonState = await page.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      const skeleton = document.createElement("div");
      skeleton.className = "terraco-skeleton h-4 w-32";
      document.body.append(skeleton);
      const shimmerAnimation = getComputedStyle(skeleton, "::after").animationName;
      skeleton.remove();

      return {
        shimmerAnimation,
        durationSpringFast: rootStyle.getPropertyValue("--duration-spring-fast").trim(),
        durationUi: rootStyle.getPropertyValue("--duration-ui").trim(),
        durationSpringDefault: rootStyle.getPropertyValue("--duration-spring-default").trim(),
        resizeDur: rootStyle.getPropertyValue("--resize-dur").trim(),
        scalePress: rootStyle.getPropertyValue("--scale-press").trim(),
        scalePressChip: rootStyle.getPropertyValue("--scale-press-chip").trim(),
        scalePressIcon: rootStyle.getPropertyValue("--scale-press-icon").trim(),
        scaleActiveChip: rootStyle.getPropertyValue("--scale-active-chip").trim(),
      };
    });

    expect(tokenAndSkeletonState.shimmerAnimation).toBe("none");
    expect(tokenAndSkeletonState.durationSpringFast).toBe("0ms");
    expect(tokenAndSkeletonState.durationUi).toBe("0ms");
    expect(tokenAndSkeletonState.durationSpringDefault).toBe("0ms");
    expect(tokenAndSkeletonState.resizeDur).toBe("0ms");
    expect(tokenAndSkeletonState.scalePress).toBe("1");
    expect(tokenAndSkeletonState.scalePressChip).toBe("1");
    expect(tokenAndSkeletonState.scalePressIcon).toBe("1");
    expect(tokenAndSkeletonState.scaleActiveChip).toBe("1");

    // 1. Mobile menu burger lines retain rotated X transform when expanded
    const menuToggle = page.locator(".terraco-m3-menu-toggle, .terraco-nav-menu-trigger").first();
    await menuToggle.click();
    await expect(menuToggle).toHaveAttribute("aria-expanded", "true");

    const burgerState = await menuToggle.evaluate((el) => {
      const top = el.querySelector(".terraco-m3-burger-line--top");
      const bottom = el.querySelector(".terraco-m3-burger-line--bottom");
      return {
        topTransform: top ? getComputedStyle(top).transform : "missing",
        bottomTransform: bottom ? getComputedStyle(bottom).transform : "missing",
        topTransition: top ? getComputedStyle(top).transitionDuration : "missing",
      };
    });

    expect(burgerState.topTransform).not.toBe("none");
    expect(burgerState.topTransform).not.toBe("missing");
    expect(burgerState.bottomTransform).not.toBe("none");
    expect(burgerState.bottomTransform).not.toBe("missing");
    expect(burgerState.topTransition).toBe("0s");

    // Close mobile menu before interacting with dropdown
    await page.keyboard.press("Escape");
    await expect(menuToggle).toHaveAttribute("aria-expanded", "false");

    // 2. Filter dropdown chevron retains 180deg rotation when expanded
    const dropdownTrigger = page.locator(".terraco-dropdown-trigger").first();
    await dropdownTrigger.click();
    await expect(dropdownTrigger).toHaveAttribute("aria-expanded", "true");

    const dropdownState = await dropdownTrigger.evaluate((el) => {
      const chevron = el.querySelector(".terraco-dropdown-chevron");
      return {
        transform: chevron ? getComputedStyle(chevron).transform : "missing",
        transition: chevron ? getComputedStyle(chevron).transitionDuration : "missing",
      };
    });

    expect(dropdownState.transform).not.toBe("none");
    expect(dropdownState.transform).not.toBe("missing");
    expect(dropdownState.transition).toBe("0s");

    // 3. Accordion chevron retains 180deg rotation when expanded on bairro detail page
    await page.goto("/bairros/estoril", { waitUntil: "networkidle" });
    const accordionTrigger = page
      .locator("button:has(.terraco-m3-accordion-chevron)")
      .first();
    await accordionTrigger.scrollIntoViewIfNeeded();
    await accordionTrigger.click();
    await expect(accordionTrigger).toHaveAttribute("aria-expanded", "true");

    const accordionState = await accordionTrigger.evaluate((el) => {
      const chevron = el.querySelector(".terraco-m3-accordion-chevron");
      return {
        transform: chevron ? getComputedStyle(chevron).transform : "missing",
        transition: chevron ? getComputedStyle(chevron).transitionDuration : "missing",
      };
    });

    expect(accordionState.transform).not.toBe("none");
    expect(accordionState.transform).not.toBe("missing");
    expect(accordionState.transition).toBe("0s");
  });
});
