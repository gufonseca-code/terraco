import { describe, expect, it, vi } from 'vitest';
import {
  MODEL_UNIT_IN_PERSON_FORMAT_OPTION,
  NEUTRAL_IN_PERSON_FORMAT_OPTION,
  ONLINE_VISIT_ICS_LOCATION,
  ONLINE_VISIT_VENUE_HINT,
  VIDEO_CALL_FORMAT_OPTION,
  VISIT_FORMAT_OPTIONS,
  VISIT_WINDOW_OPTIONS,
  buildConciergeVisitMessage,
  buildLaunchVisitMessage,
  buildVisitIcsContent,
  buildVisitIcsFilename,
  createDefaultVisitSchedule,
  createLaunchVisitContext,
  downloadVisitIcs,
  generateUpcomingVisitDates,
  resolveVisitFormatOptions,
  resolveVisitVenueHint,
} from './visit-schedule.helpers';

describe('visit-schedule.helpers', () => {
  describe('generateUpcomingVisitDates', () => {
    it('generates 7 upcoming calendar days in America/Sao_Paulo with Portuguese labels', () => {
      // 2026-12-10 15:00 UTC -> 2026-12-10 12:00 in America/Sao_Paulo (Thursday)
      const dates = generateUpcomingVisitDates(new Date('2026-12-10T15:00:00Z'));

      expect(dates).toHaveLength(7);
      expect(dates[0]).toMatchObject({
        isoDate: '2026-12-11',
        label: 'Amanhã, Sex 11',
        year: 2026,
        month: 12,
        day: 11,
      });
      expect(dates[1]).toMatchObject({
        isoDate: '2026-12-12',
        label: 'Sáb 12',
      });
      expect(dates[2]).toMatchObject({
        isoDate: '2026-12-13',
        label: 'Dom 13',
      });
      expect(dates[6]).toMatchObject({
        isoDate: '2026-12-17',
        label: 'Qui 17',
      });
    });

    it('respects America/Sao_Paulo day boundary when UTC has already rolled over to the next day', () => {
      // 2026-12-11 02:30 UTC is still 2026-12-10 23:30 in America/Sao_Paulo
      const dates = generateUpcomingVisitDates(new Date('2026-12-11T02:30:00Z'));

      expect(dates[0]?.isoDate).toBe('2026-12-11');
      expect(dates[0]?.label).toBe('Amanhã, Sex 11');
    });

    it('handles month and year rollover cleanly', () => {
      const dates = generateUpcomingVisitDates(new Date('2026-12-29T15:00:00Z'));

      expect(dates.map((d) => d.isoDate)).toEqual([
        '2026-12-30',
        '2026-12-31',
        '2027-01-01',
        '2027-01-02',
        '2027-01-03',
        '2027-01-04',
        '2027-01-05',
      ]);
    });
  });

  describe('format resolution & venue hints', () => {
    it('defaults to neutral in-person option when launch context is absent or lacks a model unit', () => {
      expect(VISIT_FORMAT_OPTIONS[0]).toEqual(NEUTRAL_IN_PERSON_FORMAT_OPTION);
      expect(resolveVisitFormatOptions()[0]).toEqual(NEUTRAL_IN_PERSON_FORMAT_OPTION);
      expect(resolveVisitFormatOptions(null)[0]).toEqual(NEUTRAL_IN_PERSON_FORMAT_OPTION);
      expect(resolveVisitFormatOptions({ decoradoDisponivel: false })[0]).toEqual(
        NEUTRAL_IN_PERSON_FORMAT_OPTION,
      );

      const defaultSchedule = createDefaultVisitSchedule(new Date('2026-12-10T15:00:00Z'));
      expect(defaultSchedule.format).toEqual(NEUTRAL_IN_PERSON_FORMAT_OPTION);
    });

    it('returns model-unit in-person option only when decoradoDisponivel is explicitly true', () => {
      const options = resolveVisitFormatOptions({ decoradoDisponivel: true });
      expect(options[0]).toEqual(MODEL_UNIT_IN_PERSON_FORMAT_OPTION);
      expect(options[1]).toEqual(VIDEO_CALL_FORMAT_OPTION);

      const schedule = createDefaultVisitSchedule(new Date('2026-12-10T15:00:00Z'), {
        decoradoDisponivel: true,
      });
      expect(schedule.format).toEqual(MODEL_UNIT_IN_PERSON_FORMAT_OPTION);
    });

    it('builds launch visit context from Lancamento metadata including optional localPresencial', () => {
      expect(
        createLaunchVisitContext({
          endereco: 'Rua Brumadinho, 165',
          bairro: 'Prado',
          visita: { decoradoDisponivel: false },
        }),
      ).toEqual({
        decoradoDisponivel: false,
        address: 'Rua Brumadinho, 165',
        neighborhood: 'Prado',
      });

      expect(
        createLaunchVisitContext({
          endereco: 'Rua Paulo Piedade Campos, 2160',
          bairro: 'Estoril',
          visita: { decoradoDisponivel: true, localPresencial: 'Stand Estoril, 2160' },
        }),
      ).toEqual({
        decoradoDisponivel: true,
        address: 'Stand Estoril, 2160',
        neighborhood: 'Estoril',
      });

      expect(
        createLaunchVisitContext({
          endereco: 'Rua Sem Visita, 10',
          bairro: 'Centro',
        }),
      ).toEqual({
        decoradoDisponivel: false,
        address: 'Rua Sem Visita, 10',
        neighborhood: 'Centro',
      });
    });

    it('resolves format-specific venue hints for model-unit, pre-launch, concierge, and video calls', () => {
      expect(
        resolveVisitVenueHint('videochamada', {
          decoradoDisponivel: true,
          address: 'Rua Paulo Piedade Campos, 2160',
          neighborhood: 'Estoril',
        }),
      ).toBe(ONLINE_VISIT_VENUE_HINT);

      expect(
        resolveVisitVenueHint('presencial', {
          decoradoDisponivel: true,
          address: 'Rua Paulo Piedade Campos, 2160',
          neighborhood: 'Estoril',
        }),
      ).toBe('Atendimento no decorado: Rua Paulo Piedade Campos, 2160 — Estoril.');

      expect(
        resolveVisitVenueHint('presencial', {
          decoradoDisponivel: false,
          address: 'Rua Brumadinho, 165, esquina com Rua Chapecó',
          neighborhood: 'Prado',
        }),
      ).toBe(
        'Atendimento presencial agendado: Rua Brumadinho, 165, esquina com Rua Chapecó — Prado.',
      );

      expect(resolveVisitVenueHint('presencial', null)).toContain(
        'Atendimento presencial em Belo Horizonte',
      );
      expect(resolveVisitVenueHint('presencial', null)).toContain('por e-mail');
      expect(ONLINE_VISIT_VENUE_HINT).toContain('WhatsApp ou por e-mail');
    });
  });

  describe('message builders', () => {
    const dates = generateUpcomingVisitDates(new Date('2026-12-10T15:00:00Z'));
    const modelUnitMorning = {
      format: MODEL_UNIT_IN_PERSON_FORMAT_OPTION,
      date: dates[1]!,
      window: VISIT_WINDOW_OPTIONS[0],
    };
    const neutralInPersonMorning = {
      format: NEUTRAL_IN_PERSON_FORMAT_OPTION,
      date: dates[0]!,
      window: VISIT_WINDOW_OPTIONS[0],
    };
    const videoAfternoon = {
      format: VIDEO_CALL_FORMAT_OPTION,
      date: dates[0]!,
      window: VISIT_WINDOW_OPTIONS[1]!,
    };

    it('formats launch visit message with model-unit copy when launch has decorado', () => {
      const message = buildLaunchVisitMessage(
        { nome: 'Prime View', bairro: 'Estoril' },
        modelUnitMorning,
      );

      expect(message).toBe(
        'Oi! Quero agendar uma visita presencial no decorado do Prime View (Estoril) para Sáb 12, no período da manhã (09h–12h).',
      );
    });

    it('formats pre-launch visit message without model-unit claims', () => {
      const message = buildLaunchVisitMessage(
        { nome: 'Brumadinho 165', bairro: 'Prado' },
        neutralInPersonMorning,
      );

      expect(message).toBe(
        'Oi! Quero agendar uma visita presencial do Brumadinho 165 (Prado) para Amanhã, Sex 11, no período da manhã (09h–12h).',
      );
      expect(message).not.toContain('decorado');
    });

    it('formats launch visit message with floor plan title, area, format, date, and window', () => {
      const message = buildLaunchVisitMessage(
        { nome: 'Prime View', bairro: 'Estoril' },
        videoAfternoon,
        { titulo: '2 quartos com suíte', metragem: '64 m²', unidades: '24 unidades' },
      );

      expect(message).toContain('agendar uma visita para conhecer a planta 2 quartos com suíte');
      expect(message).toContain('64 m²');
      expect(message).toContain('Prime View (Estoril)');
      expect(message).toContain('por videochamada');
      expect(message).toContain('Amanhã, Sex 11');
      expect(message).toContain('da tarde (14h–17h)');
    });

    it('formats homepage concierge visit message without claiming a decorated model unit', () => {
      const inPersonMessage = buildConciergeVisitMessage(neutralInPersonMorning);
      expect(inPersonMessage).toBe(
        'Olá! Gostaria de agendar uma visita presencial em um lançamento do Terraço em BH para Amanhã, Sex 11, no período da manhã (09h–12h).',
      );
      expect(inPersonMessage).not.toContain('no decorado');

      const videoMessage = buildConciergeVisitMessage(videoAfternoon);
      expect(videoMessage).toBe(
        'Olá! Gostaria de agendar uma visita por videochamada em um lançamento do Terraço em BH para Amanhã, Sex 11, no período da tarde (14h–17h).',
      );
    });
  });

  describe('RFC 5545 ICS serialization & download', () => {
    const dates = generateUpcomingVisitDates(new Date('2026-12-10T15:00:00Z'));
    const schedule = {
      format: MODEL_UNIT_IN_PERSON_FORMAT_OPTION,
      date: dates[1]!,
      window: VISIT_WINDOW_OPTIONS[0],
    };
    const videoSchedule = {
      format: VIDEO_CALL_FORMAT_OPTION,
      date: dates[1]!,
      window: VISIT_WINDOW_OPTIONS[1]!,
    };

    it('serializes a valid RFC 5545 VCALENDAR with launch title, address, date, time window, and format', () => {
      const ics = buildVisitIcsContent({
        launchName: 'Prime View',
        slug: 'prime-view',
        neighborhood: 'Estoril',
        address: 'Rua Paul Bouthilier, 200 - Estoril, Belo Horizonte',
        schedule,
        createdAt: new Date('2026-12-10T15:00:00Z'),
      });

      expect(ics).toContain('\r\n');
      expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
      expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
      expect(ics).toContain('VERSION:2.0\r\n');
      expect(ics).toContain('DTSTAMP:20261210T150000Z\r\n');
      expect(ics).toContain('DTSTART;TZID=America/Sao_Paulo:20261212T090000\r\n');
      expect(ics).toContain('DTEND;TZID=America/Sao_Paulo:20261212T120000\r\n');

      // Unfold RFC 5545 lines to inspect full escaped property values
      const unfolded = ics.replace(/\r\n /g, '');
      expect(unfolded).toContain('SUMMARY:Visita presencial no decorado — Prime View');
      expect(unfolded).toContain('LOCATION:Rua Paul Bouthilier\\, 200 - Estoril\\, Belo Horizonte');
      expect(unfolded).toContain('Formato: Presencial no decorado');
      expect(unfolded).toContain('Período: Manhã (09h–12h)');
    });

    it('omits street address and writes an online meeting location for videochamada ICS exports', () => {
      const streetAddress = 'Rua Brumadinho, 165, esquina com Rua Chapecó';
      const ics = buildVisitIcsContent({
        launchName: 'Brumadinho 165',
        slug: 'brumadinho-165',
        neighborhood: 'Prado',
        address: streetAddress,
        schedule: videoSchedule,
        createdAt: new Date('2026-12-10T15:00:00Z'),
      });

      const unfolded = ics.replace(/\r\n /g, '');
      expect(unfolded).toContain('SUMMARY:Visita por videochamada — Brumadinho 165');
      expect(unfolded).toContain(`LOCATION:${ONLINE_VISIT_ICS_LOCATION}`);
      expect(unfolded).toContain(`Local: ${ONLINE_VISIT_ICS_LOCATION}`);
      expect(unfolded).not.toContain('Rua Brumadinho');
      expect(unfolded).not.toContain('Chapecó');
      expect(unfolded).not.toContain('Endereço:');
    });

    it('omits LOCATION when address is not provided for in-person visits', () => {
      const ics = buildVisitIcsContent({
        launchName: 'Lançamento Terraço em BH',
        slug: 'terraco-bh',
        schedule: {
          format: NEUTRAL_IN_PERSON_FORMAT_OPTION,
          date: dates[1]!,
          window: VISIT_WINDOW_OPTIONS[0],
        },
        createdAt: new Date('2026-12-10T15:00:00Z'),
      });

      const unfolded = ics.replace(/\r\n /g, '');
      expect(unfolded).toContain('SUMMARY:Visita presencial — Lançamento Terraço em BH');
      expect(unfolded).not.toContain('LOCATION:');
      expect(unfolded).not.toContain('decorado');
    });

    it('builds clean ASCII filenames', () => {
      expect(buildVisitIcsFilename('Prime View — Estoril', '2026-12-12')).toBe(
        'visita-prime-view-estoril-2026-12-12.ics',
      );
    });

    it('returns false safely when document is unavailable (SSR)', () => {
      expect(
        downloadVisitIcs(
          {
            launchName: 'Prime View',
            schedule,
          },
          null,
        ),
      ).toBe(false);
    });

    it('triggers browser download via Blob and URL.createObjectURL and revokes URL', () => {
      const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:visit-ics');
      const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
      const clickSpy = vi.fn();
      const removeSpy = vi.fn();
      const fakeAnchor = {
        href: '',
        download: '',
        rel: '',
        style: { display: '' },
        click: clickSpy,
        remove: removeSpy,
      } as unknown as HTMLAnchorElement;

      const fakeDoc = {
        createElement: vi.fn(() => fakeAnchor),
        body: { appendChild: vi.fn() },
      } as unknown as Document;

      try {
        const result = downloadVisitIcs(
          {
            launchName: 'Prime View',
            slug: 'prime-view',
            address: 'Rua X, 100',
            schedule,
          },
          fakeDoc,
        );

        expect(result).toBe(true);
        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(fakeAnchor.download).toBe('visita-prime-view-2026-12-12.ics');
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(removeSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:visit-ics');
      } finally {
        createObjectURL.mockRestore();
        revokeObjectURL.mockRestore();
      }
    });
  });
});
