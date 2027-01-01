import fs from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parsePlace, parseProcesses, placeOf, readProcesses, trackProcesses } from './process-watch'

describe('parseProcesses', () => {
  it('reads the number, start, terminal and whole command of each', () => {
    expect(parseProcesses([
      '  501 ttys003  Fri Jan  1 11:18:52 2027 acme chat one',
      '12345 ??       Thu Dec 31 09:05:01 2026 /Applications/My App.app/Contents/acme --serve',
      '   77 ?        Thu Dec 31 09:05:01 2026 [idle]',
      '',
    ].join('\n'))).toEqual([
      { pid: 501, startedAt: '2027-01-01T11:18:52.000Z', terminal: true, command: 'acme chat one' },
      { pid: 12345, startedAt: '2026-12-31T09:05:01.000Z', terminal: false, command: '/Applications/My App.app/Contents/acme --serve' },
      { pid: 77, startedAt: '2026-12-31T09:05:01.000Z', terminal: false, command: '[idle]' },
    ])
  })

  it('skips lines it does not know', () => {
    expect(parseProcesses('ps: a warning\n 12 ttys001 not a date at all ok')).toEqual([])
  })
})

describe('parsePlace', () => {
  it('reads the folder, and that it talks to a terminal', () => {
    expect(parsePlace('p9\nfcwd\ntDIR\nn/Users/dev/my project\nf0\ntCHR\nn/dev/ttys003\nf1\ntCHR\nn/dev/ttys003\n'))
      .toEqual({ folder: '/Users/dev/my project', atTerminal: true })
  })

  it('tells when its input or output goes elsewhere', () => {
    expect(parsePlace('p9\nfcwd\nn/x\nf0\nn->0x12\nf1\nn/dev/ttys003\n').atTerminal).toBe(false)
    expect(parsePlace('p9\nfcwd\nn/x\nf0\nn/dev/pts/1\nf1\nn/x/out.txt\n').atTerminal).toBe(false)
  })

  it('says nothing about what it was not told', () => {
    expect(parsePlace('')).toEqual({ folder: undefined, atTerminal: undefined })
  })
})

describe('trackProcesses', () => {
  const seen = (pid: number, startedAt: string, over = {}) => ({ pid, startedAt, lastSeenAt: '2027-01-01T10:00:00.000Z', ended: false, ...over })
  const nine = '2027-01-01T09:00:00.000Z'
  const later = '2027-01-01T10:05:00.000Z'

  it('keeps one that has gone as ended, with the time it was last seen', () => {
    expect(trackProcesses<{ pid: number; startedAt: string; folder?: string }>([seen(1, nine)], [], later)).toEqual([seen(1, nine, { ended: true })])
  })

  it('keeps what was known of one that is still there', () => {
    expect(trackProcesses<{ pid: number; startedAt: string; folder?: string }>([seen(1, nine, { folder: '/x' })], [{ pid: 1, startedAt: '2027-01-01T09:00:01.000Z' }], later))
      .toEqual([seen(1, nine, { folder: '/x', lastSeenAt: later })])
  })

  it('moves the time on once a minute, so that nothing changes on every look', () => {
    expect(trackProcesses<{ pid: number; startedAt: string; folder?: string }>([seen(1, nine)], [{ pid: 1, startedAt: nine }], '2027-01-01T10:00:30.000Z')).toEqual([seen(1, nine)])
  })

  it('takes a number used again for a new process', () => {
    expect(trackProcesses<{ pid: number; startedAt: string; folder?: string }>([seen(1, nine)], [{ pid: 1, startedAt: later }], later))
      .toEqual([seen(1, nine, { ended: true }), seen(1, later, { lastSeenAt: later })])
  })
})

describe.skipIf(process.platform === 'win32')('this computer', () => {
  it('lists this very process, and knows its folder', async () => {
    const me = (await readProcesses()).find(({ pid }) => pid === process.pid)!
    expect(Math.abs(Date.parse(me.startedAt) - (Date.now() - process.uptime() * 1000))).toBeLessThan(5000)
    expect((await placeOf(process.pid)).folder).toBe(fs.realpathSync(process.cwd()))
  })

  it('gives no folder for a process that is not there', async () => {
    expect(await placeOf(2 ** 22 + 12345)).toEqual({ folder: undefined, atTerminal: undefined })
  })
})
