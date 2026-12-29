import { App } from './App';
import { env } from './lib/env';
import { lookForNewVersionOnReturn } from './look-for-new-version';
import { ApiClient } from './phone/api-client';
import { Phone } from './phone/phone';
import { PhoneStore } from './phone/phone-store';
import { PhoneHerd } from './phone/PhoneHerd';
import { renderApp } from './render-app';
import { loadPhotoScreen } from './screens/photo/load-photo-screen';

const phone = new Phone(new PhoneStore(), new ApiClient(env.VITE_API_URL), () => new Date());

lookForNewVersionOnReturn();
// Without internet now, it is asked for again when a photo is opened.
loadPhotoScreen().catch(() => undefined);
renderApp(
  <PhoneHerd phone={phone}>
    <App />
  </PhoneHerd>,
);
