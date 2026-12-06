import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BotManager } from './bot-manager.js';
import { createLoadTestServer } from './ws-server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const useMock = process.argv.includes('--mock');
const port = Number(process.env.PORT || 3000);
const defaultBin = path.resolve(__dirname, '../bin/cold-clear-2');
const mockScript = path.resolve(__dirname, '../test/mock-tbp-bot.js');

let binaryPath = process.env.BOT_BIN || defaultBin;
let args = [];

if (useMock) {
  binaryPath = process.execPath;
  args = [mockScript];
  console.log('[cc2-loadtest] Starting in MOCK TBP bot mode');
} else if (!fs.existsSync(binaryPath)) {
  console.error(
    `[cc2-loadtest] Binary not found at ${binaryPath}.\n` +
      `Run ./setup.sh first, set BOT_BIN=/path/to/cold-clear-2, or run with --mock.`
  );
  process.exit(1);
}

const manager = new BotManager({
  binaryPath,
  args,
  thinkIntervalMs: Number(process.env.THINK_MS || 50),
  maxBots: Number(process.env.MAX_BOTS || 64),
});

manager.on('botError', ({ id, error }) => {
  console.warn(`[bot #${id}] ${error}`);
});

const server = createLoadTestServer(manager);

server.listen(port, () => {
  console.log(`[cc2-loadtest] Server listening on http://localhost:${port}`);
});

const shutdown = async () => {
  console.log('\n[cc2-loadtest] Shutting down bots...');
  await manager.stopAll();
  server.close(() => process.exit(0));
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
