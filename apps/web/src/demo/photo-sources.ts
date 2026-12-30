/** Where a photo comes from. Everything here allows reuse; some licenses ask for the author's name. */
export interface PhotoSource {
  readonly author: string;
  readonly license: 'Domínio público' | 'CC BY 3.0' | 'CC BY-SA 4.0';
  /** Its page in Wikimedia Commons. */
  readonly page: string;
}

const commons = (file: string) => `https://commons.wikimedia.org/wiki/File:${file}`;

export const SOURCE = {
  halfBlood: {
    author: 'teliocampos',
    license: 'Domínio público',
    page: commons('Meio-sangue.jpg'),
  },
  fiveEighths: {
    author: 'teliocampos',
    license: 'Domínio público',
    page: commons('Cinco_Oitavos.jpg'),
  },
  spottedCalf: {
    author: 'Eduardo P',
    license: 'Domínio público',
    page: commons('Bezerro_em_Andrelândia.jpg'),
  },
  brownCalf: {
    author: 'Andrevruas',
    license: 'CC BY 3.0',
    page: commons('Bezerro.JPG'),
  },
  motherAndCalf: {
    author: 'Jrfurlan13',
    license: 'CC BY-SA 4.0',
    page: commons('Mãe_e_Filha.jpg'),
  },
  grazing: {
    author: 'Fernando Gabriel de Melo Domingo',
    license: 'CC BY-SA 4.0',
    page: commons('Bezerros_Girolando_Pastando.jpg'),
  },
  gyrHerd: {
    author: 'Scott Bauer, USDA ARS',
    license: 'Domínio público',
    page: commons('Brazilian_Gyr_Cattle.jpg'),
  },
} as const satisfies Record<string, PhotoSource>;
