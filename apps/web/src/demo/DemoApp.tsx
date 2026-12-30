import { useState } from 'react';

import { App } from '@/App';
import { SampleHerd } from '@/mock/SampleHerd';

import { START } from './addresses';
import { DEMO_SAMPLE } from './demo-sample';
import { DemoBar } from './DemoBar';
import { StartScreen } from './StartScreen';

/** The app with an invented herd, for visitors. Nothing leaves this phone, and a reload starts over. */
export function DemoApp() {
  const [hasStarted, setHasStarted] = useState(() => window.location.pathname !== START.home);
  // A new key throws the herd away and creates another.
  const [round, setRound] = useState(0);
  if (!hasStarted) {
    return (
      <StartScreen
        onStart={(address) => {
          goTo(address);
          setHasStarted(true);
        }}
      />
    );
  }
  const startOver = () => {
    goTo(START.home);
    setHasStarted(false);
    setRound(round + 1);
  };
  return (
    <>
      <DemoBar onStartOver={startOver} />
      <SampleHerd key={round} sample={DEMO_SAMPLE}>
        <App />
      </SampleHerd>
    </>
  );
}

/** The routes of the app read the address when they appear, so it changes before. */
function goTo(address: string): void {
  window.history.replaceState(null, '', address);
}
