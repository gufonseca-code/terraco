import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import type { LeadApiResponse, LeadErrorResponse, LeadSubmissionPayload } from './lead.types';
import { FIREBASE_CONFIG } from './site.config';
import { UtmService } from './utm.service';

interface GrecaptchaEnterpriseApi {
  ready(callback: () => void): void;
  execute(siteKey: string, options: { action: string }): Promise<string>;
}

interface GrecaptchaWindow {
  grecaptcha?: {
    enterprise?: GrecaptchaEnterpriseApi;
  };
}

export const RECAPTCHA_LEAD_ACTION = 'submit_lead';
export const DEV_RECAPTCHA_BYPASS_TOKEN = 'dev-bypass-token';

const RECAPTCHA_SCRIPT_TIMEOUT_MS = 6_000;

@Injectable({ providedIn: 'root' })
export class LeadService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly document = inject(DOCUMENT);
  private readonly firebaseConfig = inject(FIREBASE_CONFIG);
  private readonly utmService = inject(UtmService);

  private recaptchaScriptPromise: Promise<GrecaptchaEnterpriseApi | null> | null = null;

  async submitLead(
    payload: Omit<LeadSubmissionPayload, 'recaptchaToken' | 'utm'>,
  ): Promise<LeadApiResponse> {
    if (!isPlatformBrowser(this.platformId)) {
      return {
        ok: false,
        code: 'INTERNAL_ERROR',
        message: 'O envio da solicitação está disponível apenas no navegador.',
      };
    }

    const recaptchaToken = await this.acquireRecaptchaToken();
    const utm = this.readUtmRecord();

    const body: LeadSubmissionPayload = {
      ...payload,
      recaptchaToken,
      ...(utm ? { utm } : {}),
    };

    try {
      const response = await fetch('/api/leads', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
      });

      const parsed = (await response.json().catch(() => null)) as LeadApiResponse | null;
      if (response.ok && parsed && parsed.ok) {
        return parsed;
      }

      if (parsed && !parsed.ok) {
        return parsed;
      }

      return this.fallbackHttpError(response.status);
    } catch {
      return {
        ok: false,
        code: 'INTERNAL_ERROR',
        message:
          'Não foi possível enviar sua solicitação agora. Tente novamente ou use o WhatsApp.',
      };
    }
  }

  private isLoopbackHost(): boolean {
    if (typeof window === 'undefined') {
      return false;
    }
    const host = window.location.hostname;
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
  }

  private async acquireRecaptchaToken(): Promise<string> {
    const siteKey = this.firebaseConfig.recaptchaEnterpriseSiteKey?.trim();
    if (!siteKey) {
      return this.isLoopbackHost() ? DEV_RECAPTCHA_BYPASS_TOKEN : '';
    }

    if (this.isLoopbackHost()) {
      const existing = (globalThis as unknown as GrecaptchaWindow).grecaptcha?.enterprise;
      if (!existing) {
        return DEV_RECAPTCHA_BYPASS_TOKEN;
      }
      try {
        return await this.executeEnterprise(existing, siteKey);
      } catch {
        return DEV_RECAPTCHA_BYPASS_TOKEN;
      }
    }

    const enterprise = await this.loadRecaptchaEnterprise(siteKey);
    if (!enterprise) {
      return '';
    }

    try {
      return await this.executeEnterprise(enterprise, siteKey);
    } catch {
      return '';
    }
  }

  private executeEnterprise(api: GrecaptchaEnterpriseApi, siteKey: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      api.ready(() => {
        api.execute(siteKey, { action: RECAPTCHA_LEAD_ACTION }).then(resolve, reject);
      });
    });
  }

  private loadRecaptchaEnterprise(siteKey: string): Promise<GrecaptchaEnterpriseApi | null> {
    const existing = (globalThis as unknown as GrecaptchaWindow).grecaptcha?.enterprise;
    if (existing) {
      return Promise.resolve(existing);
    }

    if (this.recaptchaScriptPromise) {
      return this.recaptchaScriptPromise;
    }

    const promise = new Promise<GrecaptchaEnterpriseApi | null>((resolve) => {
      const script = this.document.createElement('script');
      script.src = `https://www.google.com/recaptcha/enterprise.js?render=${encodeURIComponent(siteKey)}`;
      script.async = true;
      script.defer = true;

      let settled = false;
      const finish = (value: GrecaptchaEnterpriseApi | null): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve(value);
      };

      const timeoutId = setTimeout(() => finish(null), RECAPTCHA_SCRIPT_TIMEOUT_MS);

      script.onload = () => {
        const api = (globalThis as unknown as GrecaptchaWindow).grecaptcha?.enterprise ?? null;
        finish(api);
      };
      script.onerror = () => finish(null);

      this.document.head.appendChild(script);
    }).finally(() => {
      if (!(globalThis as unknown as GrecaptchaWindow).grecaptcha?.enterprise) {
        this.recaptchaScriptPromise = null;
      }
    });

    this.recaptchaScriptPromise = promise;
    return promise;
  }

  private readUtmRecord(): Record<string, string> | undefined {
    const utm = this.utmService.getUtmParams?.();
    if (!utm) {
      return undefined;
    }
    const result: Record<string, string> = {};
    if (utm.utmSource?.trim()) {
      result['utm_source'] = utm.utmSource.trim();
    }
    if (utm.utmMedium?.trim()) {
      result['utm_medium'] = utm.utmMedium.trim();
    }
    if (utm.utmCampaign?.trim()) {
      result['utm_campaign'] = utm.utmCampaign.trim();
    }
    return Object.keys(result).length > 0 ? result : undefined;
  }

  private fallbackHttpError(status: number): LeadErrorResponse {
    if (status === 429) {
      return {
        ok: false,
        code: 'RATE_LIMITED',
        message: 'Muitas solicitações em pouco tempo. Aguarde alguns minutos e tente novamente.',
      };
    }
    if (status === 403) {
      return {
        ok: false,
        code: 'BOT_VERIFICATION_FAILED',
        message:
          'Não foi possível validar a verificação de segurança. Tente novamente ou use o WhatsApp.',
      };
    }
    if (status === 400) {
      return {
        ok: false,
        code: 'INVALID_PAYLOAD',
        message: 'Revise os campos preenchidos e tente novamente.',
      };
    }
    return {
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'Não foi possível enviar sua solicitação agora. Tente novamente ou use o WhatsApp.',
    };
  }
}
