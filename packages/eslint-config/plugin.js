import { builtinRules } from 'eslint/use-at-your-own-risk';
import { importX } from 'eslint-plugin-import-x';
import { plugin as tsPlugin } from 'typescript-eslint';

import { sqlFarmScope } from './rules/sql-farm-scope.js';
import { useCaseShape } from './rules/use-case-shape.js';

/**
 * Local plugin `family-herd`. Third-party rules are re-exported with every message
 * prefixed by the architecture rule id and the doc to read (ARCH-14), because their
 * own messages cannot be configured.
 */

const SIZE_DOC = '.claude/rules/backend-architecture.md';

function withPrefix(rule, prefix) {
  const messages = Object.fromEntries(
    Object.entries(rule.meta.messages).map(([id, text]) => [id, `${prefix} ${text}`]),
  );
  return { ...rule, meta: { ...rule.meta, messages } };
}

function sizeRule(rule) {
  const branded = withPrefix(rule, '[ARCH-08]');
  const messages = Object.fromEntries(
    Object.entries(branded.meta.messages).map(([id, text]) => [id, `${text} See ${SIZE_DOC}`]),
  );
  return { ...branded, meta: { ...branded.meta, messages } };
}

/**
 * Rules that append the configured message after a fixed sentence: move the configured
 * message (which carries the ARCH id and doc) to the front.
 */
function customFirst(rule, placeholder) {
  const tail = new RegExp(`\\s*{{${placeholder}}}$`);
  const messages = Object.fromEntries(
    Object.entries(rule.meta.messages).map(([id, text]) => [
      id,
      tail.test(text) ? `{{${placeholder}}} (${text.replace(tail, '')})` : text,
    ]),
  );
  return {
    ...rule,
    meta: { ...rule.meta, messages },
    create(context) {
      // import-x passes its message with a leading space.
      const report = (descriptor) => {
        const value = descriptor.data?.[placeholder];
        context.report(
          typeof value === 'string'
            ? { ...descriptor, data: { ...descriptor.data, [placeholder]: value.trim() } }
            : descriptor,
        );
      };
      return rule.create(Object.create(context, { report: { value: report } }));
    },
  };
}

export const familyHerd = {
  meta: { name: 'family-herd' },
  rules: {
    'max-lines': sizeRule(builtinRules.get('max-lines')),
    'max-lines-per-function': sizeRule(builtinRules.get('max-lines-per-function')),
    complexity: sizeRule(builtinRules.get('complexity')),
    'max-depth': sizeRule(builtinRules.get('max-depth')),
    'max-params': sizeRule(tsPlugin.rules['max-params']),
    'no-restricted-paths': customFirst(importX.rules['no-restricted-paths'], 'extra'),
    'no-restricted-imports': customFirst(
      builtinRules.get('no-restricted-imports'),
      'customMessage',
    ),
    'no-restricted-globals': customFirst(
      builtinRules.get('no-restricted-globals'),
      'customMessage',
    ),
    'use-case-shape': useCaseShape,
    'sql-farm-scope': sqlFarmScope,
  },
};
