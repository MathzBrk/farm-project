import { builtinRules } from 'eslint/use-at-your-own-risk';
import { importX } from 'eslint-plugin-import-x';
import { plugin as tsPlugin } from 'typescript-eslint';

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

// import-x prints its zone message after a fixed sentence; put the zone's own
// message (which carries the ARCH id and doc) first.
const restrictedPaths = importX.rules['no-restricted-paths'];
const noRestrictedPaths = {
  ...restrictedPaths,
  meta: {
    ...restrictedPaths.meta,
    messages: { ...restrictedPaths.meta.messages, zone: '{{extra}} (import "{{importPath}}")' },
  },
  create(context) {
    const report = (descriptor) => {
      const extra = descriptor.data?.extra;
      context.report(
        typeof extra === 'string'
          ? { ...descriptor, data: { ...descriptor.data, extra: extra.trimStart() } }
          : descriptor,
      );
    };
    return restrictedPaths.create(Object.create(context, { report: { value: report } }));
  },
};

export const familyHerd = {
  meta: { name: 'family-herd' },
  rules: {
    'max-lines': sizeRule(builtinRules.get('max-lines')),
    'max-lines-per-function': sizeRule(builtinRules.get('max-lines-per-function')),
    complexity: sizeRule(builtinRules.get('complexity')),
    'max-depth': sizeRule(builtinRules.get('max-depth')),
    'max-params': sizeRule(tsPlugin.rules['max-params']),
    'no-restricted-paths': noRestrictedPaths,
  },
};
