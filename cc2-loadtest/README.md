# cc2-loadtest

`https://github.com/chouhy/cold-clear-2.git` を **サーバー側で複数体同時稼働** させ、クライアント（ブラウザ）から負荷テスト・死活監視ができる **Node.js ライブラリ + 負荷テストサーバー** です。

## なぜ Rust ネイティブ + TBP (Node.js `child_process`) 構成か

`cold-clear-2` は Rust のマルチスレッド探索（`std::thread`）とビットボードを使うため、WASM 化するとスレッドや乱数クレートのパッチが必要になります。一方、本プロジェクトでは `cold-clear-2` が標準実装している **TBP (Tetris Bot Protocol)** を Node.js からプロセス単位で制御するため、**リポジトリ無改造・全CPUコア並列**で複数 bot を安定稼働できます。

## セットアップ（ローカル / サーバー環境）

1. Rust (`cargo`) と Node.js 18+ を用意します。
2. `cold-clear-2` をクローン＆リリースビルドします：
   ```bash
   chmod +x setup.sh
   ./setup.sh
   ```
3. 負荷テストサーバーを起動します：
   ```bash
   npm start
   ```
   （Rust バイナリなしで動作確認したい場合は `npm run start:mock` を実行してください）
4. ブラウザで `http://localhost:3000` を開き、Bot 数と Think Interval (ms) を指定してテストします。

## Node.js ライブラリとしての利用

```js
import { BotManager } from 'cc2-loadtest';

const manager = new BotManager({
  binaryPath: './bin/cold-clear-2',
  thinkIntervalMs: 50,
  maxBots: 32,
});

await manager.scaleTo(10); // サーバー上で10体のbotを連続プレイ開始
console.log(manager.getMetrics());
await manager.stopAll();
```
