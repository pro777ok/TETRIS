import { BotManager } from '../src/index.js';

// Example: Using cc2-loadtest directly as a Node.js library
const manager = new BotManager({
  binaryPath: './bin/cold-clear-2', // Compiled from https://github.com/chouhy/cold-clear-2.git
  thinkIntervalMs: 30,
  maxBots: 32,
});

await manager.scaleTo(8); // Spawn 8 bots playing continuously on the server

const timer = setInterval(() => {
  console.log(manager.getMetrics());
}, 1000);

setTimeout(async () => {
  clearInterval(timer);
  await manager.stopAll();
}, 10000);
