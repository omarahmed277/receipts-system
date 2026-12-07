import { app, BrowserWindow, dialog, ipcMain, session } from 'electron';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  copyFileSync,
  constants,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { open, writeFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';

const devOrigin = 'http://127.0.0.1:5173';
const development = !app.isPackaged && process.argv.includes('--renderer-dev');
const prototype = app.isPackaged
  ? JSON.parse(readFileSync(join(app.getAppPath(), 'package.json'), 'utf8'))
      .receiptPrototype === true
  : development && process.argv.includes('--preview-data');
const renderer = development
  ? `${devOrigin}/`
  : pathToFileURL(join(__dirname, '../dist/index.html')).href;
const localApiOrigins = new Set([
  'http://127.0.0.1:54321',
  'https://127.0.0.1:54321',
]);
const localConnections = [...localApiOrigins].join(' ');
const csp = [
  "default-src 'none'",
  development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
  development ? "style-src 'self' 'unsafe-inline'" : "style-src 'self'",
  "img-src 'self'",
  development
    ? `connect-src 'self' ws://127.0.0.1:5173 ${localConnections}`
    : `connect-src ${localConnections}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function isRenderer(url: string) {
  return url.split('#', 1)[0] === renderer;
}

if (prototype && !app.requestSingleInstanceLock()) app.exit(0);

app
  .whenReady()
  .then(async () => {
    const desktopSession = session.fromPartition(
      prototype ? 'persist:receipt-prototype-v1' : 'receipt-shell',
    );
    desktopSession.setPermissionCheckHandler(() => false);
    desktopSession.setPermissionRequestHandler(
      (_contents, _permission, callback) => callback(false),
    );
    desktopSession.on('will-download', (event) => event.preventDefault());
    // Only files produced by the local build are reachable from the renderer.
    const allowedAssets = new Set([renderer]);
    if (!development) {
      const assets = join(__dirname, '../dist/assets');
      for (const entry of readdirSync(assets, { withFileTypes: true })) {
        if (entry.isFile())
          allowedAssets.add(pathToFileURL(join(assets, entry.name)).href);
      }
    }
    desktopSession.webRequest.onBeforeRequest((details, callback) => {
      const url = new URL(details.url);
      url.hash = '';
      const localApi =
        !prototype &&
        details.resourceType === 'xhr' &&
        localApiOrigins.has(url.origin) &&
        (url.pathname.startsWith('/auth/v1/') ||
          url.pathname.startsWith('/rest/v1/rpc/'));
      const allowedRendererAsset = development
        ? url.origin === devOrigin ||
          (url.protocol === 'ws:' && url.host === new URL(devOrigin).host)
        : allowedAssets.has(url.href);
      callback({ cancel: !(localApi || allowedRendererAsset) });
    });
    desktopSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          'Content-Security-Policy': [csp],
        },
      });
    });

    const window = new BrowserWindow({
      width: prototype ? 1366 : 1080,
      height: 760,
      minWidth: 480,
      minHeight: 420,
      title: 'إدارة الإيصالات',
      webPreferences: {
        session: desktopSession,
        additionalArguments: prototype ? ['--receipt-prototype-files'] : [],
        preload: join(__dirname, 'preload.cjs'),
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
        webviewTag: false,
      },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.webContents.on('will-frame-navigate', (event) =>
      event.preventDefault(),
    );
    window.webContents.on('will-redirect', (event) => event.preventDefault());
    window.webContents.on('will-attach-webview', (event) =>
      event.preventDefault(),
    );

    ipcMain.handle('app:version', (event, ...args: unknown[]) => {
      const frame = event.senderFrame;
      if (
        args.length ||
        event.sender !== window.webContents ||
        !frame ||
        frame.parent ||
        !isRenderer(frame.url)
      ) {
        throw new Error('Unauthorized application metadata request');
      }
      return app.getVersion();
    });
    if (prototype) {
      const assertSender = (
        event: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent,
      ) => {
        const frame = event.senderFrame;
        if (
          !frame ||
          frame.parent ||
          event.sender !== window.webContents ||
          !isRenderer(frame.url)
        )
          throw new Error('Invalid prototype sender');
      };
      const fileTypes = {
        xlsx: { name: 'Excel', extensions: ['xlsx'] },
        json: { name: 'Prototype backup', extensions: ['json'] },
        pdf: { name: 'PDF', extensions: ['pdf'] },
        evidence: {
          name: 'PDF or receipt image',
          extensions: ['pdf', 'png', 'jpg', 'jpeg'],
        },
      };
      const maxBytes = 6 * 1024 * 1024;
      const ledgerBytes = 64 * 1024 * 1024;
      const ledgerDirectory =
        app.commandLine.getSwitchValue('user-data-dir') ||
        app.getPath('userData');
      const ledgerPath = join(ledgerDirectory, 'receipt-prototype-v2.json');
      ipcMain.on('prototype:data', (event, action: unknown, data: unknown) => {
        try {
          assertSender(event);
          if (action === 'load' && data === undefined) {
            let value: string | null = null;
            try {
              const stat = statSync(ledgerPath);
              if (!stat.isFile() || stat.size > ledgerBytes)
                throw new Error('Invalid prototype ledger size');
              value = readFileSync(ledgerPath, 'utf8');
            } catch (error) {
              if (
                !(error instanceof Error) ||
                !('code' in error) ||
                error.code !== 'ENOENT'
              )
                throw error;
            }
            event.returnValue = { value };
            return;
          }
          if (
            action !== 'save' ||
            typeof data !== 'string' ||
            Buffer.byteLength(data) > ledgerBytes
          )
            throw new Error('Invalid prototype ledger data');
          if (JSON.parse(data).version !== 2)
            throw new Error('Invalid prototype ledger version');
          mkdirSync(ledgerDirectory, { recursive: true });
          if (JSON.parse(data).model?.v6Users) {
            try {
              const existing = JSON.parse(readFileSync(ledgerPath, 'utf8'));
              if (!existing.model?.v6Users)
                copyFileSync(
                  ledgerPath,
                  ledgerPath + '.pre-v6.bak',
                  constants.COPYFILE_EXCL,
                );
            } catch (error) {
              const code = (error as NodeJS.ErrnoException).code;
              if (code !== 'ENOENT' && code !== 'EEXIST') throw error;
            }
          }
          const staging = ledgerPath + '.tmp';
          writeFileSync(staging, data, { encoding: 'utf8', flush: true });
          renameSync(staging, ledgerPath);
          event.returnValue = { value: null };
        } catch {
          event.returnValue = { error: 'تعذر الوصول إلى ملف النموذج المحلي.' };
        }
      });
      ipcMain.handle('prototype:open', async (event, kind: unknown) => {
        assertSender(event);
        if (kind !== 'xlsx' && kind !== 'json' && kind !== 'evidence')
          throw new Error('Unsupported file type');
        const { canceled, filePaths } = await dialog.showOpenDialog(window, {
          properties: ['openFile'],
          filters: [fileTypes[kind]],
        });
        const path = filePaths[0];
        if (canceled || !path) return null;
        const extension = extname(path).slice(1).toLowerCase();
        if (!fileTypes[kind].extensions.includes(extension))
          throw new Error('Unexpected file extension');
        const file = await open(path, 'r');
        try {
          const stat = await file.stat();
          if (
            !stat.isFile() ||
            stat.size > (kind === 'json' ? ledgerBytes : maxBytes)
          )
            throw new Error('File exceeds prototype size limit');
          const bytes = Buffer.alloc(stat.size);
          const { bytesRead } = await file.read(bytes);
          if (kind === 'evidence') {
            const valid =
              extension === 'pdf'
                ? bytes.subarray(0, 5).toString() === '%PDF-'
                : extension === 'png'
                  ? bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
                  : bytes.subarray(0, 3).toString('hex') === 'ffd8ff';
            if (!valid) throw new Error('Invalid attachment signature');
          }
          return {
            name: basename(path),
            bytes: Uint8Array.from(bytes.subarray(0, bytesRead)),
          };
        } finally {
          await file.close();
        }
      });
      ipcMain.handle('prototype:print', (event) => {
        assertSender(event);
        window.webContents.print({ silent: false, printBackground: true });
      });
      ipcMain.handle(
        'prototype:save',
        async (event, kind: unknown, data: unknown) => {
          assertSender(event);
          if (kind !== 'xlsx' && kind !== 'json' && kind !== 'pdf')
            throw new Error('Unsupported file type');
          if (
            kind !== 'pdf' &&
            (!(data instanceof Uint8Array) ||
              data.byteLength > (kind === 'json' ? ledgerBytes : maxBytes))
          )
            throw new Error('Invalid export data');
          const { canceled, filePath } = await dialog.showSaveDialog(window, {
            defaultPath: 'receipt-prototype.' + kind,
            filters: [fileTypes[kind]],
          });
          if (canceled || !filePath) return false;
          const path =
            extname(filePath).toLowerCase() === '.' + kind
              ? filePath
              : filePath + '.' + kind;
          const bytes =
            kind === 'pdf'
              ? await window.webContents.printToPDF({
                  printBackground: true,
                  pageSize: 'A4',
                })
              : (data as Uint8Array);
          await writeFile(path, bytes);
          return true;
        },
      );
    }
    await window.loadURL(renderer);
  })
  .catch((error: unknown) => {
    console.error('Desktop startup failed', error);
    app.exit(1);
  });

app.on('window-all-closed', () => app.quit());
