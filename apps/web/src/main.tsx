import { App } from './App';
import { SampleHerd } from './mock/SampleHerd';
import { renderApp } from './render-app';

renderApp(
  <SampleHerd>
    <App />
  </SampleHerd>,
);
