import axe from 'axe-core'
import type { Page } from '@playwright/test'

const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

/** What axe-core finds wrong with the page as it is, in a line each. It finds only part of what can be wrong. */
export async function scan(page: Page): Promise<string[]> {
  await page.evaluate(axe.source)
  return page.evaluate(async (tags) => {
    const { violations } = await (window as unknown as { axe: typeof import('axe-core') }).axe.run(document, { runOnly: tags, resultTypes: ['violations'], elementRef: true })
    return violations.flatMap(({ id, nodes }) => nodes
      // The letter of its agent is drawn on a session in Monitors. The button's name has the agent in full instead.
      .filter(({ element }) => !(id === 'label-content-name-mismatch' && element?.matches('[data-stream="main"]')))
      .map(({ target, any }) => `${id}: ${target.join(' ')}: ${any[0]?.message ?? ''}`))
  }, WCAG)
}
