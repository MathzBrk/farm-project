/**
 * ARCH-11: until row-level security arrives (M6), farm isolation is checked in code.
 * SQL that touches a table must mention farm_id.
 */
const DOC = '.claude/rules/database.md';
const text = (what) => `[ARCH-11] ${what}. See ${DOC}`;

// Statement shapes, not bare keywords, so prose such as 'Update the photo later' is not SQL.
export const SQL =
  /^\s*(?:WITH\b[\s\S]*?\b)?(?:SELECT\s+\S[\s\S]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+\S+\s+SET\b|DELETE\s+FROM\b)/i;
export const COMMENTS = /--[^\n]*|\/\*[\s\S]*?\*\//g;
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

export const sqlFarmScope = {
  meta: {
    type: 'problem',
    docs: { description: 'Farm-scoped SQL' },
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
    };
  },
};
