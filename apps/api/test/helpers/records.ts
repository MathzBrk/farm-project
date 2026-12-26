import { randomUUID } from 'node:crypto';

import type { Database } from '../../src/platform/database';

type Row = Record<string, unknown>;

/** A farm with one member, the minimum every farm-scoped record needs. */
export interface Member {
  farmId: string;
  userId: string;
}

/** Inserts one row. Table and column names come from the test; values are always parameters. */
export async function insertRow(database: Database, table: string, row: Row): Promise<void> {
  const columns = Object.keys(row);
  const params = columns.map((_, index) => `$${String(index + 1)}`);
  await database.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${params.join(', ')})`,
    Object.values(row),
  );
}

export async function insertMember(database: Database): Promise<Member> {
  const member = { farmId: randomUUID(), userId: randomUUID() };
  await insertRow(database, 'farms', { id: member.farmId, name: 'Fazenda' });
  await insertRow(database, 'users', { id: member.userId, name: 'Maria' });
  await insertRow(database, 'memberships', { farm_id: member.farmId, user_id: member.userId });
  return member;
}

/** The farm and author columns every farm-scoped record carries. */
function authoredBy(member: Member): Row {
  return { farm_id: member.farmId, registered_by: member.userId, registered_at: new Date() };
}

/** Inserts a record with a new id, the member's farm and authorship, and the given columns. */
export async function insertRecord(
  database: Database,
  table: string,
  member: Member,
  row: Row = {},
): Promise<string> {
  const id = randomUUID();
  await insertRow(database, table, { id, ...authoredBy(member), ...row });
  return id;
}

export function insertAnimal(database: Database, member: Member, row: Row = {}): Promise<string> {
  return insertRecord(database, 'animals', member, { sex: 'F', ...row });
}

/**
 * Runs work that the database must refuse and returns the name of the constraint that refused
 * it, or the SQLSTATE code when there is none (NOT NULL).
 */
export async function refusal(work: Promise<unknown>): Promise<string> {
  try {
    await work;
  } catch (error) {
    const { constraint, code } = error as { constraint?: string; code?: string };
    return constraint ?? code ?? String(error);
  }
  throw new Error('Expected the database to refuse the statement, but it was accepted');
}
