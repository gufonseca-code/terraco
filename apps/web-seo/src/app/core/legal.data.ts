export type LegalDocumentKind = 'privacidade' | 'termos';

export interface LegalRevisionMetadata {
  readonly path: `/${LegalDocumentKind}`;
  readonly lastMod: string;
  readonly updatedLabel: string;
}

export const LEGAL_REVISIONS: Readonly<Record<LegalDocumentKind, LegalRevisionMetadata>> = {
  privacidade: {
    path: '/privacidade',
    lastMod: '2026-12-01',
    updatedLabel: 'Atualizada em dezembro de 2026',
  },
  termos: {
    path: '/termos',
    lastMod: '2026-11-01',
    updatedLabel: 'Atualizado em novembro de 2026',
  },
};

export const LEGAL_LAST_MOD_BY_PATH: Readonly<Record<string, string>> = {
  [LEGAL_REVISIONS.privacidade.path]: LEGAL_REVISIONS.privacidade.lastMod,
  [LEGAL_REVISIONS.termos.path]: LEGAL_REVISIONS.termos.lastMod,
};
