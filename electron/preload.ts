import { contextBridge, ipcRenderer } from 'electron'
import { buildApi } from '../core/api'

contextBridge.exposeInMainWorld('operator', buildApi((channel, ...args) => ipcRenderer.invoke(channel, ...args)))
