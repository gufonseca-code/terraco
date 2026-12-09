export interface LaunchJourneyFaqItem {
  readonly question: string;
  readonly answer: string;
}

export const LAUNCH_JOURNEY_FAQS: readonly LaunchJourneyFaqItem[] = [
  {
    question: 'O que acontece depois que eu chamo no WhatsApp?',
    answer:
      'Você fala direto com o corretor, recebe a tabela atualizada e as condições do lançamento e tira suas dúvidas por ali mesmo, sem ligação e sem formulário. Se quiser visitar, a visita é agendada com o corretor responsável pelo produto.',
  },
  {
    question: 'Quanto é a entrada?',
    answer:
      'Depende do lançamento. O simulador de cada página mostra o sinal e as parcelas com os valores atuais.',
  },
  {
    question: 'Quais custos existem além do preço?',
    answer:
      'Além do preço, existem custos como ITBI, registro em cartório e condomínio, que variam por lançamento. Os valores e as condições estão na tabela atualizada e no simulador de cada página.',
  },
  {
    question: 'A visita tem algum compromisso?',
    answer: 'Não. A visita é sem compromisso. Você só agenda se quiser conhecer o empreendimento.',
  },
  {
    question: 'Preciso fazer cadastro?',
    answer: 'Não. Não pedimos cadastro nem formulário. A conversa é direta no WhatsApp.',
  },
];
