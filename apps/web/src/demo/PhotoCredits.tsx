import { SOURCE } from './photo-sources';

const LICENSES = [
  { name: 'CC BY 3.0', address: 'https://creativecommons.org/licenses/by/3.0/deed.pt-br' },
  { name: 'CC BY-SA 4.0', address: 'https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br' },
] as const;

/** Some licenses ask for the name of the author, the license and what was changed. */
export function PhotoCredits() {
  return (
    <details className="text-md text-muted-foreground">
      <summary className="flex min-h-12 cursor-pointer items-center underline underline-offset-3">
        De quem são as fotos
      </summary>
      <p className="pb-2">Todas vieram do Wikimedia Commons e foram recortadas.</p>
      <ul>
        {Object.values(SOURCE).map(({ page, author, license }) => (
          <li key={page}>
            <a href={page} className="flex min-h-12 items-center underline underline-offset-3">
              {author} ({license})
            </a>
          </li>
        ))}
      </ul>
      {LICENSES.map(({ name, address }) => (
        <a
          key={name}
          href={address}
          className="flex min-h-12 items-center underline underline-offset-3"
        >
          O que a licença {name} permite
        </a>
      ))}
    </details>
  );
}
