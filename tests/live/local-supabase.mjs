import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const origin = 'http://127.0.0.1:54321';
const root = fileURLToPath(new URL('../../', import.meta.url));
const project = 'receipt-system-local';
const container = 'supabase_db_' + project;
const workspaceCli = fileURLToPath(
  new URL(
    '../../.cache/supabase-cli/node_modules/@supabase/cli-windows-x64/bin/supabase.exe',
    import.meta.url,
  ),
);

export function localStack() {
  if (process.env.RECEIPT_DISPOSABLE_LOCAL !== project)
    throw new Error('Explicit disposable local stack marker required');
  const password = process.env.RECEIPT_FIXTURE_PASSWORD;
  if (!password || password.length < 12)
    throw new Error('Temporary synthetic fixture password required');
  if (process.env.DOCKER_HOST || process.env.DOCKER_CONTEXT)
    throw new Error('Docker connection overrides are forbidden');
  const endpoints = JSON.parse(
    execFileSync(
      'docker',
      ['context', 'inspect', '--format', '{{json .Endpoints}}'],
      { encoding: 'utf8' },
    ),
  );
  if (
    !/^npipe:\/\/\/\/\.\/pipe\/docker(?:_engine|DesktopLinuxEngine)$|^unix:\/\/\/(?:var\/run\/docker\.sock|run\/user\/\d+\/docker\.sock)$/.test(
      endpoints.docker?.Host ?? '',
    )
  ) {
    throw new Error('A verified local Docker socket is required');
  }
  const dbContainer = JSON.parse(
    execFileSync('docker', ['inspect', container], { encoding: 'utf8' }),
  )[0];
  if (
    !dbContainer?.State.Running ||
    !/^[a-f0-9]{64}$/.test(dbContainer.Id ?? '') ||
    dbContainer.Name !== '/' + container ||
    !dbContainer.NetworkSettings.Ports['5432/tcp']?.some(
      (x) => x.HostPort === '54322',
    )
  ) {
    throw new Error('Expected local project database container and port');
  }
  const status = JSON.parse(
    execFileSync(
      existsSync(workspaceCli) ? workspaceCli : 'supabase',
      ['status', '-o', 'json', '--workdir', root],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ),
  );
  const api = new URL(status.API_URL);
  const url = new URL(status.DB_URL);
  if (
    api.protocol !== 'http:' ||
    !['localhost', '127.0.0.1'].includes(api.hostname) ||
    api.port !== '54321' ||
    url.protocol !== 'postgresql:' ||
    !['localhost', '127.0.0.1'].includes(url.hostname) ||
    url.port !== '54322' ||
    url.pathname !== '/postgres' ||
    url.username !== 'postgres'
  )
    throw new Error('Unexpected local service address');
  const key = status.PUBLISHABLE_KEY;
  if (typeof key !== 'string' || !/^sb_publishable_[\w-]+$/.test(key))
    throw new Error('Local CLI must expose a publishable key');
  return {
    password,
    key,
    containerId: dbContainer.Id,
    adminKey: status.SECRET_KEY ?? status.SERVICE_ROLE_KEY,
    dbPassword: decodeURIComponent(url.password),
  };
}

export function seedLocal(database, sql) {
  const environment = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^PG/i.test(name)),
  );
  const encoded = Buffer.from(database.password).toString('hex');
  const setup = `select set_config('receipt.fixture_sandbox','${project}',false);
do $$ begin perform set_config('receipt.fixture_password',convert_from(decode('${encoded}','hex'),'UTF8'),false); end $$;`;
  execFileSync(
    'docker',
    [
      'exec',
      '-i',
      '--env',
      'PGPASSWORD',
      database.containerId,
      'psql',
      '--no-psqlrc',
      '--host=127.0.0.1',
      '--port=5432',
      '--username=postgres',
      '--dbname=postgres',
      '--no-password',
      '--set=ON_ERROR_STOP=1',
    ],
    {
      input: setup + '\n' + sql,
      env: { ...environment, PGPASSWORD: database.dbPassword },
      stdio: ['pipe', 'ignore', 'pipe'],
    },
  );
}
