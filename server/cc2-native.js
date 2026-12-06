'use strict';
// ── Cold Clear 2 native engine (cc2-loadtest TBP wrapper) ────────────
// cc2-loadtest の ColdClear2Bot を既存 CC2Engine と同じインターフェースで
// 包み、server.js の _thinkCC2 からそのまま使えるようにする。
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const cc2Weights = require('./cc2-weights');

const LIB_PATH = path.join(__dirname, '..', 'cc2-loadtest', 'src', 'index.js');
const BINARY_PATH = process.env.CC2_BINARY_PATH
  || path.join(__dirname, '..', 'cc2-loadtest', 'bin', 'cold-clear-2');

let libPromise = null;
function loadLibrary() {
  if (!libPromise) {
    libPromise = import(pathToFileURL(LIB_PATH).href).catch((err) => {
      libPromise = null;
      throw err;
    });
  }
  return libPromise;
}

const configDir = path.join(os.tmpdir(), 'tetrix-cc2-configs');
function configArgs(cfg) {
  if (!cfg || !cfg.sig) return [];
  const json = cc2Weights.configJson(cfg.ov);
  if (!json) return [];
  try {
    fs.mkdirSync(configDir, { recursive: true });
    const file = path.join(configDir, `cc2_${cfg.sig.replace(/[^0-9a-zA-Z_.-]/g, '_')}.json`);
    if (!fs.existsSync(file)) fs.writeFileSync(file, json);
    return ['--config', file];
  } catch (e) {
    console.warn('[CC2] config write failed:', e.message);
    return [];
  }
}

class NativeCC2Engine {
  constructor(botName, cfg) {
    this.botName = botName;
    this.cfg = cfg || null;
    this.cfgSig = (cfg && cfg.sig) || '';
    this.bornAt = Date.now();
    this.out = [];
    this.ready = false;
    this.errored = null;
    this.bot = null;
    this._pending = [];
    this._sugToken = 0;
    this._disposed = false;
    this._initializing = true;
    this._init();
  }

  async _init() {
    try {
      if (!fs.existsSync(BINARY_PATH)) throw new Error(`binary not found: ${BINARY_PATH}`);
      const { ColdClear2Bot } = await loadLibrary();
      if (this._disposed) { this._initializing = false; return; }
      const bot = new ColdClear2Bot({
        binaryPath: BINARY_PATH,
        args: configArgs(this.cfg),
        requestTimeoutMs: 5000,
      });
      this.bot = bot;
      bot.on('error', (err) => {
        this.errored = String((err && err.message) || err);
        console.warn(`[CC2] ${this.botName}: ${this.errored}`);
      });
      bot.on('exit', ({ code, signal }) => {
        if (!this._disposed) this.errored = `process exited (code=${code}, signal=${signal})`;
      });
      bot.on('stderr', (text) => {
        const s = String(text).trim();
        if (s) console.warn(`[CC2] ${this.botName} stderr: ${s.slice(0, 300)}`);
      });
      await bot.init({});
      this._initializing = false;
      if (this._disposed) {
        try { await bot.quit(); } catch (e) {}
        return;
      }
      this.ready = true;
      console.log(`[CC2] ${this.botName}: native engine ready`);
      const pending = this._pending;
      this._pending = [];
      for (const msg of pending) this._dispatch(msg);
    } catch (e) {
      this._initializing = false;
      this.errored = String((e && e.message) || e);
      console.warn(`[CC2] init failed for ${this.botName}:`, this.errored);
      const bot = this.bot;
      this.bot = null;
      if (bot) { try { Promise.resolve(bot.quit()).catch(() => {}); } catch (err) {} }
    }
  }

  isReady() { return this.ready; }

  checkReady() { return this.ready; }

  _invalidate() {
    this._sugToken++;
    this.out = this.out.filter((o) => o.type !== 'suggestion');
  }

  send(msg) {
    if (this._disposed || this.errored) return;
    if (!this.ready || !this.bot) {
      this._pending.push(msg);
      return;
    }
    this._dispatch(msg);
  }

  _dispatch(msg) {
    const bot = this.bot;
    if (!bot) return;
    try {
      switch (msg.type) {
        case 'start':
          this._invalidate();
          bot.start(msg);
          break;
        case 'suggest': {
          const token = this._sugToken;
          if (bot.state !== 'calculating') return;
          bot.suggest().then((moves) => {
            if (this._disposed || this.bot !== bot || token !== this._sugToken) return;
            this.out.push({ type: 'suggestion', moves: Array.isArray(moves) ? moves : [] });
          }).catch((err) => {
            if (this._disposed || this.bot !== bot) return;
            this.errored = String((err && err.message) || err);
          });
          break;
        }
        case 'new_piece':
          this._invalidate();
          bot.newPiece(msg.piece);
          break;
        case 'play':
          this._invalidate();
          bot.play(msg.move);
          break;
        case 'stop':
          this._invalidate();
          bot.stop();
          break;
        default:
          break;
      }
    } catch (e) {
      this.errored = String((e && e.message) || e);
    }
  }

  takeSuggestion() {
    const i = this.out.findIndex((o) => o.type === 'suggestion');
    if (i < 0) return null;
    return this.out.splice(i, 1)[0];
  }

  clearSuggestions() {
    this._invalidate();
  }

  dispose() {
    this._disposed = true;
    this.ready = false;
    this.errored = 'disposed';
    this.out = [];
    this._pending = [];
    const bot = this.bot;
    if (bot && !this._initializing) {
      this.bot = null;
      try { Promise.resolve(bot.quit()).catch(() => {}); } catch (e) {}
    }
  }
}

module.exports = { NativeCC2Engine, loadLibrary, BINARY_PATH };
