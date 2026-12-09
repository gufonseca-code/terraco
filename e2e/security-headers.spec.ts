import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

interface FirebaseHostingHeader {
  key: string;
  value: string;
}

interface FirebaseConfig {
  hosting: {
    headers: {
      source: string;
      headers: FirebaseHostingHeader[];
    }[];
  }[];
}

function getFirebaseCsp(): string {
  const firebaseJsonPath = resolve(process.cwd(), "firebase.json");
  const config = JSON.parse(
    readFileSync(firebaseJsonPath, "utf-8")
  ) as FirebaseConfig;
  const securityRule = config.hosting[0]?.headers.find(
    (rule) =>
      rule.source === "**" &&
      rule.headers.some((header) => header.key === "Content-Security-Policy")
  );
  const csp = securityRule?.headers.find(
    (header) => header.key === "Content-Security-Policy"
  )?.value;
  if (!csp) {
    throw new Error("Content-Security-Policy not found in firebase.json");
  }
  return csp;
}

test.describe("Security headers & unified strict CSP", () => {
  test("returns identical strict CSP and X-Frame-Options: DENY across SSR and metadata routes", async ({
    request,
  }) => {
    const expectedCsp = getFirebaseCsp();
    const routes = [
      "/",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/.well-known/ard.json",
    ];

    const responses = await Promise.all(routes.map((route) => request.get(route)));
    for (let i = 0; i < routes.length; i++) {
      const res = responses[i];
      expect(res.status(), `status for ${routes[i]}`).toBe(200);
      const headers = res.headers();
      const csp = headers["content-security-policy"];

      expect(csp, `CSP on ${routes[i]}`).toBe(expectedCsp);
      expect(csp).not.toContain("'unsafe-eval'");
      expect(csp).not.toMatch(/\bhttps:(?=\s|;|$)/);
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(headers["x-frame-options"]).toBe("DENY");
      expect(headers["x-content-type-options"]).toBe("nosniff");
      expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    }

    expect(responses[0].headers()["cache-control"]).toContain("s-maxage=300");
  });

  test("hydrates landing page without CSP console violations", async ({
    page,
  }) => {
    const cspViolations: string[] = [];

    page.on("console", (msg) => {
      const text = msg.text();
      if (text.toLowerCase().includes("content security policy")) {
        cspViolations.push(text);
      }
    });

    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", (event) => {
        console.error(
          `Content Security Policy violation: ${event.violatedDirective} blocked ${event.blockedURI}`
        );
      });
    });

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("site-header")).toBeVisible();
    expect(cspViolations).toEqual([]);
  });
});
