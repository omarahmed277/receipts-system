import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import { createServer } from 'vite';

const tsc = fileURLToPath(import.meta.resolve('typescript/bin/tsc'));
const compile = spawnSync(
  process.execPath,
  [tsc, '-p', 'tsconfig.electron.json'],
  { stdio: 'inherit' },
);
if (compile.status !== 0) process.exit(compile.status ?? 1);

if (process.argv.includes('--preview-data'))
  process.env.VITE_RECEIPT_PREVIEW = '1';
const server = await createServer();
await server.listen();
server.printUrls();
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(
  electron,
  [
    '.',
    '--renderer-dev',
    ...(process.argv.includes('--preview-data') ? ['--preview-data'] : []),
  ],
  {
    stdio: 'inherit',
    env,
  },
);
child.once('error', async (error) => {
  console.error(error);
  await server.close();
  process.exit(1);
});
child.once('exit', async (code) => {
  await server.close();
  process.exit(code ?? 1);
});
process.on('SIGINT', () => child.kill());
process.on('SIGTERM', () => child.kill());
