import { App } from '@/App';
import { renderApp } from '@/render-app';

import { SampleHerd } from './SampleHerd';

// The entry of `--mode sample`: the same screens, with the herd of the design.
renderApp(
  <SampleHerd>
    <App />
  </SampleHerd>,
);
