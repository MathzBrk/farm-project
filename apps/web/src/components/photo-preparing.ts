import { createContext } from 'react';

/** Tells the form that a photo is being prepared, so it waits. See `FormScreen`. */
export const PhotoPreparing = createContext<(isPreparing: boolean) => void>(() => undefined);
