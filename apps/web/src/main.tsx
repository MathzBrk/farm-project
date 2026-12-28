import { App } from './App';
import { env } from './lib/env';
import { lookForNewVersionOnReturn } from './look-for-new-version';
import { ApiClient } from './phone/api-client';
import { Phone } from './phone/phone';
import { PhoneStore } from './phone/phone-store';
import { PhoneHerd } from './phone/PhoneHerd';
import { renderApp } from './render-app';

const phone = new Phone(new PhoneStore(), new ApiClient(env.VITE_API_URL), () => new Date());

lookForNewVersionOnReturn();
renderApp(
  <PhoneHerd phone={phone}>
    <App />
  </PhoneHerd>,
);
