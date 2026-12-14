import { expect, test } from "@playwright/test";
import http from "node:http";

function sendRawRequest(
  baseURL: string,
  path: string,
  headers: Record<string, string>
): Promise<{ statusCode: number; body: string }> {
  const url = new URL(path, baseURL);

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port || 80,
        path: `${url.pathname}${url.search}`,
        method: "GET",
        headers,
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve({ statusCode: res.statusCode ?? 0, body });
        });
      }
    );

    req.on("error", reject);
    req.end();
  });
}

test.describe("SSR allowedHosts and trusted proxy headers", () => {
  test("allows legitimate Terraço production and Firebase project hosts", async ({ baseURL }) => {
    expect(baseURL).toBeTruthy();

    for (const host of [
      "meuterraco.com.br",
      "www.meuterraco.com.br",
      "preview.meuterraco.com.br",
      "terraco-a5ff7.web.app",
      "terraco-a5ff7.firebaseapp.com",
    ]) {
      const res = await sendRawRequest(baseURL!, "/", { Host: host });
      expect(res.statusCode, `Expected HTTP 200 for Host: ${host}`).toBe(200);
    }
  });

  test("rejects third-party multi-tenant cloud hosts via X-Forwarded-Host with HTTP 400", async ({
    baseURL,
  }) => {
    expect(baseURL).toBeTruthy();

    for (const forwardedHost of [
      "canary-third-party.run.app",
      "canary-third-party.web.app",
      "canary-third-party.firebaseapp.com",
      "canary-third-party.hosted.app",
    ]) {
      const res = await sendRawRequest(baseURL!, "/", {
        Host: "meuterraco.com.br",
        "X-Forwarded-Host": forwardedHost,
      });
      expect(
        res.statusCode,
        `Expected HTTP 400 for X-Forwarded-Host: ${forwardedHost}`
      ).toBe(400);
    }
  });

  test("rejects third-party multi-tenant cloud hosts via Host header with HTTP 400", async ({
    baseURL,
  }) => {
    expect(baseURL).toBeTruthy();

    for (const host of [
      "canary-third-party.run.app",
      "canary-third-party.web.app",
      "canary-third-party.firebaseapp.com",
      "canary-third-party.hosted.app",
    ]) {
      const res = await sendRawRequest(baseURL!, "/", { Host: host });
      expect(res.statusCode, `Expected HTTP 400 for Host: ${host}`).toBe(400);
    }
  });

  test("strips and ignores client-supplied Forwarded and X-Forwarded-Prefix headers", async ({
    baseURL,
  }) => {
    expect(baseURL).toBeTruthy();

    const forwardedRes = await sendRawRequest(baseURL!, "/", {
      Host: "meuterraco.com.br",
      Forwarded: "host=canary-untrusted.example.com;proto=https",
    });
    expect(forwardedRes.statusCode).toBe(200);

    const prefixRes = await sendRawRequest(baseURL!, "/", {
      Host: "meuterraco.com.br",
      "X-Forwarded-Prefix": "//untrusted-prefix",
    });
    expect(prefixRes.statusCode).toBe(200);
  });
});
