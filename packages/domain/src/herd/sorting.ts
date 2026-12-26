/** Sorts by a text key. ISO dates and instants have a fixed width, so they sort by time. */
export const ascending =
  <T>(key: (item: T) => string) =>
  (a: T, b: T): number => {
    if (key(a) === key(b)) return 0;
    return key(a) < key(b) ? -1 : 1;
  };

export const descending =
  <T>(key: (item: T) => string) =>
  (a: T, b: T): number =>
    ascending(key)(b, a);
