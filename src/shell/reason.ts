/** Why a call to the main process failed, without what Electron puts in front. */
export const reasonOf = (error: unknown): string =>
  (error as Error).message.replace(/^Error invoking remote method '[^']*': (Error: )?/, '')
