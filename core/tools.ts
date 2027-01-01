/** A program on this computer that Operator runs, or why it can't. */
export type FoundProgram = { path: string; version: string } | { problem: 'missing' | 'too-old'; found?: string }
