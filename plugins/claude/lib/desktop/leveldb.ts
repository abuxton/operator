// Ported from gridwatch (MIT, © 2026 Faesel Saeed).
// Reads a LevelDB folder without LevelDB, which would lock it and tidy its files. The desktop app keeps
// its Local Storage in one. A file that can't be read is skipped.
import fs from 'node:fs/promises'
import path from 'node:path'

// ── Snappy, raw block format ──────────────────────

function readVarint(b: Uint8Array, pos: number): [number, number] {
  let result = 0
  let mul = 1
  for (let i = 0; i < 10; i++) {
    if (pos >= b.length) throw new Error('truncated varint')
    const c = b[pos++]
    result += (c & 0x7f) * mul
    if (c < 0x80) return [result, pos]
    mul *= 128
  }
  throw new Error('varint too long')
}

const MAX_SNAPPY_OUTPUT = 64 * 1024 * 1024

export function snappyUncompress(b: Uint8Array): Buffer {
  const [len, start] = readVarint(b, 0)
  let pos = start
  if (len > MAX_SNAPPY_OUTPUT) throw new Error('snappy output too large')
  const out = Buffer.allocUnsafe(len)
  let o = 0
  while (pos < b.length) {
    const tag = b[pos++]
    const kind = tag & 3
    if (kind === 0) {
      let n = tag >> 2
      if (n >= 60) {
        const bytes = n - 59
        if (pos + bytes > b.length) throw new Error('truncated literal length')
        n = 0
        for (let i = 0; i < bytes; i++) n += b[pos + i] * 2 ** (8 * i)
        pos += bytes
      }
      n += 1
      if (pos + n > b.length || o + n > len) throw new Error('literal out of range')
      out.set(b.subarray(pos, pos + n), o)
      pos += n
      o += n
      continue
    }
    let n: number
    let offset: number
    if (kind === 1) {
      if (pos >= b.length) throw new Error('truncated copy')
      n = ((tag >> 2) & 7) + 4
      offset = ((tag >> 5) << 8) | b[pos++]
    } else {
      const bytes = kind === 2 ? 2 : 4
      if (pos + bytes > b.length) throw new Error('truncated copy')
      n = (tag >> 2) + 1
      offset = 0
      for (let i = 0; i < bytes; i++) offset += b[pos + i] * 2 ** (8 * i)
      pos += bytes
    }
    if (offset === 0 || offset > o || o + n > len) throw new Error('copy out of range')
    // Byte by byte: copies may overlap their own output (run-length style).
    for (let i = 0; i < n; i++, o++) out[o] = out[o - offset]
  }
  if (o !== len) throw new Error('snappy length mismatch')
  return out
}

// ── Tables and the log ────────────────────────────

interface Versioned { seq: number; value: Buffer | null }

function* blockEntries(blk: Buffer): Generator<[Buffer, Buffer]> {
  if (blk.length < 4) return
  const restarts = blk.readUInt32LE(blk.length - 4)
  const end = blk.length - 4 - 4 * restarts
  let pos = 0
  let key = Buffer.alloc(0)
  while (pos < end) {
    let shared: number, nonShared: number, valueLen: number
    ;[shared, pos] = readVarint(blk, pos)
    ;[nonShared, pos] = readVarint(blk, pos)
    ;[valueLen, pos] = readVarint(blk, pos)
    if (shared > key.length || pos + nonShared + valueLen > end) throw new Error('bad block entry')
    key = Buffer.concat([key.subarray(0, shared), blk.subarray(pos, pos + nonShared)])
    pos += nonShared
    yield [key, blk.subarray(pos, pos + valueLen)]
    pos += valueLen
  }
}

function readBlock(file: Buffer, handle: Uint8Array): Buffer {
  const [offset, p] = readVarint(handle, 0)
  const [size] = readVarint(handle, p)
  if (offset + size + 1 > file.length) throw new Error('block out of range')
  const data = file.subarray(offset, offset + size)
  const type = file[offset + size]
  if (type === 0) return data
  if (type === 1) return snappyUncompress(data)
  throw new Error(`unsupported block compression ${type}`)
}

function readTable(file: Buffer, put: (key: Buffer, seq: number, value: Buffer | null) => void): void {
  if (file.length < 48) throw new Error('table too short')
  const footer = file.subarray(file.length - 48)
  let [, p] = readVarint(footer, 0) // metaindex offset
  ;[, p] = readVarint(footer, p) // metaindex size
  const index = readBlock(file, footer.subarray(p))
  for (const [, handle] of blockEntries(index)) {
    for (const [ikey, value] of blockEntries(readBlock(file, handle))) {
      if (ikey.length < 8) continue
      const trailer = ikey.readBigUInt64LE(ikey.length - 8)
      put(ikey.subarray(0, ikey.length - 8), Number(trailer >> 8n), (trailer & 0xffn) === 1n ? value : null)
    }
  }
}

const LOG_BLOCK = 32768

function readLog(file: Buffer, put: (key: Buffer, seq: number, value: Buffer | null) => void): void {
  const records: Buffer[] = []
  let parts: Buffer[] = []
  let pos = 0
  while (pos + 7 <= file.length) {
    const left = LOG_BLOCK - (pos % LOG_BLOCK)
    if (left < 7) { pos += left; continue }
    const len = file.readUInt16LE(pos + 4)
    const type = file[pos + 6]
    // A torn tail (the app is still writing) ends the log.
    if (pos + 7 + len > file.length) break
    const frag = file.subarray(pos + 7, pos + 7 + len)
    pos += 7 + len
    if (type === 1) records.push(frag)
    else if (type === 2) parts = [frag]
    else if (type === 3) parts.push(frag)
    else if (type === 4) { parts.push(frag); records.push(Buffer.concat(parts)); parts = [] }
  }
  for (const r of records) {
    if (r.length < 12) continue
    let seq = Number(r.readBigUInt64LE(0))
    const count = r.readUInt32LE(8)
    let p = 12
    try {
      for (let i = 0; i < count && p < r.length; i++, seq++) {
        const tag = r[p++]
        let kl: number
        ;[kl, p] = readVarint(r, p)
        const key = r.subarray(p, p + kl)
        p += kl
        if (tag === 1) {
          let vl: number
          ;[vl, p] = readVarint(r, p)
          if (p + vl > r.length) break
          put(key, seq, r.subarray(p, p + vl))
          p += vl
        } else {
          put(key, seq, null)
        }
      }
    } catch { /* a malformed batch: keep the records read so far */ }
  }
}

/** Names, sizes and times of the data files, to tell whether anything changed. Null without a folder. */
export async function levelDbFingerprint(dir: string): Promise<string | null> {
  try {
    const names = (await fs.readdir(dir)).filter((n) => /\.(ldb|log)$/.test(n)).sort()
    const parts = await Promise.all(names.map(async (n) => {
      const st = await fs.stat(path.join(dir, n))
      return `${n}:${st.size}:${st.mtimeMs}`
    }))
    return parts.join('|')
  } catch {
    return null
  }
}

/** The live value for each key. */
export async function readLevelDb(dir: string): Promise<Map<string, Buffer>> {
  const latest = new Map<string, Versioned>()
  const put = (key: Buffer, seq: number, value: Buffer | null) => {
    const k = key.toString('latin1')
    const cur = latest.get(k)
    // Copy values out so a whole file buffer isn't kept alive by one small slice.
    if (!cur || seq >= cur.seq) latest.set(k, { seq, value: value && Buffer.from(value) })
  }
  const names = await fs.readdir(dir).catch(() => [] as string[])
  for (const n of names) {
    if (!/\.(ldb|log)$/.test(n)) continue
    try {
      const file = await fs.readFile(path.join(dir, n))
      if (n.endsWith('.ldb')) readTable(file, put)
      else readLog(file, put)
    } catch { /* a missing, compacted or damaged file: use the others */ }
  }
  const out = new Map<string, Buffer>()
  for (const [k, v] of latest) if (v.value) out.set(k, v.value)
  return out
}
