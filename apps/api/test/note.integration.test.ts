import request from 'supertest';

import { truncateAll } from './helpers/db';
import { createTestServer } from './helpers/test-server';

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const MISSING_ID = '0199a0c4-5b1e-7c3a-9f2d-1a2b3c4d5e6f';

interface NoteBody {
  id: string;
  title: string;
  content: string | null;
  createdAt: string;
}

describe('notes API (integration)', () => {
  let server: ReturnType<typeof createTestServer>;

  async function createNote(title: string): Promise<NoteBody> {
    const response = await request(server.app).post('/api/notes').send({ title });
    return response.body as NoteBody;
  }

  beforeAll(() => {
    server = createTestServer();
  });

  beforeEach(async () => {
    await truncateAll(server.prisma);
  });

  afterAll(async () => {
    await server.stop();
  });

  it('POST /api/notes creates a note with a UUID v7 id, trimmed title and ISO timestamp', async () => {
    const response = await request(server.app)
      .post('/api/notes')
      .send({ title: '  First  ', content: 'body' });

    expect(response.status).toBe(201);
    const note = response.body as NoteBody;
    expect(note.id).toMatch(UUID_V7);
    expect(note.title).toBe('First');
    expect(note.content).toBe('body');
    expect(note.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(response.headers.location).toBe(`/api/notes/${note.id}`);
  });

  it('GET /api/notes lists notes newest first and honours limit', async () => {
    await createNote('older');
    await createNote('newer');

    const all = await request(server.app).get('/api/notes');
    const one = await request(server.app).get('/api/notes').query({ limit: 1 });

    expect(all.body).toEqual([
      expect.objectContaining({ title: 'newer' }),
      expect.objectContaining({ title: 'older' }),
    ]);
    expect(one.body).toEqual([expect.objectContaining({ title: 'newer' })]);
  });

  it('GET /api/notes/:id fetches a note and answers 404 for an unknown id', async () => {
    const created = await createNote('find me');

    const found = await request(server.app).get(`/api/notes/${created.id}`);
    const missing = await request(server.app).get(`/api/notes/${MISSING_ID}`);

    expect(found.body).toMatchObject({ id: created.id, title: 'find me' });
    expect(missing.status).toBe(404);
    expect(missing.body).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('DELETE /api/notes/:id answers 204, then 404 for a second delete', async () => {
    const created = await createNote('bye');

    const first = await request(server.app).delete(`/api/notes/${created.id}`);
    const again = await request(server.app).delete(`/api/notes/${created.id}`);

    expect(first.status).toBe(204);
    expect(again.status).toBe(404);
    expect(again.body).toMatchObject({ code: 'NOT_FOUND' });
  });

  it('rejects invalid input with VALIDATION_FAILED and per-field messages', async () => {
    const response = await request(server.app).post('/api/notes').send({ title: '   ' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      code: 'VALIDATION_FAILED',
      fields: { title: [expect.any(String)] },
    });
  });

  it('rejects an out-of-range limit and a malformed id', async () => {
    const limit = await request(server.app).get('/api/notes').query({ limit: 0 });
    const id = await request(server.app).get('/api/notes/not-a-uuid');

    expect(limit.status).toBe(400);
    expect(limit.body).toMatchObject({ fields: { limit: [expect.any(String)] } });
    expect(id.status).toBe(400);
    expect(id.body).toMatchObject({ fields: { id: [expect.any(String)] } });
  });
});
