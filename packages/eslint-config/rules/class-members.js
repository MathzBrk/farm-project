/** Class members the local rules treat as a class's public API (ARCH-06, ARCH-11). */

const isFunction = (node) =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression';

const isPublic = (member) =>
  member.key.type !== 'PrivateIdentifier' &&
  member.accessibility !== 'private' &&
  member.accessibility !== 'protected';

const isCallable = (member) =>
  (member.type === 'MethodDefinition' && member.kind === 'method') ||
  (member.type === 'PropertyDefinition' && isFunction(member.value));

/**
 * Public methods of a class body, including fields that hold a function
 * (`find = async (farmId) => …`). Each member's `value` is the function it runs.
 */
export const publicMethods = (classBody) =>
  classBody.body.filter((member) => isPublic(member) && isCallable(member));

export const memberName = (member) =>
  member.key.type === 'Identifier' ? member.key.name : '<computed>';
