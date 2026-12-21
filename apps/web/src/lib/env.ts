// The only module allowed to read import.meta.env (enforced by ESLint).
import { parseWebEnv } from './env.schema';

export const env = parseWebEnv(import.meta.env);
