import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TetrisBoard, BotManager, createLoadTestServer } from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mockBotPath = path.resolve(__dirname, './mock-tbp-bot.js');

test('TetrisBoard handles 7-bag, placement, line clear, and TBP start message', () => {
  const board = new TetrisBoard(6);
  assert.equal(board.queue.length, 6);
  const startMsg = board.toTbpStartMessage();
  assert.equal(startMsg.type, 'start');
  assert.equal(startMsg.board.length, 40);
  assert.equal(startMsg.board[0].length, 10);

  // Fill row 0 except columns 0..3, then drop an I piece horizontally
  for (let x = 4; x < 10; x++) {
    board.board[0][x] = 'G';
  }
  board.queue[0] = 'I';
  const res = board.applyMove({
    location: { type: 'I', orientation: 'north', x: 1, y: 0 },
    spin: 'none',
  });
  assert.equal(res.valid, true);
  assert.equal(res.cleared, 1);
  assert.equal(board.linesCleared, 1);
  assert.equal(board.queue.length, 6);
});

test('BotManager spawns multiple bots on server and plays continuously', async () => {
  const manager = new BotManager({
    binaryPath: process.execPath,
    args: [mockBotPath],
    thinkIntervalMs: 10,
    maxBots: 16,
  });

  const active = await manager.scaleTo(6);
  assert.equal(active, 6);

  // Let bots play continuously for 350ms
  await new Promise((r) => setTimeout(r, 350));

  const metrics = manager.getMetrics();
  assert.equal(metrics.activeBots, 6);
  assert.ok(metrics.totalMoves >= 12, `Expected >= 12 moves, got ${metrics.totalMoves}`);

  const snapshots = manager.getSnapshots();
  assert.equal(snapshots.length, 6);
  assert.equal(snapshots[0].board.length, 20);

  // Scale down
  const scaledDown = await manager.scaleTo(2);
  assert.equal(scaledDown, 2);

  await manager.stopAll();
  assert.equal(manager.getMetrics().activeBots, 0);
});

test('LoadTestServer serves client HTML and health endpoint', async () => {
  const manager = new BotManager({
    binaryPath: process.execPath,
    args: [mockBotPath],
    thinkIntervalMs: 20,
  });
  const server = createLoadTestServer(manager);

  await new Promise((resolve) => server.listen(0, resolve));
  const { port } = server.address();

  const healthRes = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);

  const htmlRes = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.ok(html.includes('Cold Clear 2'));

  await manager.stopAll();
  await new Promise((resolve) => server.close(resolve));
});
