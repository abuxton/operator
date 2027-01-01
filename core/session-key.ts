import { nativeId as validNativeId, pluginId } from './contract'

/** One session, across all of its agent's platforms. */
export const sessionKey = (agent: string, nativeId: string): string => `${agent}:${nativeId}`

export function parseSessionKey(key: string): { agent: string; nativeId: string } | null {
  const [agent, nativeId, ...rest] = key.split(':')
  if (rest.length || !pluginId.safeParse(agent).success || !validNativeId.safeParse(nativeId).success) return null
  return { agent, nativeId }
}
