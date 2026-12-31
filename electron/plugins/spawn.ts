import path from 'node:path'
import { utilityProcess } from 'electron'
import type { PluginPackage } from './discover'
import type { HostProcess } from './host-manager'

const entry = path.join(import.meta.dirname, 'plugin-host.js')

/** Starts one package in its own process, with the person's full access to files and network. */
export function spawnPlugin({ manifest, dir }: PluginPackage): HostProcess {
  const child = utilityProcess.fork(entry, [path.join(dir, manifest.main!)], { serviceName: `Operator plugin: ${manifest.id}` })
  return {
    port: {
      post: (message) => child.postMessage(message),
      onMessage: (listener) => { child.on('message', listener) },
    },
    kill: () => { child.kill() },
    onExit: (listener) => { child.once('exit', listener) },
  }
}
