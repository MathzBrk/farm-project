import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { createTypeScriptImportResolver } from 'eslint-import-resolver-typescript';
import { createNodeResolver } from 'eslint-plugin-import-x';

/**
 * Architecture fitness functions (ARCH-01..07, ARCH-11, ARCH-15). Each builder is the single
 * owner, for its files, of the rules it sets: in flat config a later object that sets
 * the same rule replaces the earlier options, so app configs call only their builder.
 */

const DOCS = {
  domain: '.claude/rules/domain.md',
  backend: '.claude/rules/backend-architecture.md',
  database: '.claude/rules/database.md',
  web: '.claude/rules/web.md',
};

const msg = (id, text, doc) => `[${id}] ${text}. See ${doc}`;

const DOMAIN_FILES = ['packages/domain/src/**/*.{ts,tsx}'];
const DOMAIN_TESTS = ['packages/domain/src/**/*.test.ts'];

const DOMAIN_GLOBALS = [
  // Also closes the way around the `Date` and `Math.random` selectors below.
  'globalThis',
  'process',
  'fetch',
  'console',
  'window',
  'document',
  'localStorage',
  'setTimeout',
  'setInterval',
  'crypto',
  'performance',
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
    pure("CallExpression[callee.name='Date']", 'the current date is an input, not `Date()`'),
    pure(
      "CallExpression[callee.object.name='Math'][callee.property.name='random']",
      'randomness and ids are inputs, not `Math.random()`',
    ),
    {
      selector: 'ImportExpression, TSImportType',
      message: msg(
        'ARCH-01',
        'The domain imports only its own files, at the top of the file: no import()',
        DOCS.domain,
      ),
    },
  ];
}

/** Bans every import that is neither relative nor one of the `allowed` packages. */
const domainImportBan = (allowed = []) => [
  'error',
  {
    patterns: [
      {
        regex: `^(?!${['\\.{1,2}/', ...allowed.map((name) => `${name}$`)].join('|')})`,
        message: msg(
          'ARCH-01',
          'The domain imports only its own files: no npm, node: or workspace packages',
          DOCS.domain,
        ),
      },
    ],
  },
];

/** ARCH-01 and ARCH-02 for `packages/domain`, in the root eslint.config.js. */
export function domainConfig({ root }) {
  return [
    {
      files: DOMAIN_FILES,
      rules: {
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
        // Plain types, as in the API: an interface is only a port, and the domain has none.
        '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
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
    {
      files: DOMAIN_FILES,
      ignores: DOMAIN_TESTS,
      rules: { 'family-herd/no-restricted-imports': domainImportBan() },
    },
    {
      // Tests sit next to the code and never ship to the phone.
      files: DOMAIN_TESTS,
      rules: { 'family-herd/no-restricted-imports': domainImportBan(['vitest']) },
    },
  ];
}

// --- API (apps/api) -------------------------------------------------------------------

const API = {
  src: 'src/**/*.{ts,tsx}',
  application: 'src/modules/*/application/**',
  http: 'src/modules/*/http/**',
  infrastructure: 'src/modules/*/infrastructure/**',
  ports: 'src/modules/*/application/ports/**',
  useCases: 'src/modules/*/application/use-cases/*.ts',
  database: 'src/platform/database.ts',
};

const importBan = (names, id, text, doc) => ({
  group: names,
  message: msg(id, text, doc),
});

const PG = ['pg', 'pg/*'];
const DRIVERS = [...PG, '@aws-sdk/*'];

/** ARCH-05 fragments, composed into each app's builder (never a separate config object). */
function appIsolation(other, doc) {
  const text = `The ${other === 'api' ? 'web app' : 'API'} must not import apps/${other}; share code through @family-herd/domain or @family-herd/contracts`;
  return {
    ban: importBan([`@family-herd/${other}`, `@family-herd/${other}/*`], 'ARCH-05', text, doc),
    zone: { target: './src/**/*', from: `../${other}`, message: msg('ARCH-05', text, doc) },
  };
}

function apiImportGroups() {
  const web = appIsolation('web', DOCS.backend).ban;
  const drivers = importBan(
    DRIVERS,
    'ARCH-03',
    'Only platform/database.ts imports pg, and only infrastructure adapters import @aws-sdk',
    DOCS.backend,
  );
  const pg = importBan(
    PG,
    'ARCH-03',
    'Only platform/database.ts imports pg; use cases query through Database',
    DOCS.backend,
  );
  const http = importBan(
    ['express'],
    'ARCH-03',
    'A use case does not know about HTTP; routers in http/ do',
    DOCS.backend,
  );
  return [
    { files: [API.application], patterns: [drivers, http, web] },
    { files: [API.http], patterns: [drivers, web] },
    { files: [API.infrastructure], patterns: [pg, web] },
    { files: [API.database], patterns: [web] },
    {
      files: [API.src],
      ignores: [API.application, API.http, API.infrastructure, API.database],
      patterns: [drivers, web],
    },
  ];
}

function apiZones() {
  const layer = (target, from, text) => ({
    target: `./src/modules/*/${target}/**/*`,
    from: `./src/modules/*/${from}/**/*`,
    message: msg('ARCH-03', text, DOCS.backend),
  });
  return [
    layer(
      'application',
      'infrastructure',
      'application must not import infrastructure; depend on a port',
    ),
    layer('application', 'http', 'application must not import http'),
    layer('http', 'infrastructure', 'http must not import infrastructure; call a use case'),
    {
      target: './src/modules/*/http/**/*',
      from: ['./src/platform/database.ts', './src/platform/request-database.ts'],
      message: msg('ARCH-03', 'http must not use the database; call a use case', DOCS.backend),
    },
  ];
}

/** ARCH-04: one zone per module found in src/modules; none when there are no modules. */
function moduleZones(root) {
  const dir = join(root, 'src', 'modules');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => ({
      target: [`./src/modules/!(${name})/**/*`, './src/*', './src/!(modules)/**/*'],
      from: `./src/modules/${name}`,
      except: [`./${name}.module.ts`],
      message: msg(
        'ARCH-04',
        `Import module ${name} only through modules/${name}/${name}.module.ts`,
        DOCS.backend,
      ),
    }));
}

function apiSyntax({ ports }) {
  const abstractClass = {
    selector: 'ClassDeclaration[abstract=true]',
    message: msg(
      'ARCH-07',
      'No abstract or base classes; compose plain functions instead',
      DOCS.backend,
    ),
  };
  const iface = {
    selector: 'TSInterfaceDeclaration',
    message: msg(
      'ARCH-07',
      'Interfaces are only ports in application/ports; use a type alias for data',
      DOCS.backend,
    ),
  };
  // Error subclasses (HttpError) are how platform/errors.ts maps failures to HTTP.
  const baseClass = {
    selector: 'ClassDeclaration[superClass]:not([superClass.name=/Error$/])',
    message: msg(
      'ARCH-07',
      'No base classes: extend only Error; compose plain functions instead',
      DOCS.backend,
    ),
  };
  const repository = {
    selector: ':matches(ClassDeclaration, TSInterfaceDeclaration)[id.name=/Repository$/]',
    message: msg('ARCH-07', 'No repositories: a use case queries the Database', DOCS.backend),
  };
  const hashName = {
    selector: ':matches(PropertyDefinition, MethodDefinition) > PrivateIdentifier.key',
    message: `Use the private keyword instead of a # name. See ${DOCS.backend}`,
  };
  const outsideTransaction = {
    selector:
      "CallExpression[callee.property.name='transaction'] > :function Identifier[name='database']",
    message: `Inside a transaction use tx: database would write outside it. See ${DOCS.database}`,
  };
  const everywhere = [abstractClass, baseClass, repository, hashName, outsideTransaction];
  return ports ? everywhere : [...everywhere, iface];
}

/**
 * ARCH-03 to ARCH-07, ARCH-11 and ARCH-15 for apps/api; the single owner there of no-restricted-paths,
 * no-restricted-imports and no-restricted-syntax. `root` is the apps/api directory.
 */
export function apiConfig({ root }) {
  return [
    {
      files: [API.src],
      rules: {
        'family-herd/no-restricted-paths': [
          'error',
          {
            basePath: root,
            zones: [...apiZones(), ...moduleZones(root), appIsolation('web', DOCS.backend).zone],
          },
        ],
      },
    },
    ...apiImportGroups().map(({ patterns, ...glob }) => ({
      ...glob,
      rules: { 'family-herd/no-restricted-imports': ['error', { patterns }] },
    })),
    {
      files: [API.src],
      rules: {
        'family-herd/sql-parameters': 'error',
        // Tables that are legitimately not farm-scoped, each with the reason.
        'family-herd/sql-farm-scope': [
          'error',
          {
            allowTables: [
              // The farm itself: its id is the farm_id of every other table.
              'farms',
              // A person may belong to several farms; memberships ties a user to a farm.
              'users',
            ],
          },
        ],
      },
    },
    {
      // Tests sit next to the use case they cover.
      files: [API.useCases],
      ignores: ['**/*.test.ts'],
      rules: { 'family-herd/use-case-shape': 'error' },
    },
    {
      files: [API.ports],
      rules: { 'no-restricted-syntax': ['error', ...apiSyntax({ ports: true })] },
    },
    {
      files: [API.src],
      ignores: [API.ports],
      rules: {
        'no-restricted-syntax': ['error', ...apiSyntax({ ports: false })],
        '@typescript-eslint/consistent-type-definitions': ['error', 'type'],
      },
    },
  ];
}

// --- Web (apps/web) -------------------------------------------------------------------

const WEB = {
  src: 'src/**/*.{ts,tsx}',
  env: 'src/lib/env.ts',
  tests: 'src/**/*.test.{ts,tsx}',
};

function webSyntax(errorCodes) {
  const env = {
    selector: "MemberExpression[object.type='MetaProperty'][property.name='env']",
    message: `Read environment variables through src/lib/env.ts. See ${DOCS.web}`,
  };
  // A hand-typed code compiles even after the API renames it; ErrorCode does not.
  const errorCode = {
    selector: `Literal[value=/^(${errorCodes.join('|')})$/]`,
    message: `Use ErrorCode from @family-herd/contracts/errors instead of the string literal. See ${DOCS.web}`,
  };
  return [
    { files: [WEB.env], entries: [errorCode] },
    { files: [WEB.tests], entries: [env] },
    { files: [WEB.src], ignores: [WEB.env, WEB.tests], entries: [env, errorCode] },
  ];
}

/**
 * ARCH-05 plus the env and error-code restrictions for apps/web; the single owner there
 * of no-restricted-paths, no-restricted-imports and no-restricted-syntax.
 */
export function webConfig({ root, errorCodes }) {
  const isolation = appIsolation('api', DOCS.web);
  // The `@/` alias lives in this file; without its path, linting from the root cannot find it.
  const project = join(root, 'tsconfig.app.json');
  return [
    {
      settings: {
        'import-x/resolver-next': [
          createTypeScriptImportResolver({ project }),
          createNodeResolver(),
        ],
      },
    },
    {
      files: [WEB.src],
      rules: {
        'family-herd/no-restricted-paths': ['error', { basePath: root, zones: [isolation.zone] }],
        'family-herd/no-restricted-imports': ['error', { patterns: [isolation.ban] }],
      },
    },
    ...webSyntax(errorCodes).map(({ entries, ...glob }) => ({
      ...glob,
      rules: { 'no-restricted-syntax': ['error', ...entries] },
    })),
  ];
}
