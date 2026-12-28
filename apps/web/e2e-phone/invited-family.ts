import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const API_DIR = join(import.meta.dirname, '..', '..', 'api');

/** Runs the script that prepares a farm, and reads the line of the answer with this label. */
function access(label: string, ...args: readonly string[]): string {
  const printed = execFileSync(process.execPath, ['dist/access-cli.js', ...args], {
    cwd: API_DIR,
    encoding: 'utf8',
  });
  const value = new RegExp(`^${label}: (.+)$`, 'm').exec(printed)?.[1];
  if (!value) throw new Error(`The script did not print ${label}`);
  return value;
}

/** A new farm with Rosana and Junior, and the code of each one. No other test sees it. */
export function invitedFamily(): { readonly rosana: string; readonly junior: string } {
  const farm = access('Farm', 'create-farm', '--name', 'Fazenda Boa Vista');
  const codeOf = (name: string) => {
    const person = access('Person', 'add-person', '--farm', farm, '--name', name);
    return access('Code', 'invite', '--farm', farm, '--person', person);
  };
  return { rosana: codeOf('Rosana'), junior: codeOf('Junior') };
}
