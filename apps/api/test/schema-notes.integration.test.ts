import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertAnimal, insertMember, insertRecord, type Member, refusal } from './helpers/records';

/**
 * The diary search. It runs both configurations of create-notes.sql: the Portuguese stemmer
 * needs accents ("vacinação" and "vacina" share a stem), and people type without them.
 */
const SEARCH = `
SELECT id, noted_on, ts_headline('portuguese', body, query) AS snippet
  FROM notes
 CROSS JOIN (
   SELECT websearch_to_tsquery('portuguese', $2) || websearch_to_tsquery('portuguese_unaccent', $2) AS query
 ) AS search_query
 WHERE farm_id = $1
   AND voided_at IS NULL
   AND search @@ query
 ORDER BY ts_rank(search, query) DESC, noted_on DESC
 LIMIT 20`;

const TABLES = [
  'animal_photos',
  'animals',
  'calvings',
  'farms',
  'inseminations',
  'invitations',
  'memberships',
  'notes',
  'pregnancies',
  'pregnancy_losses',
  'processed_operations',
  'sessions',
  'users',
  'weanings',
];

describe('schema: notes and diary search (integration)', () => {
  const database = new Database(
    process.env.DATABASE_URL ?? '',
    createMemoryLogger('silent').logger,
  );
  let member: Member;

  beforeEach(async () => {
    await truncateAll(database);
    member = await insertMember(database);
  });
  afterAll(() => database.close());

  const note = (body: string, row: Record<string, unknown> = {}, author = member) =>
    insertRecord(database, 'notes', author, { body, noted_on: '2026-12-01', ...row });

  async function search(text: string, farmId = member.farmId): Promise<string[]> {
    const { rows } = await database.query<{ id: string }>(SEARCH, [farmId, text]);
    return rows.map((row) => row.id);
  }

  it('creates exactly the tables of the data model', async () => {
    const { rows } = await database.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables
        WHERE schemaname = 'public' AND tablename <> 'pgmigrations' ORDER BY tablename`,
    );

    expect(rows.map((row) => row.tablename)).toEqual(TABLES);
  });

  it.each([['vacinação'], ['vacinacao'], ['vacina'], ['VACINAÇÃO']])(
    'finds "Vacinação do rebanho" when searching %j',
    async (text) => {
      const vaccination = await note('Vacinação do rebanho contra aftosa');
      await note('Bezerro nasceu fraco');

      expect(await search(text)).toEqual([vaccination]);
    },
  );

  it.each([['inseminação'], ['inseminacao'], ['inseminações']])(
    'finds "Inseminação da Mimosa" when searching %j',
    async (text) => {
      const insemination = await note('Inseminação da Mimosa');

      expect(await search(text)).toEqual([insemination]);
    },
  );

  it('understands what people type: or, phrases and words to leave out', async () => {
    const mimosa = await note('Mimosa com sêmen Angus, não pegou');
    const vaccination = await note('Vacinação contra aftosa');

    expect((await search('aftosa or mimosa')).sort()).toEqual([mimosa, vaccination].sort());
    expect(await search('"não pegou"')).toEqual([mimosa]);
    expect(await search('mimosa -angus')).toEqual([]);
  });

  it('finds only notes of the farm that were not voided', async () => {
    const other = await insertMember(database);
    const kept = await note('Vacinação do rebanho');
    await note('Vacina errada', { voided_at: new Date(), voided_by: member.userId });
    await note('Vacinação na outra fazenda', {}, other);

    expect(await search('vacina')).toEqual([kept]);
  });

  it('updates the search when the text of a note changes', async () => {
    const id = await note('Bezerro nasceu fraco');

    await database.query('UPDATE notes SET body = $3 WHERE farm_id = $1 AND id = $2', [
      member.farmId,
      id,
      'Vacinação do bezerro',
    ]);

    expect(await search('vacina')).toEqual([id]);
    expect(await search('fraco')).toEqual([]);
  });

  it('refuses a note about an animal from another farm', async () => {
    const other = await insertMember(database);
    const animal = await insertAnimal(database, other);

    expect(await refusal(note('Mancando', { animal_id: animal }))).toBe('notes_animal_id_fkey');
  });

  it('refuses a note voided without saying who voided it', async () => {
    expect(await refusal(note('Errado', { voided_at: new Date() }))).toBe('notes_voided_check');
  });
});
