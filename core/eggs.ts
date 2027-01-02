/** Whether the words after "Operator, I need…" ask for the kit. Two "guns" are enough, however the rest is spelt. */
export const matchesKitPhrase = (typed: string): boolean =>
  typed.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word === 'guns').length >= 2
