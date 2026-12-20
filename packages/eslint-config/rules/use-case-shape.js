/**
 * ARCH-06: a use case file exports exactly one class whose only public method is
 * `execute`. Types may be exported alongside it.
 */
const DOC = '.claude/rules/backend-architecture.md';
const text = (what) => `[ARCH-06] ${what}. See ${DOC}`;

const isTypeOnly = (node) =>
  node.exportKind === 'type' ||
  node.declaration?.type === 'TSTypeAliasDeclaration' ||
  node.declaration?.type === 'TSInterfaceDeclaration';

const isPublicMethod = (member) =>
  member.type === 'MethodDefinition' &&
  member.kind === 'method' &&
  member.key.type !== 'PrivateIdentifier' &&
  member.accessibility !== 'private' &&
  member.accessibility !== 'protected';

const methodName = (member) => (member.key.type === 'Identifier' ? member.key.name : '<computed>');

function checkClass(context, node) {
  const publicMethods = node.body.body.filter(isPublicMethod);
  for (const member of publicMethods) {
    if (methodName(member) !== 'execute') {
      context.report({
        node: member.key,
        messageId: 'onlyExecute',
        data: { name: methodName(member) },
      });
    }
  }
  if (!publicMethods.some((member) => methodName(member) === 'execute')) {
    context.report({ node: node.id ?? node, messageId: 'missingExecute' });
  }
}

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
    const classes = [];
    return {
      'ExportNamedDeclaration, ExportDefaultDeclaration'(node) {
        if (isTypeOnly(node)) return;
        if (node.declaration?.type === 'ClassDeclaration') classes.push(node.declaration);
        else context.report({ node, messageId: 'onlyTypes' });
      },
      'Program:exit'(program) {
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
