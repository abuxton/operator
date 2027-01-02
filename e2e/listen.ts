import type { Page } from '@playwright/test'

interface Heard { contexts: AudioContext[]; /** When each sound began, in milliseconds. */ sounds: number[]; }
declare global { interface Window { heard: Heard } }

/** Notes what the page asks of its audio from its next load on. Each sound goes through one new gain on the limiter. */
export async function listen(target: Pick<Page, 'addInitScript'>): Promise<void> {
  await target.addInitScript(() => {
    const heard: Heard = window.heard = { contexts: [], sounds: [] }
    const limiters = new Set<AudioNode>()
    const limited = new Set<AudioContext>()
    window.AudioContext = class extends AudioContext {
      constructor() {
        super()
        heard.contexts.push(this)
        this.addEventListener('statechange', () => { if (this.state === 'running') console.log(`audio runs, clicked: ${navigator.userActivation.hasBeenActive}`) })
      }
      createWaveShaper() {
        const limiter = super.createWaveShaper()
        // The first one it makes. Others are distortion inside a sound.
        if (!limited.has(this)) limiters.add(limiter)
        limited.add(this)
        return limiter
      }
    }
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...to: unknown[]) => AudioNode
    AudioNode.prototype.connect = function (this: AudioNode, ...to: unknown[]) {
      if (limiters.has(to[0] as AudioNode)) heard.sounds.push(performance.now())
      return connect.apply(this, to)
    } as typeof AudioNode.prototype.connect
  })
}

/** Loads the page as a new launch does, start-up and all, with nobody having clicked or typed in it. */
export async function startAgain(page: Page): Promise<void> {
  await page.evaluate(() => sessionStorage.clear())
  await page.reload()
}

export const sounds = (page: Page) => page.evaluate(() => window.heard.sounds.length)
export const audio = (page: Page) => page.evaluate(() => window.heard.contexts.map(({ state }) => state))
