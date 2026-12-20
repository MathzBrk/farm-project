/**
 * Architecture fitness functions (ARCH-01..07, ARCH-11). Each builder is the single
 * owner, for its files, of the rules it sets: in flat config a later object that sets
 * the same rule replaces the earlier options, so app configs call only their builder.
 */

const DOCS = {
  domain: '.claude/rules/domain.md',
};

const msg = (id, text, doc) => `[${id}] ${text}. See ${doc}`;

const DOMAIN_FILES = ['packages/domain/src/**/*.{ts,tsx}'];

const DOMAIN_GLOBALS = [
  'process',
  'fetch',
  'console',
  'window',
  'document',
  'localStorage',
  'setTimeout',
  'setInterval',
];

function domainSyntax() {
  const pure = (selector, what) => ({
    selector,
    message: msg('ARCH-02', `The domain is pure: ${what}`, DOCS.domain),
  });
  return [
    pure('ClassDeclaration, ClassExpression', 'use types and functions, not classes'),
    pure('ThisExpression', 'no `this`; pass values as arguments'),
    pure('ThrowStatement', 'return a Result instead of throwing'),
    pure(
      "NewExpression[callee.name='Date'][arguments.length=0]",
      'the current date is an input, not `new Date()`',
    ),
    pure(
      "CallExpression[callee.object.name='Date'][callee.property.name='now']",
      'the current time is an input, not `Date.now()`',
    ),
    pure(
      "CallExpression[callee.object.name='Math'][callee.property.name='random']",
      'randomness and ids are inputs, not `Math.random()`',
    ),
  ];
}

/** ARCH-01 and ARCH-02 for `packages/domain`, in the root eslint.config.js. */
export function domainConfig({ root }) {
  return [
    {
      files: DOMAIN_FILES,
      rules: {
        'family-herd/no-restricted-imports': [
          'error',
          {
            patterns: [
              {
                regex: '^(?!\\.{1,2}/)',
                message: msg(
                  'ARCH-01',
                  'The domain imports only its own files: no npm, node: or workspace packages',
                  DOCS.domain,
                ),
              },
            ],
          },
        ],
        'family-herd/no-restricted-paths': [
          'error',
          {
            basePath: root,
            zones: [
              {
                target: './packages/domain/src/**/*',
                from: ['./apps/**/*', './packages/!(domain)/**/*', './scripts/**/*'],
                message: msg(
                  'ARCH-01',
                  'A relative import must stay inside packages/domain',
                  DOCS.domain,
                ),
              },
            ],
          },
        ],
        'no-restricted-syntax': ['error', ...domainSyntax()],
        'family-herd/no-restricted-globals': [
          'error',
          {
            checkGlobalObject: true,
            globals: DOMAIN_GLOBALS.map((name) => ({
              name,
              message: msg(
                'ARCH-02',
                `The domain has no IO or runtime globals (${name})`,
                DOCS.domain,
              ),
            })),
          },
        ],
      },
    },
  ];
}
