import { contextBridge, ipcRenderer } from 'electron'
import { buildApi } from '../core/api'

contextBridge.exposeInMainWorld('operator', buildApi(
  (channel, ...args) => ipcRenderer.invoke(channel, ...args),
  (event, listener) => {
    const forward = () => listener()
    ipcRenderer.on(event, forward)
    return () => { ipcRenderer.off(event, forward) }
  },
))
