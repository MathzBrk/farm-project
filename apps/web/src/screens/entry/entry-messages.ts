import type { SignInProblem } from '@/phone/phone';

/** Why the person did not enter, and what to do about it. */
export function entryMessage(problem: SignInProblem, isLink: boolean): string {
  switch (problem.reason) {
    case 'unauthenticated':
      return isLink
        ? 'Este link já foi usado ou venceu. Digite o código do convite ou peça um novo.'
        : 'Esse código não funcionou. Confira as letras e os números, ou peça um novo.';
    case 'send-first':
      return `Este celular ainda tem ${recordCount(problem.count)} para enviar. Envie primeiro, em Ajustes. Depois, ${isLink ? 'abra o link do convite de novo' : 'digite o código aqui de novo'}.`;
    case 'someone-else':
      return `Este celular ainda tem ${recordCount(problem.count)} de ${problem.owner} para enviar. ${problem.owner} precisa entrar e enviar primeiro. Depois, use o código do seu convite.`;
    case 'not-saved':
      return `Não deu para salvar neste celular. ${isLink ? 'Digite o código do convite.' : 'Peça um código novo e tente de novo.'}`;
    default:
      return MESSAGES[problem.reason];
  }
}

const recordCount = (count: number) => (count === 1 ? '1 registro' : `${String(count)} registros`);

const MESSAGES = {
  unreachable: 'Para entrar, o celular precisa de internet. Tente de novo quando tiver.',
  'too-many-attempts': 'Foram muitas tentativas. Espere 15 minutos e tente de novo.',
  failed: 'Não deu para entrar agora. Espere um pouco e tente de novo.',
};
