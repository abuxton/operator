import { pathToFileURL } from 'node:url'
import type { PluginModule, Port } from '../core/contract'
import { errorText, serve } from './serve'

const { parentPort } = process
const port: Port = {
  post: (message) => parentPort.postMessage(message),
  onMessage: (listener) => parentPort.on('message', ({ data }) => listener(data)),
}

/** Says why before stopping, so PLUGINS can show more than an exit code. */
function die(error: unknown): void {
  port.post({ log: { level: 'error', message: errorText(error) } })
  // The message is sent after this turn, so let it leave first.
  setTimeout(() => process.exit(1), 50)
}
process.on('uncaughtException', die)
process.on('unhandledRejection', die)

const entryFile = process.argv.at(-1)!
let module: PluginModule
try {
  module = (await import(/* @vite-ignore */ pathToFileURL(entryFile).href)).default
  if (typeof module?.activate !== 'function') throw new Error('Its entry file has no activate function')
} catch (error) {
  // Answered as a failed start, so the reason reaches the person.
  module = { activate: () => Promise.reject(error) }
}
serve(module, port)
