/**
 * ARCH-11: until row-level security arrives (M6), farm isolation is checked in code.
 * In infrastructure adapters, SQL that touches a table must mention farm_id, and every
 * public method of a *Repository class takes farmId in its first parameter.
 */
import { memberName, publicMethods } from './class-members.js';

const DOC = '.claude/rules/database.md';
const text = (what) => `[ARCH-11] ${what}. See ${DOC}`;

// Statement shapes, not bare keywords, so prose such as 'Update the photo later' is not SQL.
const SQL =
  /^\s*(?:WITH\b[\s\S]*?\b)?(?:SELECT\s+\S[\s\S]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+\S+\s+SET\b|DELETE\s+FROM\b)/i;
const COMMENTS = /--[^\n]*|\/\*[\s\S]*?\*\//g;
const TABLE = /\b(?:FROM|JOIN|INTO|UPDATE)\s+"?([A-Za-z_][\w.]*)"?/gi;
const FARM_ID = /\bfarm_id\b/i;

/** The string's text without SQL comments, which can neither hide a statement nor supply farm_id. */
function sqlText(node) {
  const text =
    node.type === 'Literal'
      ? typeof node.value === 'string'
        ? node.value
        : undefined
      : node.quasis.map((quasi) => quasi.value.cooked ?? quasi.value.raw).join(' ');
  return text?.replace(COMMENTS, ' ');
}

function tablesIn(sql) {
  return [...sql.matchAll(TABLE)].map((match) => match[1].replace(/^public\./, '').toLowerCase());
}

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
      'ClassDeclaration[id.name=/Repository$/] > ClassBody'(body) {
        for (const member of publicMethods(body).filter((m) => !takesFarmId(m))) {
          context.report({
            node: member.key,
            messageId: 'repository',
            data: { name: memberName(member) },
          });
        }
      },
    };
  },
};
