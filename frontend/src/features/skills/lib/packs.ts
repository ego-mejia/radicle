export const KINDS = ['code', 'plan', 'visual', 'write', 'data', 'security'] as const;
export type Kind = (typeof KINDS)[number];
