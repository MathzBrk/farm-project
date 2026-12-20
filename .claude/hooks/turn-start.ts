// UserPromptSubmit: records the working tree's fingerprint when a prompt arrives, so the
// stop gate can tell whether this turn changed anything, whichever tool made the change.
// Prints nothing: on this event stdout becomes context for the agent.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { projectDir, runner, TURN_START_FILE, worktreeFingerprint } from './lib.ts';

function main(): void {
  const dir = projectDir();
  try {
    writeFileSync(join(dir, TURN_START_FILE), worktreeFingerprint(runner(dir)));
  } catch (error) {
    // Without a fingerprint the stop gate falls back to checking any change.
    process.stderr.write(`turn-start: could not record the working tree (${String(error)})\n`);
  }
}

if (import.meta.main) main();
