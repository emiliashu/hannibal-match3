import { calculateScore } from './scoring.js';

export const TYPES = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'];

function randomTile() {
  return TYPES[Math.floor(Math.random() * TYPES.length)];
}

export function createBoard(rows, cols, blocked) {
  let board;
  do {
    board = generateBoard(rows, cols, blocked);
  } while (!hasMoves(board, rows, cols));
  return board;
}

function generateBoard(rows, cols, blocked) {
  const b = [];
  for (let r = 0; r < rows; r++) {
    b[r] = [];
    for (let c = 0; c < cols; c++) {
      if (blocked.some(([br, bc]) => br === r && bc === c)) {
        b[r][c] = null;
        continue;
      }
      const horizontal = c >= 2 && b[r][c - 1] === b[r][c - 2] ? b[r][c - 1] : null;
      const vertical = r >= 2 && b[r - 1][c] === b[r - 2][c] ? b[r - 1][c] : null;
      const options = TYPES.filter(tile => tile !== horizontal && tile !== vertical);
      b[r][c] = options[Math.floor(Math.random() * options.length)];
    }
  }
  return b;
}

export function findMatches(board, rows, cols) {
  const m = new Set();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 2; c++) {
      const t = board[r][c];
      if (!t) continue;
      if (board[r][c+1] === t && board[r][c+2] === t) {
        let end = c + 2;
        while (end + 1 < cols && board[r][end+1] === t) end++;
        for (let i = c; i <= end; i++) m.add(`${r},${i}`);
        c = end;
      }
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 2; r++) {
      const t = board[r][c];
      if (!t) continue;
      if (board[r+1][c] === t && board[r+2][c] === t) {
        let end = r + 2;
        while (end + 1 < rows && board[end+1][c] === t) end++;
        for (let i = r; i <= end; i++) m.add(`${i},${c}`);
        r = end;
      }
    }
  }
  return m;
}

export function resolve(board, rows, cols, blocked, cascade = 1) {
  const m = findMatches(board, rows, cols);
  if (m.size === 0) return { board, gained: 0, cascades: 0 };
  const nb = board.map(row => [...row]);
  for (const k of m) {
    const [r, c] = k.split(',').map(Number);
    nb[r][c] = null;
  }
  for (let c = 0; c < cols; c++) {
    let write = rows - 1;
    for (let r = rows - 1; r >= 0; r--) {
      if (blocked.some(([br, bc]) => br === r && bc === c)) {
        for (let empty = write; empty > r; empty--) nb[empty][c] = randomTile();
        write = r - 1;
        continue;
      }
      if (nb[r][c] !== null) {
        nb[write][c] = nb[r][c];
        if (write !== r) nb[r][c] = null;
        write--;
      }
    }
    for (let r = write; r >= 0; r--) {
      if (!blocked.some(([br, bc]) => br === r && bc === c)) {
        nb[r][c] = randomTile();
      }
    }
  }
  const gained = calculateScore(m.size, cascade);
  const next = resolve(nb, rows, cols, blocked, cascade + 1);
  return {
    board: next.board,
    gained: gained + next.gained,
    cascades: 1 + next.cascades
  };
}

export function hasMoves(board, rows, cols) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!board[r][c]) continue;
      if (c + 1 < cols && board[r][c + 1] && createsMatch(board, r, c, r, c + 1)) return true;
      if (r + 1 < rows && board[r + 1][c] && createsMatch(board, r, c, r + 1, c)) return true;
    }
  }
  return false;
}

// A settled board has no matches, so any new line must cross a swapped cell.
function createsMatch(board, r, c, nr, nc) {
  const first = board[r][c];
  const second = board[nr][nc];
  if (first === second) return false;
  const tileAt = (row, col) => {
    if (row === r && col === c) return second;
    if (row === nr && col === nc) return first;
    return board[row]?.[col];
  };
  return matchesAt(tileAt, r, c, second) || matchesAt(tileAt, nr, nc, first);
}

function matchesAt(tileAt, r, c, tile) {
  const left = tileAt(r, c - 1) === tile;
  const right = tileAt(r, c + 1) === tile;
  if ((left && right) || (left && tileAt(r, c - 2) === tile) ||
      (right && tileAt(r, c + 2) === tile)) return true;
  const up = tileAt(r - 1, c) === tile;
  const down = tileAt(r + 1, c) === tile;
  return (up && down) || (up && tileAt(r - 2, c) === tile) ||
    (down && tileAt(r + 2, c) === tile);
}

export function canSwap(board, from, to) {
  const [r, c] = from;
  const [nr, nc] = to;
  return Boolean(board[r]?.[c] && board[nr]?.[nc]) && Math.abs(r - nr) + Math.abs(c - nc) === 1;
}

export function swapForMatch(board, rows, cols, from, to) {
  if (!canSwap(board, from, to)) return null;
  const [r, c] = from;
  const [nr, nc] = to;
  if (!createsMatch(board, r, c, nr, nc)) return null;
  const next = board.map(row => [...row]);
  [next[r][c], next[nr][nc]] = [next[nr][nc], next[r][c]];
  return next;
}
