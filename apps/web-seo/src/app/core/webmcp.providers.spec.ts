import { Injector, PLATFORM_ID, TransferState, runInInjectionContext } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { BAIRROS_BH } from './bairros.data';
import { BairrosService } from './bairros.service';
import { FirebaseService } from './firebase.service';
import { type Lancamento, LANCAMENTOS, filterLancamentos } from './lancamentos.data';
import { LancamentosService, SERVER_LAUNCHES_READER } from './lancamentos.service';
import { FIREBASE_CONFIG, type FirebaseEnvironmentConfig } from './site.config';
import {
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

function createTestInjector(launches: readonly Lancamento[] = LANCAMENTOS): Injector {
  const injector = Injector.create({
    providers: [
      { provide: PLATFORM_ID, useValue: 'server' },
      { provide: TransferState, useFactory: () => new TransferState() },
      { provide: FIREBASE_CONFIG, useValue: UNCONFIGURED_FIREBASE },
      {
        provide: SERVER_LAUNCHES_READER,
        useValue: {
          loadList: vi.fn().mockResolvedValue([...launches]),
          loadBySlug: vi
            .fn()
            .mockImplementation(async (slug: string) =>
              launches.find((item) => item.slug === slug),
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
        useValue: {
          loadBairros: vi.fn().mockResolvedValue([...BAIRROS_BH]),
        },
      },
    ],
  });
  return injector;
}

describe('webmcp.providers', () => {
  it('exports a typed registry matching all imperatively registered WebMCP tools', () => {
    const tools = createTerracoWebMcpTools();
    const registeredNames = tools.map((tool) => tool.name);

    expect(registeredNames).toEqual([...WEBMCP_TOOL_REGISTRY]);
    expect(registeredNames).toContain(WEBMCP_TOOL_NAMES.listLaunches);
    expect(registeredNames).not.toContain('search_launches');
    expect(tools.every((tool) => tool.annotations.readOnlyHint === true)).toBe(true);
  });

  it('returns matching launches from list_launches for active neighborhoods and hyphenated slugs', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool, , listNeighborhoodsTool] = createTerracoWebMcpTools();

    try {
      const neighborhoodsRaw = await runInInjectionContext(injector, () =>
        listNeighborhoodsTool.execute(),
      );
      const neighborhoods = JSON.parse(neighborhoodsRaw) as {
        slug: string;
        nome: string;
      }[];

      for (const neighborhood of neighborhoods) {
        const bySlugRaw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro: neighborhood.slug }),
        );
        const byNameRaw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ bairro: neighborhood.nome }),
        );
        expect(JSON.parse(bySlugRaw)).toEqual(JSON.parse(byNameRaw));
      }

      const santaRaw = await runInInjectionContext(injector, () =>
        listLaunchesTool.execute({ bairro: 'santa-efigenia' }),
      );
      const santa = JSON.parse(santaRaw) as { slug: string }[];
      expect(santa.map((item) => item.slug)).toEqual(['upside-square']);
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('returns matching launches for natural-language and comparison queries', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    try {
      const cases: readonly { query: string; expectedSlugs: readonly string[] }[] = [
        { query: '2 quartos Estoril', expectedSlugs: ['prime-view'] },
        {
          query: 'Buscar apartamentos de 2 quartos na planta no Estoril em BH',
          expectedSlugs: ['prime-view'],
        },
        {
          query: 'Detalhes de metragem, plantas e vagas do Prime View',
          expectedSlugs: ['prime-view'],
        },
        {
          query: 'Comparar lançamentos imobiliários em Santa Efigênia e Serrano',
          expectedSlugs: ['upside-square', 'horizon'],
        },
      ];

      for (const { query, expectedSlugs } of cases) {
        const raw = await runInInjectionContext(injector, () =>
          listLaunchesTool.execute({ query }),
        );
        const parsed = JSON.parse(raw) as { slug: string }[];
        expect(parsed.map((item) => item.slug)).toEqual(expectedSlugs);
      }
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });

  it('exposes full catalog filter and sort parameters on list_launches schema and forwards them to filterLancamentos', async () => {
    const injector = createTestInjector();
    const [listLaunchesTool] = createTerracoWebMcpTools();

    expect(listLaunchesTool.inputSchema.additionalProperties).toBe(false);
    expect(Object.keys(listLaunchesTool.inputSchema.properties).sort()).toEqual([
      'bairro',
      'deliveryYear',
      'maxPrice',
      'minArea',
      'objetivo',
      'parking',
      'query',
      'sortBy',
      'tipologia',
    ]);

    try {
      const raw = await runInInjectionContext(injector, () =>
        listLaunchesTool.execute({
          tipologia: '2 quartos',
          maxPrice: 600_000,
          minArea: 45,
          parking: 'com-vaga',
          deliveryYear: 2029,
          sortBy: 'menor-preco',
        }),
      );
      const parsed = JSON.parse(raw) as { slug: string }[];
      const expected = filterLancamentos('', 'Todos', LANCAMENTOS, '2 quartos', null, '', {
        maxPrice: 600_000,
        minArea: 45,
        parking: 'com-vaga',
        deliveryYear: 2029,
        sortBy: 'menor-preco',
      });
      expect(parsed.map((item) => item.slug)).toEqual(expected.map((item) => item.slug));
    } finally {
      (injector as { destroy?: () => void }).destroy?.();
    }
  });
});
