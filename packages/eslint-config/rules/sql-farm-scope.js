/**
 * ARCH-11: until row-level security arrives (M6), farm isolation is checked in code.
 * In infrastructure adapters, SQL that touches a table must mention farm_id, and every
 * public method of a *Repository class takes farmId in its first parameter.
 */
const DOC = '.claude/rules/database.md';
const text = (what) => `[ARCH-11] ${what}. See ${DOC}`;

const SQL = /^\s*(?:WITH\b[\s\S]*?\b)?(?:SELECT|INSERT|UPDATE|DELETE)\b/i;
const TABLE = /\b(?:FROM|JOIN|INTO|UPDATE)\s+"?([A-Za-z_][\w.]*)"?/gi;
const FARM_ID = /\bfarm_id\b/i;

function sqlText(node) {
  if (node.type === 'Literal') return typeof node.value === 'string' ? node.value : undefined;
  return node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw).join(' ');
}

function tablesIn(sql) {
  return [...sql.matchAll(TABLE)].map((match) => match[1].replace(/^public\./, '').toLowerCase());
}

const isPublicMethod = (member) =>
  member.type === 'MethodDefinition' &&
  member.kind === 'method' &&
  member.key.type !== 'PrivateIdentifier' &&
  member.accessibility !== 'private' &&
  member.accessibility !== 'protected';

function takesFarmId(method) {
  const [first] = method.value.params;
  if (!first) return false;
  const param = first.type === 'AssignmentPattern' ? first.left : first;
  if (param.type === 'Identifier') return param.name === 'farmId';
  if (param.type !== 'ObjectPattern') return false;
  return param.properties.some(
    (property) =>
      property.type === 'Property' &&
      property.key.type === 'Identifier' &&
      property.key.name === 'farmId',
  );
}

export const sqlFarmScope = {
  meta: {
    type: 'problem',
    docs: { description: 'Farm-scoped SQL and repository methods' },
    schema: [
      {
        type: 'object',
        properties: { allowTables: { type: 'array', items: { type: 'string' } } },
        additionalProperties: false,
      },
    ],
    messages: {
      sql: text(
        'SQL on {{tables}} must filter or write farm_id (or the table must be allowlisted)',
      ),
      repository: text('Repository method {{name}} must take farmId in its first parameter'),
    },
  },
  create(context) {
    const allowed = new Set((context.options[0]?.allowTables ?? []).map((t) => t.toLowerCase()));
    const checkSql = (node) => {
      const sql = sqlText(node);
      if (!sql || !SQL.test(sql) || FARM_ID.test(sql)) return;
      const tables = tablesIn(sql).filter((table) => !allowed.has(table));
      if (tables.length > 0) {
        context.report({
          node,
          messageId: 'sql',
          data: { tables: [...new Set(tables)].join(', ') },
        });
      }
    };
    return {
      Literal: checkSql,
      TemplateLiteral: checkSql,
      'ClassDeclaration[id.name=/Repository$/] > ClassBody > MethodDefinition'(member) {
        if (!isPublicMethod(member) || takesFarmId(member)) return;
        const name = member.key.type === 'Identifier' ? member.key.name : '<computed>';
        context.report({ node: member.key, messageId: 'repository', data: { name } });
      },
    };
  },
};
