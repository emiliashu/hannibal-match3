export const LEVELS = [
  { id: 1,  cols: 4, rows: 4, moves: 18, goal: 800,  blocked: [] },
  { id: 2,  cols: 5, rows: 5, moves: 20, goal: 1500, blocked: [] },
  { id: 3,  cols: 6, rows: 6, moves: 22, goal: 2500, blocked: [[2,2],[2,3],[3,2],[3,3]] },
  { id: 4,  cols: 6, rows: 6, moves: 24, goal: 3200, blocked: [] },
  { id: 5,  cols: 7, rows: 7, moves: 26, goal: 4000, blocked: [[0,0],[0,6],[6,0],[6,6]] },
  { id: 6,  cols: 7, rows: 7, moves: 28, goal: 4800, blocked: [] },
  { id: 7,  cols: 8, rows: 8, moves: 30, goal: 5600, blocked: [[0,0],[0,7],[7,0],[7,7]] },
  { id: 8,  cols: 8, rows: 8, moves: 30, goal: 6500, blocked: [] },
  { id: 9,  cols: 8, rows: 8, moves: 32, goal: 7500, blocked: [[2,2],[2,5],[5,2],[5,5]] },
  { id: 10, cols: 8, rows: 8, moves: 35, goal: 9000, blocked: [] }
];