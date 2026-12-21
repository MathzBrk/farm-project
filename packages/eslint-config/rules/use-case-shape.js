/**
 * ARCH-06: a use case file exports exactly one class whose only public method is
 * `execute`. Types may be exported alongside it.
 */
import { memberName, publicMethods } from './class-members.js';

const DOC = '.claude/rules/backend-architecture.md';
const text = (what) => `[ARCH-06] ${what}. See ${DOC}`;

const TYPE_DECLARATIONS = new Set(['TSTypeAliasDeclaration', 'TSInterfaceDeclaration']);

/** Top-level classes and type names, to resolve `export { Name }` and `export default Name`. */
function topLevelNames(program) {
  const classes = new Map();
  const types = new Set();
  for (const node of program.body) {
    if (node.type === 'ClassDeclaration' && node.id) classes.set(node.id.name, node);
    if (TYPE_DECLARATIONS.has(node.type)) types.add(node.id.name);
  }
  return { classes, types };
}

/** One entry per exported value: `{ cls }` for a class, `{ other }` for anything else. */
function specifierExports(node, { classes, types }) {
  if (node.source) return [{ other: node }];
  return node.specifiers
    .filter((specifier) => specifier.exportKind !== 'type' && !types.has(specifier.local.name))
    .map((specifier) =>
      classes.has(specifier.local.name)
        ? { cls: classes.get(specifier.local.name) }
        : { other: specifier },
    );
}

/** `export class X` or `export default X`, where X is a top-level class. */
function declaredClass(declaration, { classes }) {
  if (declaration?.type === 'ClassDeclaration') return declaration;
  if (declaration?.type === 'Identifier') return classes.get(declaration.name);
  return undefined;
}

function exportedValues(node, names) {
  if (node.exportKind === 'type' || TYPE_DECLARATIONS.has(node.declaration?.type)) return [];
  const cls = declaredClass(node.declaration, names);
  if (cls) return [{ cls }];
  if (node.declaration || node.type !== 'ExportNamedDeclaration') return [{ other: node }];
  return specifierExports(node, names);
}

function checkClass(context, node) {
  const methods = publicMethods(node.body);
  for (const member of methods.filter((m) => memberName(m) !== 'execute')) {
    context.report({
      node: member.key,
      messageId: 'onlyExecute',
      data: { name: memberName(member) },
    });
  }
  if (!methods.some((member) => memberName(member) === 'execute')) {
    context.report({ node: node.id ?? node, messageId: 'missingExecute' });
  }
}

const EXPORTS = new Set([
  'ExportNamedDeclaration',
  'ExportDefaultDeclaration',
  'ExportAllDeclaration',
]);

export const useCaseShape = {
  meta: {
    type: 'problem',
    docs: { description: 'One exported use case class with a single public execute method' },
    schema: [],
    messages: {
      oneClass: text('A use case file exports exactly one class (found {{count}})'),
      onlyTypes: text('Besides the use case class, a use case file exports only types'),
      onlyExecute: text(
        "The only public method of a use case is execute (found '{{name}}'); make it private",
      ),
      missingExecute: text('A use case class has a public execute method'),
    },
  },
  create(context) {
    return {
      'Program:exit'(program) {
        const names = topLevelNames(program);
        const exported = program.body
          .filter((node) => EXPORTS.has(node.type))
          .flatMap((node) => exportedValues(node, names));
        for (const { other } of exported.filter((entry) => entry.other)) {
          context.report({ node: other, messageId: 'onlyTypes' });
        }
        const classes = [
          ...new Set(exported.filter((entry) => entry.cls).map((entry) => entry.cls)),
        ];
        if (classes.length !== 1) {
          context.report({
            node: program,
            messageId: 'oneClass',
            data: { count: String(classes.length) },
          });
        }
        for (const node of classes) checkClass(context, node);
      },
    };
  },
};
