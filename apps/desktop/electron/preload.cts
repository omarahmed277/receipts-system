import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('receiptDesktop', {
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
});

if (process.argv.includes('--receipt-prototype-files'))
  contextBridge.exposeInMainWorld('receiptPrototypeFiles', {
    data: (action: 'load' | 'save', value?: string) =>
      ipcRenderer.sendSync('prototype:data', action, value),
    open: (kind: 'xlsx' | 'json') => ipcRenderer.invoke('prototype:open', kind),
    save: (kind: 'xlsx' | 'json' | 'pdf', bytes?: Uint8Array) =>
      ipcRenderer.invoke('prototype:save', kind, bytes),
  });
