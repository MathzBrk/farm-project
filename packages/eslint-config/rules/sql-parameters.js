/**
 * ARCH-15: values reach PostgreSQL only as parameters ($1, $2). SQL text is built only from
 * fixed text: literals and constants of the same file that hold nothing else.
 */
import { COMMENTS, SQL } from './sql-farm-scope.js';

const DOC = '.claude/rules/database.md';

const isConcat = (node) => node.type === 'BinaryExpression' && node.operator === '+';
const isBuilt = (node) => node.type === 'TemplateLiteral' || isConcat(node);

function variableOf(node, sourceCode) {
  for (let scope = sourceCode.getScope(node); scope; scope = scope.upper) {
    const variable = scope.set.get(node.name);
    if (variable) return variable;
  }
  return undefined;
}

/** What a variable starts with; undefined for an import, a parameter or a destructured name. */
function initialValue(variable) {
  const declaration = variable?.defs[0]?.node;
  if (declaration?.type !== 'VariableDeclarator' || declaration.id.type !== 'Identifier') {
    return undefined;
  }
  const { init } = declaration;
  return init?.type === 'TSAsExpression' ? init.expression : init;
}

/** The pieces an expression is built from, in order: fixed text, or a node known only at run time. */
function piecesOf(node, sourceCode) {
  if (node.type === 'Literal') return [String(node.value)];
  if (isConcat(node)) {
    return [...piecesOf(node.left, sourceCode), ...piecesOf(node.right, sourceCode)];
  }
  if (node.type === 'TemplateLiteral') {
    return node.quasis.flatMap(({ value }, index) => {
      const expression = node.expressions[index];
      const text = value.cooked ?? value.raw;
      return expression ? [text, ...piecesOf(expression, sourceCode)] : [text];
    });
  }
  if (node.type === 'Identifier') {
    const variable = variableOf(node, sourceCode);
    const value = initialValue(variable);
    if (value && variable.defs[0].parent.kind === 'const') {
      const pieces = piecesOf(value, sourceCode);
      if (pieces.every((piece) => typeof piece === 'string')) return pieces;
    }
  }
  return [node];
}

/** A run-time piece counts as a word, so `SELECT ${columns} FROM animals` still reads as SQL. */
const isSql = (pieces) =>
  SQL.test(
    pieces
      .map((piece) => (typeof piece === 'string' ? piece : 'value'))
      .join('')
      .replace(COMMENTS, ' '),
  );

/** The expressions a text may come from: both sides of a choice, without type assertions. */
function sourcesOf(node) {
  if (node.type === 'TSAsExpression') return sourcesOf(node.expression);
  if (node.type === 'ConditionalExpression') {
    return [...sourcesOf(node.consequent), ...sourcesOf(node.alternate)];
  }
  return [node];
}

/** The pieces of everything written to a variable, without the variable itself (`x = x + …`). */
function writtenPieces(variable, sourceCode) {
  const own = new Set(variable.references.map(({ identifier }) => identifier));
  return variable.references
    .filter(({ writeExpr }) => writeExpr)
    .flatMap(({ identifier, writeExpr }) => {
      const added = identifier.parent.operator === '+=';
      return sourcesOf(writeExpr).filter((source) => added || isBuilt(source));
    })
    .flatMap((source) => piecesOf(source, sourceCode))
    .filter((piece) => !own.has(piece));
}

/** What is given to `database.query(…)` or `tx.query(…)` is SQL whatever it says. */
function queryPieces(argument, sourceCode) {
  return sourcesOf(argument).flatMap((source) => {
    if (isBuilt(source)) return piecesOf(source, sourceCode);
    const variable = source.type === 'Identifier' && variableOf(source, sourceCode);
    return variable ? writtenPieces(variable, sourceCode) : [];
  });
}

export const sqlParameters = {
  meta: {
    type: 'problem',
    docs: { description: 'SQL text without run-time values' },
    schema: [],
    messages: {
      value: `[ARCH-15] SQL text must not contain the run-time value {{code}}: pass it as a parameter ($1), or choose between whole statements. See ${DOC}`,
    },
  },
  create(context) {
    const { sourceCode } = context;
    const reported = new Set();
    const report = (pieces) => {
      for (const node of pieces) {
        if (typeof node === 'string' || reported.has(node)) continue;
        reported.add(node);
        context.report({ node, messageId: 'value', data: { code: sourceCode.getText(node) } });
      }
    };
    const checkText = (node) => {
      // Part of a larger text, which is checked as a whole.
      if (isBuilt(node.parent)) return;
      const pieces = piecesOf(node, sourceCode);
      if (isSql(pieces)) report(pieces);
    };
    return {
      "CallExpression[callee.property.name='query'][arguments.length>0]"(node) {
        report(queryPieces(node.arguments[0], sourceCode));
      },
      TemplateLiteral: checkText,
      "BinaryExpression[operator='+']": checkText,
      "AssignmentExpression[operator='+='][left.type='Identifier']"({ left, right }) {
        const start = initialValue(variableOf(left, sourceCode));
        if (start && isSql(piecesOf(start, sourceCode))) report(piecesOf(right, sourceCode));
      },
    };
  },
};
