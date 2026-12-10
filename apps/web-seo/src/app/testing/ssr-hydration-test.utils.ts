import { ɵgetDOM, ɵsetRootDomAdapter } from '@angular/common';
import { type EnvironmentProviders, type Provider, type Type } from '@angular/core';
import {
  bootstrapApplication,
  provideClientHydration,
  withEventReplay,
  withIncrementalHydration,
} from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';

export interface SerializedDeferBlock {
  readonly r?: number;
  readonly s?: number;
  readonly p?: string;
  readonly t?: readonly number[];
}

export type SerializedDeferData = Record<string, SerializedDeferBlock>;

export function extractNghDeferData(html: string): SerializedDeferData {
  const match = html.match(/<script id="ng-state"[^>]*>([\s\S]*?)<\/script>/);
  if (!match?.[1]) {
    return {};
  }
  const state = JSON.parse(match[1]) as { __nghDeferData__?: SerializedDeferData };
  return state.__nghDeferData__ ?? {};
}

export async function renderComponentForSsrHydration<T>(
  rootComponent: Type<T>,
  options: {
    readonly document: string;
    readonly url?: string;
    readonly providers: readonly (Provider | EnvironmentProviders)[];
  },
): Promise<{ readonly html: string; readonly deferData: SerializedDeferData }> {
  const previousGlobals = new Map<string, unknown>();
  for (const key of Object.getOwnPropertyNames(globalThis)) {
    try {
      previousGlobals.set(key, Reflect.get(globalThis, key));
    } catch {
      // Ignore inaccessible globals
    }
  }
  const previousDomAdapter = ɵgetDOM();

  try {
    const html = await renderApplication(
      (context) =>
        bootstrapApplication(
          rootComponent,
          {
            providers: [
              provideServerRendering(),
              provideClientHydration(withEventReplay(), withIncrementalHydration()),
              ...options.providers,
            ],
          },
          context,
        ),
      {
        document: options.document,
        url: options.url ?? '/',
      },
    );
    return {
      html,
      deferData: extractNghDeferData(html),
    };
  } finally {
    ɵsetRootDomAdapter(previousDomAdapter);
    for (const key of Object.getOwnPropertyNames(globalThis)) {
      if (!previousGlobals.has(key)) {
        Reflect.deleteProperty(globalThis, key);
      }
    }
    for (const [key, value] of previousGlobals) {
      try {
        if (Reflect.get(globalThis, key) !== value) {
          Reflect.set(globalThis, key, value);
        }
      } catch {
        // Ignore read-only globals
      }
    }
  }
}
