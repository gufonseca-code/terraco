import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService, SERVER_BAIRROS_READER } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { LANCAMENTOS } from './lancamentos.data';
import { LancamentosService, SERVER_LAUNCHES_READER } from './lancamentos.service';
import { FIREBASE_CONFIG, type FirebaseEnvironmentConfig } from './site.config';
import {
  WEBMCP_LAUNCH_CAPABILITIES,
  WEBMCP_NEIGHBORHOOD_CAPABILITIES,
  WEBMCP_TOOL_NAMES,
  WEBMCP_TOOL_REGISTRY,
  createTerracoWebMcpTools,
} from './webmcp.providers';

const UNCONFIGURED_FIREBASE: FirebaseEnvironmentConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: '',
  measurementId: '',
  metaPixelId: '',
  firestoreDatabaseId: '(default)',
  recaptchaEnterpriseSiteKey: '',
  useEmulators: false,
  emulators: {
    firestoreHost: '127.0.0.1:8080',
    storageHost: '127.0.0.1:9199',
  },
};

function createTestInjector(): Injector {
  const injector = Injector.create({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: TransferState, useFactory: () => new TransferState() },
      { provide: FIREBASE_CONFIG, useValue: UNCONFIGURED_FIREBASE },
      {
        provide: SERVER_LAUNCHES_READER,
        useValue: {
          loadList: vi.fn().mockResolvedValue(LANCAMENTOS),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) =>
              LANCAMENTOS.find((item) => item.slug === slug),
            ),
        },
      },
      {
        provide: SERVER_BAIRROS_READER,
        useValue: {
          loadList: vi.fn().mockResolvedValue(BAIRROS_BH),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) =>
              BAIRROS_BH.find((item) => item.slug === slug),
            ),
        },
      },
      {
        provide: FirebaseService,
        useFactory: () => runInInjectionContext(injector, () => new FirebaseService()),
      },
      {
        provide: LancamentosService,
        useFactory: () => runInInjectionContext(injector, () => new LancamentosService()),
      },
      {
        provide: BairrosService,
        useFactory: () => runInInjectionContext(injector, () => new BairrosService()),
      },
    ],
  });
  return injector;
}

describe('webmcp.providers', () => {
  it('exports a single typed registry matching all imperatively registered WebMCP tools', () => {
    const tools = createTerracoWebMcpTools();
    const registeredNames = tools.map((tool) => tool.name);

    expect(registeredNames).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(registeredNames).toEqual([
      ...WEBMCP_LAUNCH_CAPABILITIES,
      ...WEBMCP_NEIGHBORHOOD_CAPABILITIES,
    ]);
    expect(registeredNames).not.toContain('filter_launches');
    expect(registeredNames).not.toContain('search_launches');
  });

  it('returns matching launches from list_launches for all four active Belo Horizonte neighborhoods', async () => {
    const injector = createTestInjector();
    const listLaunchesTool = createTerracoWebMcpTools().find(
      (tool) => tool.name === WEBMCP_TOOL_NAMES.listLaunches,
    );
    if (!listLaunchesTool) {
      throw new Error('Expected list_launches tool definition');
    }

    try {
      const cases: readonly { bairro: string; expectedSlug: string }[] = [
        { bairro: 'Estoril', expectedSlug: 'prime-view' },
        { bairro: 'Santa Efigênia', expectedSlug: 'upside-square' },
        { bairro: 'Santa Efigenia', expectedSlug: 'upside-square' },
        { bairro: 'Serrano', expectedSlug: 'horizon' },
        { bairro: 'Prado', expectedSlug: 'brumadinho-165' },
      ];

      for (const { bairro, expectedSlug } of cases) {
        const raw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro }),
        );
        const parsed = JSON.parse(raw) as { slug: string; bairro: string; url: string }[];
        expect(parsed.map((item) => item.slug)).toEqual([expectedSlug]);
        expect(parsed[0]?.url).toContain(`/lancamentos/${expectedSlug}`);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });
});
