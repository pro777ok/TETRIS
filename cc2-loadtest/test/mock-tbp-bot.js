#!/usr/bin/env node
/**
 * Minimal TBP-compliant mock bot for testing the Node.js library and load-test server
 * without requiring the compiled Rust binary.
 */
import readline from 'node:readline';
import { getPieceCells, BOARD_WIDTH, BOARD_HEIGHT } from '../src/tetris-board.js';

const rl = readline.createInterface({ input: process.stdin });
let board = null;
let queue = [];

function send(obj) {
  process.stdout.write(JSON.stringify(obj) + '\n');
}

function canPlace(type, x, y, orientation) {
  return getPieceCells(type, x, y, orientation).every(
    ([cx, cy]) => cx >= 0 && cx < BOARD_WIDTH && cy >= 0 && cy < BOARD_HEIGHT && board[cy][cx] === null
  );
}

function findDropY(type, x, orientation) {
  for (let y = 22; y >= 0; y--) {
    if (!canPlace(type, x, y, orientation)) {
      const landY = y + 1;
      return canPlace(type, x, landY, orientation) ? landY : null;
    }
  }
  return canPlace(type, x, 0, orientation) ? 0 : null;
}

function pickBestMove(piece) {
  const orientations = ['north', 'east', 'south', 'west'];
  let best = null;
  let bestScore = Infinity;

  for (const orientation of orientations) {
    for (let x = 0; x < BOARD_WIDTH; x++) {
      const y = findDropY(piece, x, orientation);
      if (y === null) continue;
      // Simple heuristic: prefer lower y
      const score = y * 10 + Math.abs(x - 4);
      if (score < bestScore) {
        bestScore = score;
        best = { location: { type: piece, orientation, x, y }, spin: 'none' };
      }
    }
  }
  return best;
}

function applyLocalMove(move) {
  const { type, orientation, x, y } = move.location;
  queue.shift();
  for (const [cx, cy] of getPieceCells(type, x, y, orientation)) {
    board[cy][cx] = type;
  }
  for (let row = BOARD_HEIGHT - 1; row >= 0; row--) {
    if (board[row].every((c) => c !== null)) {
      board.splice(row, 1);
      board.push(Array(BOARD_WIDTH).fill(null));
    }
  }
}

send({ type: 'info', name: 'mock-tbp-bot', version: '1.0.0', author: 'cc2-loadtest', features: [] });

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  const msg = JSON.parse(trimmed);

  switch (msg.type) {
    case 'rules':
      send({ type: 'ready' });
      break;
    case 'start':
      board = msg.board.map((r) => [...r]);
      queue = [...msg.queue];
      break;
    case 'suggest': {
      const piece = queue[0];
      const move = piece ? pickBestMove(piece) : null;
      send({ type: 'suggestion', moves: move ? [move] : [] });
      break;
    }
    case 'play':
      if (msg.move) applyLocalMove(msg.move);
      break;
    case 'new_piece':
      queue.push(msg.piece);
      break;
    case 'stop':
      break;
    case 'quit':
      process.exit(0);
      break;
  }
});
