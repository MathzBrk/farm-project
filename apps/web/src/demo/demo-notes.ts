import { ANIMAL, type PERSON } from './demo-ids';

/** Animal (null for the farm), who wrote it, how many days ago, and what. */
export const NOTES: readonly (readonly [string | null, keyof typeof PERSON, number, string])[] = [
  [ANIMAL.estrela, 'cida', 1, 'Estrela separada no piquete perto de casa até parir.'],
  [null, 'zeCarlos', 2, 'Arrumei a cerca do pasto de baixo. Faltou trocar dois mourões.'],
  [
    ANIMAL.jandaia,
    'luana',
    4,
    'Jandaia mancando da pata de trás. Passei pomada e dei o remédio pra dor.',
  ],
  [ANIMAL.pintada, 'zeCarlos', 9, 'Pintada tomou a vacina de brucelose.'],
  [ANIMAL.pingo, 'luana', 9, 'Pingo está mamando bem e já come um pouco de ração.'],
  [
    ANIMAL.mimosa,
    'cida',
    16,
    'Mimosa com o úbere um pouco inchado. O veterinário passou remédio por 3 dias.',
  ],
  [null, 'cida', 21, 'Choveu forte a noite toda. O açude encheu.'],
  [ANIMAL.lua, 'zeCarlos', 33, 'Lua já está no tamanho de inseminar. Esperar o próximo cio.'],
  [ANIMAL.princesa, 'cida', 60, 'Princesa perdeu a cria. O veterinário pediu para descansar.'],
  [null, 'zeCarlos', 75, 'Dei vermífugo em todo o rebanho.'],
  [ANIMAL.boneca, 'luana', 90, 'Boneca está brava. Cuidado na hora de tirar leite.'],
];
