import { EventEmitter } from 'node:events';
import os from 'node:os';
import { ColdClear2Bot } from './tbp-bot.js';
import { TetrisBoard } from './tetris-board.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs a single ColdClear2Bot in an endless play loop on the server.
 * Automatically resets the board and sends a new `start` on top-out.
 */
export class BotRunner extends EventEmitter {
  constructor(id, options) {
    super();
    this.id = id;
    this.options = options;
    this.board = new TetrisBoard(options.queueSize ?? 6);
    this.bot = new ColdClear2Bot({
      binaryPath: options.binaryPath,
      args: options.args,
      requestTimeoutMs: options.requestTimeoutMs ?? 5000,
    });
    this.running = false;
    this.gamesPlayed = 0;
    this.totalMoves = 0;
    this.totalLines = 0;
    this.lastLatencyMs = 0;
    this.avgLatencyMs = 0;
    this.errorCount = 0;
    this._loopPromise = null;
  }

  async start() {
    if (this.running) return;
    await this.bot.init(this.options.rules ?? {});
    this.running = true;
    this._loopPromise = this._runLoop();
  }

  async stop() {
    this.running = false;
    try {
      this.bot.stop();
      await this.bot.quit();
    } catch {
      // ignore cleanup errors
    }
    if (this._loopPromise) {
      await this._loopPromise.catch(() => {});
    }
  }

  async _runLoop() {
    this.board.reset();
    this.bot.start(this.board.toTbpStartMessage());

    while (this.running) {
      const thinkMs = this.options.getThinkIntervalMs();
      if (thinkMs > 0) {
        await sleep(thinkMs);
      }
      if (!this.running) break;

      const t0 = performance.now();
      let moves;
      try {
        moves = await this.bot.suggest();
      } catch (err) {
        if (!this.running) break;
        this.errorCount++;
        this.emit('botError', { id: this.id, error: err.message });
        await sleep(200);
        continue;
      }
      const latency = performance.now() - t0;
      this.lastLatencyMs = latency;
      this.avgLatencyMs =
        this.totalMoves === 0
          ? latency
          : this.avgLatencyMs * 0.9 + latency * 0.1;

      if (!moves || moves.length === 0) {
        this._restartGame();
        continue;
      }

      // Pick the first valid suggested move
      let played = false;
      for (const move of moves) {
        const res = this.board.applyMove(move);
        if (res.valid) {
          this.totalMoves++;
          this.totalLines += res.cleared;
          if (res.topOut) {
            this._restartGame();
          } else {
            this.bot.play(move);
            for (const p of res.addedPieces) {
              this.bot.newPiece(p);
            }
          }
          played = true;
          break;
        }
      }

      if (!played) {
        this._restartGame();
      }
    }
  }

  _restartGame() {
    this.gamesPlayed++;
    this.bot.stop();
    this.board.reset();
    this.bot.start(this.board.toTbpStartMessage());
  }

  getSnapshot() {
    return {
      id: this.id,
      gamesPlayed: this.gamesPlayed,
      totalMoves: this.totalMoves,
      totalLines: this.totalLines,
      combo: this.board.combo,
      backToBack: this.board.backToBack,
      hold: this.board.hold,
      queue: this.board.queue.slice(0, 5),
      lastLatencyMs: Number(this.lastLatencyMs.toFixed(2)),
      avgLatencyMs: Number(this.avgLatencyMs.toFixed(2)),
      board: this.board.getVisibleSnapshot(),
    };
  }
}

/**
 * Manages a pool of ColdClear2Bot runners on the server for load testing.
 */
export class BotManager extends EventEmitter {
  /**
   * @param {object} options
   * @param {string} options.binaryPath Path to cold-clear-2 executable (or 'node' for mock)
   * @param {string[]} [options.args=[]] Extra args passed to binaryPath
   * @param {number} [options.thinkIntervalMs=50] Delay between moves per bot (ms)
   * @param {number} [options.maxBots=64] Safety cap for concurrent bots
   * @param {number} [options.queueSize=6] Next queue length
   */
  constructor({
    binaryPath,
    args = [],
    thinkIntervalMs = 50,
    maxBots = 64,
    queueSize = 6,
  } = {}) {
    super();
    if (!binaryPath) {
      throw new Error('BotManager requires binaryPath');
    }
    this.binaryPath = binaryPath;
    this.args = args;
    this.thinkIntervalMs = thinkIntervalMs;
    this.maxBots = maxBots;
    this.queueSize = queueSize;
    this.runners = new Map();
    this._nextId = 1;
    this._prevTotalMoves = 0;
    this._prevMetricsTs = Date.now();
    this._lastMps = 0;
  }

  setThinkIntervalMs(ms) {
    this.thinkIntervalMs = Math.max(0, Number(ms) || 0);
  }

  async spawnBot() {
    if (this.runners.size >= this.maxBots) {
      throw new Error(`Max bot limit reached (${this.maxBots})`);
    }
    const id = this._nextId++;
    const runner = new BotRunner(id, {
      binaryPath: this.binaryPath,
      args: this.args,
      queueSize: this.queueSize,
      getThinkIntervalMs: () => this.thinkIntervalMs,
    });
    runner.on('botError', (payload) => this.emit('botError', payload));
    this.runners.set(id, runner);
    try {
      await runner.start();
    } catch (err) {
      this.runners.delete(id);
      throw err;
    }
    return id;
  }

  async removeBot(id) {
    const runner = this.runners.get(id);
    if (!runner) return false;
    this.runners.delete(id);
    await runner.stop();
    return true;
  }

  async scaleTo(targetCount) {
    const clamped = Math.max(0, Math.min(this.maxBots, Math.floor(targetCount)));
    const current = this.runners.size;

    if (clamped > current) {
      const toAdd = clamped - current;
      const tasks = Array.from({ length: toAdd }, () => this.spawnBot());
      await Promise.all(tasks);
    } else if (clamped < current) {
      const ids = Array.from(this.runners.keys()).slice(clamped);
      await Promise.all(ids.map((id) => this.removeBot(id)));
    }
    return this.runners.size;
  }

  async stopAll() {
    const runners = Array.from(this.runners.values());
    this.runners.clear();
    await Promise.all(runners.map((r) => r.stop()));
  }

  getMetrics() {
    const now = Date.now();
    const dtSec = Math.max(0.001, (now - this._prevMetricsTs) / 1000);

    let totalMoves = 0;
    let totalLines = 0;
    let totalGames = 0;
    let latencySum = 0;

    for (const r of this.runners.values()) {
      totalMoves += r.totalMoves;
      totalLines += r.totalLines;
      totalGames += r.gamesPlayed;
      latencySum += r.avgLatencyMs;
    }

    if (dtSec >= 0.4) {
      const deltaMoves = Math.max(0, totalMoves - this._prevTotalMoves);
      this._lastMps = deltaMoves / dtSec;
      this._prevTotalMoves = totalMoves;
      this._prevMetricsTs = now;
    }

    const activeBots = this.runners.size;
    const mem = process.memoryUsage();
    const loadAvg = os.loadavg();

    return {
      activeBots,
      thinkIntervalMs: this.thinkIntervalMs,
      movesPerSec: Number(this._lastMps.toFixed(1)),
      avgLatencyMs:
        activeBots > 0 ? Number((latencySum / activeBots).toFixed(2)) : 0,
      totalMoves,
      totalLines,
      totalGames,
      serverRssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
      cpuLoad1m: Number(loadAvg[0].toFixed(2)),
      cpuCores: os.cpus().length,
    };
  }

  getSnapshots(limit = 24) {
    const out = [];
    for (const r of this.runners.values()) {
      out.push(r.getSnapshot());
      if (out.length >= limit) break;
    }
    return out;
  }
}
