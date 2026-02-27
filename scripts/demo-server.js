import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDemoServer } from './demo-server-lib.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const rootDir = normalize(join(__dirname, '..', 'demo'));
const port = Number(process.env.PORT ?? 4173);

const server = createDemoServer({ rootDir });

server.listen(port, () => {
  process.stdout.write(`demo server running at http://localhost:${port}\n`);
});
