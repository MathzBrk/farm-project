import type { Plugin, UserConfig } from '@commitlint/types';

// AI attribution is not allowed in this repo. The built-in `trailer-exists` rule is
// case-sensitive and only sees the final trailer block, so a local rule checks every line.
const noCoAuthor: Plugin = {
  rules: {
    'no-co-authored-by': ({ raw }) => [
      !/^co-authored-by:/im.test(raw ?? ''),
      'commits must not contain a Co-Authored-By line',
    ],
  },
};

const config: UserConfig = {
  extends: ['@commitlint/config-conventional'],
  plugins: [noCoAuthor],
  rules: {
    'scope-enum': [
      2,
      'always',
      ['api', 'web', 'domain', 'contracts', 'db', 'ci', 'harness', 'deps', 'repo', 'docs'],
    ],
    'no-co-authored-by': [2, 'always'],
  },
};

export default config;
