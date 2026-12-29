/**
 * The screen of a photo is apart from the rest of the app, with the library that zooms. The app
 * asks for it as soon as it starts: the first time it is open, the service worker does not answer
 * yet, and a photo must open even if the internet is gone by then.
 */
export const loadPhotoScreen = () => import('./PhotoScreen');
