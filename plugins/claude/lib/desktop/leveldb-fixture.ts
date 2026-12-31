// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
// Writes the LevelDB files that the tests read back.

export const varint = (n: number): number[] => {
  const out: number[] = []
  while (n >= 0x80) { out.push((n & 0x7f) | 0x80); n = Math.floor(n / 128) }
  return [...out, n]
}

/** A valid Snappy stream made of one literal, so no compressor is needed. */
export const literalSnappy = (bytes: Buffer): Buffer => {
  const n = bytes.length - 1
  return Buffer.concat([Buffer.from(varint(bytes.length)), Buffer.from([61 << 2, n & 0xff, n >> 8]), bytes])
}

const internalKey = (key: string, seq: number, type: number) => {
  const trailer = Buffer.alloc(8)
  trailer.writeBigUInt64LE((BigInt(seq) << 8n) | BigInt(type))
  return Buffer.concat([Buffer.from(key), trailer])
}

const block = (entries: [Buffer, Buffer][]) => {
  const restarts = Buffer.alloc(8) // one restart, at 0
  restarts.writeUInt32LE(1, 4)
  return Buffer.concat([
    ...entries.map(([key, value]) => Buffer.concat([Buffer.from([0, ...varint(key.length), ...varint(value.length)]), key, value])),
    restarts,
  ])
}

/** A `.ldb` file. */
export function table(entries: [key: string, seq: number, value: Buffer | string][], { compress = false } = {}): Buffer {
  const pairs = entries.map(([key, seq, value]): [Buffer, Buffer] => [internalKey(key, seq, 1), Buffer.from(value as string)])
  const plain = block(pairs)
  const data = compress ? literalSnappy(plain) : plain
  const trailer = Buffer.from([compress ? 1 : 0, 0, 0, 0, 0])
  const index = block([[pairs.at(-1)![0], Buffer.from([...varint(0), ...varint(data.length)])]])
  const footer = Buffer.alloc(48)
  Buffer.from([0, 0, ...varint(data.length + trailer.length), ...varint(index.length)]).copy(footer)
  return Buffer.concat([data, trailer, index, Buffer.alloc(5), footer])
}

/** A `.log` file holding one batch. A null value deletes its key. */
export function log(seq: number, puts: [key: string, value: Buffer | string | null][]): Buffer {
  const head = Buffer.alloc(12)
  head.writeBigUInt64LE(BigInt(seq))
  head.writeUInt32LE(puts.length, 8)
  const body = Buffer.concat([head, ...puts.map(([key, value]) => (value === null
    ? Buffer.from([0, ...varint(key.length), ...Buffer.from(key)])
    : Buffer.concat([Buffer.from([1, ...varint(key.length), ...Buffer.from(key), ...varint(value.length)]), Buffer.from(value as string)])))])
  const record = Buffer.alloc(7)
  record.writeUInt16LE(body.length, 4)
  record[6] = 1 // a whole record
  return Buffer.concat([record, body])
}

/** A Local Storage value holding the desktop app's list of projects, as one-byte or two-byte text. */
export function projectList(projects: Record<string, string>, { wide = false } = {}): Buffer {
  const recents = Object.entries(projects).map(([id, title]) => ({ kind: 'epitaxy-project', key: `epitaxy-project:${id}`, title }))
  return Buffer.concat([Buffer.from([wide ? 0 : 1]), Buffer.from(JSON.stringify({ recents }), wide ? 'utf16le' : 'latin1')])
}
