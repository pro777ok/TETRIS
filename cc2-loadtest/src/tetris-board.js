/**
 * TBP (Tetris Bot Protocol) compliant 10x40 board simulator with 7-bag randomizer.
 */

export const PIECES = ['I', 'O', 'T', 'L', 'J', 'S', 'Z'];
export const BOARD_WIDTH = 10;
export const BOARD_HEIGHT = 40;
export const VISIBLE_HEIGHT = 20;

// Relative mino offsets (dx, dy) from TBP piece center.
// +x is right, +y is up (y=0 is bottom row).
const PIECE_OFFSETS = {
  T: {
    north: [[0, 0], [-1, 0], [1, 0], [0, 1]],
    east: [[0, 0], [0, 1], [0, -1], [1, 0]],
    south: [[0, 0], [-1, 0], [1, 0], [0, -1]],
    west: [[0, 0], [0, 1], [0, -1], [-1, 0]],
  },
  L: {
    north: [[0, 0], [-1, 0], [1, 0], [1, 1]],
    east: [[0, 0], [0, 1], [0, -1], [1, -1]],
    south: [[0, 0], [-1, 0], [1, 0], [-1, -1]],
    west: [[0, 0], [0, 1], [0, -1], [-1, 1]],
  },
  J: {
    north: [[0, 0], [-1, 0], [1, 0], [-1, 1]],
    east: [[0, 0], [0, 1], [0, -1], [1, 1]],
    south: [[0, 0], [-1, 0], [1, 0], [1, -1]],
    west: [[0, 0], [0, 1], [0, -1], [-1, -1]],
  },
  S: {
    north: [[0, 0], [-1, 0], [0, 1], [1, 1]],
    east: [[0, 0], [0, 1], [1, 0], [1, -1]],
    south: [[0, 0], [1, 0], [0, -1], [-1, -1]],
    west: [[0, 0], [0, -1], [-1, 0], [-1, 1]],
  },
  Z: {
    north: [[0, 0], [1, 0], [0, 1], [-1, 1]],
    east: [[0, 0], [0, -1], [1, 0], [1, 1]],
    south: [[0, 0], [-1, 0], [0, -1], [1, -1]],
    west: [[0, 0], [0, 1], [-1, 0], [-1, -1]],
  },
  O: {
    north: [[0, 0], [1, 0], [0, 1], [1, 1]],
    east: [[0, 0], [1, 0], [0, -1], [1, -1]],
    south: [[0, 0], [-1, 0], [0, -1], [-1, -1]],
    west: [[0, 0], [-1, 0], [0, 1], [-1, 1]],
  },
  I: {
    north: [[-1, 0], [0, 0], [1, 0], [2, 0]],
    east: [[0, 1], [0, 0], [0, -1], [0, -2]],
    south: [[-2, 0], [-1, 0], [0, 0], [1, 0]],
    west: [[0, 2], [0, 1], [0, 0], [0, -1]],
  },
};

export function getPieceCells(type, x, y, orientation) {
  const offsets = PIECE_OFFSETS[type]?.[orientation];
  if (!offsets) {
    throw new Error(`Invalid piece or orientation: ${type} / ${orientation}`);
  }
  return offsets.map(([dx, dy]) => [x + dx, y + dy]);
}

function createShuffledBag() {
  const bag = [...PIECES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

export class TetrisBoard {
  constructor(queueSize = 6) {
    this.queueSize = queueSize;
    this.reset();
  }

  reset() {
    this.board = Array.from({ length: BOARD_HEIGHT }, () =>
      Array(BOARD_WIDTH).fill(null)
    );
    this.bag = [];
    this.queue = [];
    this.hold = null;
    this.combo = 0;
    this.backToBack = false;
    this.linesCleared = 0;
    this.piecesPlaced = 0;
    this._refillQueue();
  }

  _nextFromBag() {
    if (this.bag.length === 0) {
      this.bag = createShuffledBag();
    }
    return this.bag.pop();
  }

  _refillQueue() {
    while (this.queue.length < this.queueSize) {
      this.queue.push(this._nextFromBag());
    }
  }

  isInside(x, y) {
    return x >= 0 && x < BOARD_WIDTH && y >= 0 && y < BOARD_HEIGHT;
  }

  canPlace(type, x, y, orientation) {
    const cells = getPieceCells(type, x, y, orientation);
    return cells.every(([cx, cy]) => this.isInside(cx, cy) && this.board[cy][cx] === null);
  }

  /**
   * Applies a TBP move `{ location: { type, orientation, x, y }, spin }`.
   * Returns `{ valid, newPiece, cleared, topOut }`.
   */
  applyMove(move) {
    const { location, spin = 'none' } = move;
    const { type, orientation, x, y } = location;

    const current = this.queue[0];
    const usedHold = type !== current;

    if (usedHold) {
      if (this.hold === null) {
        // First hold: current goes to hold, queue[1] must match placed type
        if (this.queue[1] !== type) {
          return { valid: false, newPiece: null, cleared: 0, topOut: false };
        }
        this.hold = current;
        this.queue.shift(); // remove current
        this.queue.shift(); // remove placed piece
      } else {
        // Swap hold with current
        if (this.hold !== type) {
          return { valid: false, newPiece: null, cleared: 0, topOut: false };
        }
        this.hold = current;
        this.queue.shift();
      }
    } else {
      this.queue.shift();
    }

    if (!this.canPlace(type, x, y, orientation)) {
      return { valid: false, newPiece: null, cleared: 0, topOut: true };
    }

    const cells = getPieceCells(type, x, y, orientation);
    let toppedOut = true;
    for (const [cx, cy] of cells) {
      this.board[cy][cx] = type;
      if (cy < VISIBLE_HEIGHT) toppedOut = false;
    }

    // Clear full lines
    let cleared = 0;
    for (let row = BOARD_HEIGHT - 1; row >= 0; row--) {
      if (this.board[row].every((cell) => cell !== null)) {
        this.board.splice(row, 1);
        this.board.push(Array(BOARD_WIDTH).fill(null));
        cleared++;
      }
    }

    if (cleared > 0) {
      this.combo += 1;
      const isDifficult = cleared === 4 || (spin !== 'none' && type === 'T');
      this.backToBack = isDifficult;
    } else {
      this.combo = 0;
    }

    this.linesCleared += cleared;
    this.piecesPlaced += 1;

    // Check if spawn area (row 20, cols 3..6) is blocked
    const spawnBlocked =
      toppedOut || [3, 4, 5, 6].some((cx) => this.board[19][cx] !== null && this.board[20][cx] !== null);

    // Replenish queue so TBP always receives `new_piece`
    const addedPieces = [];
    while (this.queue.length < this.queueSize) {
      const p = this._nextFromBag();
      this.queue.push(p);
      addedPieces.push(p);
    }

    return {
      valid: true,
      addedPieces,
      cleared,
      topOut: spawnBlocked,
    };
  }

  toTbpStartMessage() {
    return {
      type: 'start',
      hold: this.hold,
      queue: [...this.queue],
      combo: this.combo,
      back_to_back: this.backToBack,
      board: this.board.map((row) => [...row]),
    };
  }

  getVisibleSnapshot() {
    // Rows 0..19 (bottom to top), reversed for top-to-bottom rendering
    return this.board.slice(0, VISIBLE_HEIGHT).reverse().map((row) =>
      row.map((cell) => (cell ? cell : ''))
    );
  }
}
