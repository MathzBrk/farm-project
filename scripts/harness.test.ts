// Self-test of the agent harness (HARN-10): instructions stay short, rules load by path,
// attribution stays off, and every hook and skill the settings name exists.
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { makeTree } from '../packages/eslint-config/test/helpers.ts';

const MAX_AGENTS_LINES = 200;
const agentsTooLong = (lines: number) =>
  `AGENTS.md has ${String(lines)} lines (max ${String(MAX_AGENTS_LINES)})`;
const REPO = join(import.meta.dirname, '..');

// pnpm runs unknown subcommands as shell commands, so these approve anything (and npx/node too).
const RUNNER_WILDCARDS = new Set([
  'Bash(pnpm *)',
  'Bash(pnpm exec *)',
  'Bash(pnpm dlx *)',
  'Bash(npx *)',
  'Bash(node *)',
]);

interface Settings {
  attribution?: { commit?: string; pr?: string };
  permissions?: { allow?: string[] };
  hooks?: Record<string, { hooks: { command: string }[] }[]>;
}

const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');

function frontmatter(text: string): string {
  const match = /^---\n([\s\S]*?)\n---/.exec(text);
  return match?.[1] ?? '';
}

const markdownIn = (root: string, dir: string) =>
  existsSync(join(root, dir))
    ? readdirSync(join(root, dir)).filter((file) => file.endsWith('.md'))
    : [];

function instructionViolations(root: string): string[] {
  const agentsLines = read(root, 'AGENTS.md').trimEnd().split('\n').length;
  return [
    ...(agentsLines > MAX_AGENTS_LINES ? [agentsTooLong(agentsLines)] : []),
    ...(/^@AGENTS\.md$/m.test(read(root, 'CLAUDE.md'))
      ? []
      : ['CLAUDE.md does not import @AGENTS.md']),
    ...markdownIn(root, '.claude/rules')
      .filter(
        (file) => !/^paths:\n(\s+- .+\n?)+/m.test(frontmatter(read(root, `.claude/rules/${file}`))),
      )
      .map((file) => `.claude/rules/${file} has no paths: list`),
  ];
}

function settingsViolations(root: string): string[] {
  let settings: Settings;
  try {
    settings = JSON.parse(read(root, '.claude/settings.json')) as Settings;
  } catch {
    return ['.claude/settings.json does not parse'];
  }
  const attributionOff = settings.attribution?.commit === '' && settings.attribution.pr === '';
  const commands = Object.values(settings.hooks ?? {}).flatMap((entries) =>
    entries.flatMap((entry) => entry.hooks.map((hook) => hook.command)),
  );
  return [
    ...(attributionOff
      ? []
      : ['.claude/settings.json must set attribution.commit and attribution.pr to ""']),
    ...(settings.permissions?.allow ?? [])
      .filter((rule) => RUNNER_WILDCARDS.has(rule))
      .map((rule) => `.claude/settings.json allows ${rule}, which approves any command`),
    ...commands
      .map((command) => /"\$\{CLAUDE_PROJECT_DIR\}\/([^"]+)"/.exec(command)?.[1])
      .filter((path) => path === undefined || !existsSync(join(root, path)))
      .map((path) => `hook command points at a missing file: ${path ?? '(no project path)'}`),
  ];
}

function skillViolations(root: string): string[] {
  const dir = join(root, '.claude', 'skills');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => {
      const file = join(dir, name, 'SKILL.md');
      return (
        !existsSync(file) || !/^description: \S/m.test(frontmatter(readFileSync(file, 'utf8')))
      );
    })
    .map((name) => `.claude/skills/${name} has no SKILL.md with a description`);
}

const violations = (root: string) => [
  ...instructionViolations(root),
  ...settingsViolations(root),
  ...skillViolations(root),
];

/** Copies the harness files to a temp dir, applies `change`, and returns the violations. */
function violationsAfter(change: (root: string) => void): string[] {
  const { root, remove } = makeTree({});
  try {
    for (const path of [
      'AGENTS.md',
      'CLAUDE.md',
      '.claude/rules',
      '.claude/settings.json',
      '.claude/hooks',
      '.claude/skills',
    ]) {
      cpSync(join(REPO, path), join(root, path), { recursive: true });
    }
    change(root);
    return violations(root);
  } finally {
    remove();
  }
}

const editJson = (root: string, path: string, edit: (value: Settings) => void) => {
  const value = JSON.parse(read(root, path)) as Settings;
  edit(value);
  writeFileSync(join(root, path), JSON.stringify(value));
};

describe('agent harness', () => {
  it('passes on this repository', () => {
    expect(violations(REPO)).toEqual([]);
  });

  it('flags an AGENTS.md longer than 200 lines', () => {
    const result = violationsAfter((root) => {
      writeFileSync(join(root, 'AGENTS.md'), 'line\n'.repeat(MAX_AGENTS_LINES + 1));
    });

    expect(result).toEqual(['AGENTS.md has 201 lines (max 200)']);
  });

  it('flags a CLAUDE.md that does not import AGENTS.md', () => {
    expect(
      violationsAfter((root) => {
        writeFileSync(join(root, 'CLAUDE.md'), '# Claude\n');
      }),
    ).toEqual(['CLAUDE.md does not import @AGENTS.md']);
  });

  it('flags a rule without paths', () => {
    const result = violationsAfter((root) => {
      writeFileSync(join(root, '.claude/rules/extra.md'), '# Extra\n\nAlways loaded.\n');
    });

    expect(result).toEqual(['.claude/rules/extra.md has no paths: list']);
  });

  it('flags attribution that is turned back on', () => {
    const result = violationsAfter((root) => {
      editJson(root, '.claude/settings.json', (settings) => {
        delete settings.attribution;
      });
    });

    expect(result).toEqual([
      '.claude/settings.json must set attribution.commit and attribution.pr to ""',
    ]);
  });

  it('flags an allow rule that approves any command through a runner', () => {
    const result = violationsAfter((root) => {
      editJson(root, '.claude/settings.json', (settings) => {
        settings.permissions = { allow: ['Bash(pnpm *)'] };
      });
    });

    expect(result).toEqual([
      '.claude/settings.json allows Bash(pnpm *), which approves any command',
    ]);
  });

  it('flags a hook command that points at a missing file', () => {
    const result = violationsAfter((root) => {
      editJson(root, '.claude/settings.json', (settings) => {
        settings.hooks = {
          Stop: [{ hooks: [{ command: 'node "${CLAUDE_PROJECT_DIR}/.claude/hooks/gone.ts"' }] }],
        };
      });
    });

    expect(result).toEqual(['hook command points at a missing file: .claude/hooks/gone.ts']);
  });

  it('flags a skill without a description', () => {
    const result = violationsAfter((root) => {
      writeFileSync(
        join(root, '.claude/skills/verify/SKILL.md'),
        '---\nname: verify\n---\n\nRun the gates.\n',
      );
    });

    expect(result).toEqual(['.claude/skills/verify has no SKILL.md with a description']);
  });
});
