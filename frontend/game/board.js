export const TYPES = ['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg', '6.jpg'];

function randomTile() {
  return TYPES[Math.floor(Math.random() * TYPES.length)];
}

export function createBoard(rows, cols, blocked) {
  const b = [];
  for (let r = 0; r < rows; r++) {
    b[r] = [];
    for (let c = 0; c < cols; c++) {
      b[r][c] = blocked.some(([br, bc]) => br === r && bc === c)
        ? null
        : randomTile();
    }
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = b[r][c];
        if (!t) continue;
        if (c >= 2 && b[r][c-1] === t && b[r][c-2] === t) {
          b[r][c] = randomTile();
          changed = true;
        }
        if (r >= 2 && b[r-1][c] === t && b[r-2][c] === t) {
          b[r][c] = randomTile();
          changed = true;
        }
      }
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
  const gained = Math.floor(m.size * 100 * cascade);
  const next = resolve(nb, rows, cols, blocked, cascade + 1);
  return {
    board: next.board,
    gained: gained + next.gained,
    cascades: 1 + next.cascades
  };
}

export function hasMoves(board, rows, cols, blocked) {
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!board[r][c]) continue;
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const nr = r + dr, nc = c + dc;
        if (nr >= rows || nc >= cols || !board[nr][nc]) continue;
        const test = board.map(row => [...row]);
        [test[r][c], test[nr][nc]] = [test[nr][nc], test[r][c]];
        if (findMatches(test, rows, cols).size > 0) return true;
      }
    }
  }
  return false;
}