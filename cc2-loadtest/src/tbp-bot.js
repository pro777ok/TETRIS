import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import readline from 'node:readline';

/**
 * Low-level Node.js wrapper around a single cold-clear-2 (TBP) process.
 * Communicates via JSON lines over stdin/stdout.
 */
export class ColdClear2Bot extends EventEmitter {
  /**
   * @param {object} options
   * @param {string} options.binaryPath Path to cold-clear-2 binary (or 'node' when using scriptArgs)
   * @param {string[]} [options.args=[]] Extra CLI args (e.g. path to mock script)
   * @param {number} [options.requestTimeoutMs=5000] Timeout for TBP responses
   */
  constructor({ binaryPath, args = [], requestTimeoutMs = 5000 } = {}) {
    super();
    if (!binaryPath) {
      throw new Error('binaryPath is required');
    }
    this.binaryPath = binaryPath;
    this.args = args;
    this.requestTimeoutMs = requestTimeoutMs;
    this.proc = null;
    this.rl = null;
    this.info = null;
    this.state = 'idle'; // idle | starting | ready | calculating | stopped
    this._pending = [];
  }

  async init(rules = {}) {
    if (this.proc) {
      throw new Error('Bot process already started');
    }

    this.state = 'starting';
    this.proc = spawn(this.binaryPath, this.args, {
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.proc.on('exit', (code, signal) => {
      this.state = 'stopped';
      this._rejectAll(new Error(`Bot process exited (code=${code}, signal=${signal})`));
      this.emit('exit', { code, signal });
    });

    this.proc.on('error', (err) => {
      this.state = 'stopped';
      this._rejectAll(err);
      this.emit('error', err);
    });

    this.proc.stderr.on('data', (chunk) => {
      this.emit('stderr', chunk.toString());
    });

    this.rl = readline.createInterface({ input: this.proc.stdout });
    this.rl.on('line', (line) => this._handleLine(line));

    // Wait for `info` from bot
    this.info = await this._waitFor(['info']);
    // Send `rules` and wait for `ready`
    this._send({ type: 'rules', ...rules });
    const reply = await this._waitFor(['ready', 'error']);
    if (reply.type === 'error') {
      throw new Error(`Bot rejected rules: ${reply.reason || 'unknown'}`);
    }
    this.state = 'ready';
    return this.info;
  }

  start(startMsg) {
    this._send({ type: 'start', ...startMsg });
    this.state = 'calculating';
  }

  async suggest() {
    if (this.state !== 'calculating') {
      throw new Error(`Cannot suggest in state: ${this.state}`);
    }
    this._send({ type: 'suggest' });
    const msg = await this._waitFor(['suggestion', 'error']);
    if (msg.type === 'error') {
      throw new Error(`Bot suggest error: ${msg.reason || 'unknown'}`);
    }
    return msg.moves || [];
  }

  play(move) {
    this._send({ type: 'play', move });
  }

  newPiece(piece) {
    this._send({ type: 'new_piece', piece });
  }

  stop() {
    if (this.proc && !this.proc.killed) {
      this._send({ type: 'stop' });
      this.state = 'ready';
    }
  }

  async quit() {
    if (!this.proc) return;
    try {
      this._send({ type: 'quit' });
    } catch {
      // ignore write error on closing pipe
    }
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.proc && !this.proc.killed) {
          this.proc.kill('SIGKILL');
        }
        resolve();
      }, 500);
      this.proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    this.rl?.close();
    this.proc = null;
    this.state = 'stopped';
  }

  _send(obj) {
    if (!this.proc || !this.proc.stdin.writable) {
      throw new Error('Bot stdin is not writable');
    }
    this.proc.stdin.write(JSON.stringify(obj) + '\n');
  }

  _handleLine(line) {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }

    const idx = this._pending.findIndex((p) => p.types.includes(msg.type));
    if (idx !== -1) {
      const [pending] = this._pending.splice(idx, 1);
      clearTimeout(pending.timer);
      pending.resolve(msg);
    } else {
      this.emit('message', msg);
    }
  }

  _waitFor(types) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this._pending.findIndex((p) => p.resolve === resolve);
        if (idx !== -1) this._pending.splice(idx, 1);
        reject(new Error(`Timeout waiting for TBP message: ${types.join('|')}`));
      }, this.requestTimeoutMs);

      this._pending.push({ types, resolve, reject, timer });
    });
  }

  _rejectAll(err) {
    while (this._pending.length > 0) {
      const p = this._pending.shift();
      clearTimeout(p.timer);
      p.reject(err);
    }
  }
}
