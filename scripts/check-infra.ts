// Checks the format and the validity of the Terraform files, without credentials.
// Usage: `pnpm check:infra` (needs Terraform installed). It never applies anything.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const INFRA_DIR = join(import.meta.dirname, '..', 'infra');

/** The arguments of each `terraform` call, in order. Every environment is checked on its own. */
export function terraformCalls(environments: string[]): string[][] {
  return [
    ['fmt', '-check', '-recursive'],
    ...environments.flatMap((environment) => {
      const folder = `-chdir=environments/${environment}`;
      return [
        // Without the backend it reads no state; the provider must be the one in the lock file.
        [folder, 'init', '-backend=false', '-input=false', '-lockfile=readonly'],
        [folder, 'validate'],
      ];
    }),
  ];
}

function main(): void {
  const environments = readdirSync(join(INFRA_DIR, 'environments'));
  try {
    for (const args of terraformCalls(environments)) {
      execFileSync('terraform', args, { cwd: INFRA_DIR, stdio: 'inherit' });
    }
  } catch (error) {
    const missing = error instanceof Error && 'code' in error && error.code === 'ENOENT';
    process.stderr.write(
      missing
        ? 'check:infra: Terraform is not installed. See infra/README.md\n'
        : 'check:infra: failed, see the message of Terraform above\n',
    );
    process.exit(1);
  }
}

if (import.meta.main) main();
