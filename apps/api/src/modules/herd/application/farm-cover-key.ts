/**
 * Where the cover of a farm is kept. Never `<farmId>/<photoId>`, the key that `RegisterPhoto` gives
 * to a photo of an animal: with the id of one, sending a cover would replace its file.
 */
export const farmCoverKey = ({ farmId, photoId }: { farmId: string; photoId: string }) =>
  `${farmId}/farm/${photoId}`;

/** The id of the photo, from a key made above. */
export const farmCoverIdOf = (key: string) => key.slice(key.lastIndexOf('/') + 1);
