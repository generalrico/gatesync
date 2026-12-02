import {createServer as createViteServer} from 'vite';
import {createGateSync} from './index.mjs';

const backend = await createGateSync({
  databaseUrl:  process.env.DATABASE_URL,
  dbPath:       process.env.GATESYNC_DB_PATH,
  secureCookies: false,
});

await new Promise(resolve => backend.listen(3001, '127.0.0.1', resolve));
console.log('GateSync API listening on http://127.0.0.1:3001');

const vite = await createViteServer({server: {host: '127.0.0.1'}});
await vite.listen();
vite.printUrls();

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await vite.close();
    backend.close(() => process.exit(0));
  });
}
