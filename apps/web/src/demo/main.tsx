import { renderApp } from '@/render-app';

import { DemoApp } from './DemoApp';

// The entry of `--mode demo`: the site for visitors. Why: docs/adr/0021-demo-in-the-browser.md
renderApp(<DemoApp />);
