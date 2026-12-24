import assert from 'node:assert/strict';
import test from 'node:test';
import { createBoard, findMatches, hasMoves, resolve } from '../../frontend/game/board.js';
import { LEVELS } from '../../frontend/game/levels.js';
import { calculateScore, getStars } from '../../frontend/game/scoring.js';

test('all levels start with an available move and no existing matches', () => {
  for (const { rows, cols, blocked } of LEVELS) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const board = createBoard(rows, cols, blocked);
      assert.equal(findMatches(board, rows, cols).size, 0);
      assert.ok(hasMoves(board, rows, cols));
      for (const [row, col] of blocked) assert.equal(board[row][col], null);
    }
  }
});

test('gravity fills cells below a blocked tile', () => {
  const board = [
    ['4.jpg', '5.jpg', '6.jpg'],
    [null, '4.jpg', '5.jpg'],
    ['1.jpg', '2.jpg', '3.jpg'],
    ['2.jpg', '3.jpg', '4.jpg'],
    ['2.jpg', '2.jpg', '2.jpg']
  ];
  const { board: resolved, gained } = resolve(board, 5, 3, [[1, 0]]);
  assert.ok(gained >= 300);
  assert.equal(resolved[1][0], null);
  assert.ok(resolved[2][0]);
  assert.ok(resolved[3][0]);
  assert.ok(resolved[4][0]);
  assert.equal(findMatches(resolved, 5, 3).size, 0);
});

test('the displayed cascade multiplier and star thresholds match the scoring rules', () => {
  assert.deepEqual([1, 2, 3].map(cascade => calculateScore(3, cascade)), [300, 450, 600]);
  assert.deepEqual([799, 800, 1199, 1200, 1599, 1600].map(score => getStars(score, 800)),
    [0, 1, 1, 2, 2, 3]);
});
