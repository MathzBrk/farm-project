// The only module allowed to read import.meta.env (enforced by ESLint).
// Jest replaces it with test/env.mock.ts, since import.meta is unavailable in CommonJS.
import { parseWebEnv } from './env.schema';

export const env = parseWebEnv(import.meta.env);
