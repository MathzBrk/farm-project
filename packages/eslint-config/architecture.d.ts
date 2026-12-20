import type { Linter } from 'eslint';

export declare function domainConfig(options: { root: string }): Linter.Config[];
export declare function apiConfig(options: { root: string }): Linter.Config[];
export declare function webConfig(options: { root: string; errorCodes: string[] }): Linter.Config[];
