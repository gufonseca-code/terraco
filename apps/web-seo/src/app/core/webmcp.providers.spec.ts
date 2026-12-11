import { Injector, runInInjectionContext } from '@angular/core';
import {
  LANCAMENTOS,
  QUICK_NEIGHBORHOODS,
  buildListLaunchesBairroDescription,
  buildSearchLaunchesParamDescription,
} from './lancamentos.data';
import { LancamentosService } from './lancamentos.service';
import { createTerracoWebMcpTools } from './webmcp.providers';

describe('webmcp.providers', () => {
  it('returns Prime View, Upside Square, and Horizon from list_launches for canonical 1 quarto query', async () => {
    const injector = Injector.create({
      providers: [
        {
          provide: LancamentosService,
          useValue: {
            loadLancamentos: async () => LANCAMENTOS,
          },
        },
      ],
    });
    const [listLaunchesTool] = createTerracoWebMcpTools();

    const raw = await runInInjectionContext(injector, () =>
      listLaunchesTool.execute({ query: '1 quarto' }),
    );
    const parsed = JSON.parse(raw) as { slug: string }[];
    expect(parsed.map((item) => item.slug)).toEqual(['prime-view', 'upside-square', 'horizon']);
  });

  it('derives list_launches bairro description from QUICK_NEIGHBORHOODS without dead examples', () => {
    const [listLaunchesTool] = createTerracoWebMcpTools();
    const bairroDescription = listLaunchesTool.inputSchema.properties.bairro.description;
    const searchParamDescription = buildSearchLaunchesParamDescription();

    expect(bairroDescription).toBe(buildListLaunchesBairroDescription());
    for (const neighborhood of QUICK_NEIGHBORHOODS) {
      expect(bairroDescription).toContain(`"${neighborhood}"`);
      expect(searchParamDescription).toContain(neighborhood);
    }
    expect(bairroDescription).not.toContain('Buritis');
    expect(searchParamDescription).not.toContain('Buritis');
  });
});
