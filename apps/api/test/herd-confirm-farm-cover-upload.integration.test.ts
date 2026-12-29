import { randomUUID } from 'node:crypto';

import { MAX_PHOTO_BYTES } from '@family-herd/contracts/herd';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { FakePhotoStorage } from '../src/modules/herd/application/ports/photo-storage.fake';
import { ConfirmFarmCoverUpload } from '../src/modules/herd/application/use-cases/confirm-farm-cover-upload';
import { Database } from '../src/platform/database';
import { truncateAll } from './helpers/db';
import { rowOf, setFarmCover } from './helpers/herd';
import { createMemoryLogger } from './helpers/memory-logger';
import { insertMember, type Member } from './helpers/records';

const database = new Database(process.env.DATABASE_URL ?? '', createMemoryLogger('silent').logger);
let member: Member;
let neighbor: Member;
let storage: FakePhotoStorage;
let useCase: ConfirmFarmCoverUpload;

beforeEach(async () => {
  await truncateAll(database);
  member = await insertMember(database);
  neighbor = await insertMember(database);
  storage = new FakePhotoStorage();
  useCase = new ConfirmFarmCoverUpload(database, storage);
});
afterAll(() => database.close());

describe('ConfirmFarmCoverUpload (integration)', () => {
  const [photoId, before] = [randomUUID(), randomUUID()];
  const aJpeg = { size: 1_000, contentType: 'image/jpeg' };

  const keyOf = ({ farmId }: Member, id: string) => `${farmId}/farm/${id}`;
  const coverOf = async ({ farmId }: Member) =>
    (await rowOf(database, 'farms', farmId)).cover_photo_key;

  it.each([
    ['a photo', aJpeg],
    ['a photo of exactly 5 MB', { size: MAX_PHOTO_BYTES, contentType: 'image/webp' }],
  ])('makes %s the cover of this farm only', async (_name, file) => {
    await setFarmCover(database, neighbor, before);
    storage.files.set(keyOf(member, photoId), file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: true, farmCoverId: photoId });
    expect(await coverOf(member)).toBe(keyOf(member, photoId));
    expect(await coverOf(neighbor)).toBe(keyOf(neighbor, before));
    expect(storage.files.has(keyOf(member, photoId))).toBe(true);
  });

  it.each([
    ['there is no file', undefined],
    ['the file is empty', { size: 0, contentType: 'image/jpeg' }],
  ])('keeps the cover before when %s', async (_name, file) => {
    await setFarmCover(database, member, before);
    if (file) storage.files.set(keyOf(member, photoId), file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NO_FILE' });
    expect(await coverOf(member)).toBe(keyOf(member, before));
  });

  it.each([
    ['TOO_LARGE', { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' }],
    ['WRONG_TYPE', { size: 1_000, contentType: 'application/pdf' }],
    ['WRONG_TYPE', { size: 1_000, contentType: undefined }],
  ])('deletes a refused file and keeps the cover before (%s, %o)', async (error, file) => {
    await setFarmCover(database, member, before);
    storage.files.set(keyOf(member, before), aJpeg);
    storage.files.set(keyOf(member, photoId), file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error });
    expect([...storage.files.keys()]).toEqual([keyOf(member, before)]);
    expect(await coverOf(member)).toBe(keyOf(member, before));
  });

  it('gives the same answer to a second confirmation, without the storage', async () => {
    storage.files.set(keyOf(member, photoId), aJpeg);
    const first = await useCase.execute({ ...member, photoId });
    storage.findFile = () => Promise.reject(new Error('storage is down'));

    const second = await useCase.execute({ ...member, photoId });

    expect(second).toEqual(first);
    expect(await coverOf(member)).toBe(keyOf(member, photoId));
  });

  it('keeps the last of two covers', async () => {
    storage.files.set(keyOf(member, before), aJpeg);
    storage.files.set(keyOf(member, photoId), aJpeg);
    await useCase.execute({ ...member, photoId: before });

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: true, farmCoverId: photoId });
    expect(await coverOf(member)).toBe(keyOf(member, photoId));
  });

  it('changes nothing when the storage fails', async () => {
    await setFarmCover(database, member, before);
    storage.findFile = () => Promise.reject(new Error('storage is down'));

    const result = useCase.execute({ ...member, photoId });

    await expect(result).rejects.toThrow('storage is down');
    expect(await coverOf(member)).toBe(keyOf(member, before));
  });

  it.each([
    ['a good file', aJpeg],
    ['a file that would be refused', { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' }],
  ])('does not use or delete the photo of an animal (%s)', async (_name, file) => {
    const animalKey = `${member.farmId}/${photoId}`; // as `RegisterPhoto` saves it
    storage.files.set(animalKey, file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NO_FILE' });
    expect(storage.files.has(animalKey)).toBe(true);
    expect(await coverOf(member)).toBeNull();
  });

  it('does not use or delete the file of another farm', async () => {
    const file = { size: MAX_PHOTO_BYTES + 1, contentType: 'image/jpeg' };
    storage.files.set(keyOf(neighbor, photoId), file);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NO_FILE' });
    expect(storage.files.has(keyOf(neighbor, photoId))).toBe(true);
    expect(await coverOf(member)).toBeNull();
  });

  it('checks the file even when the photo is the cover of another farm', async () => {
    await setFarmCover(database, neighbor, photoId);

    const result = await useCase.execute({ ...member, photoId });

    expect(result).toEqual({ ok: false, error: 'NO_FILE' });
    expect(await coverOf(member)).toBeNull();
  });
});
