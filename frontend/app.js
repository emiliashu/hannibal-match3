import { req, setTokens } from './api.js';
import { initAuth, translateError } from './ui/auth.js';
import { renderLevels } from './ui/levels.js';
import { loadLeaderboard } from './ui/leaderboard.js';
import { createBoard, findMatches, resolve, hasMoves } from './game/board.js';
import { getStars } from './game/scoring.js';

const $ = id => document.getElementById(id);

const state = {
  user: null,
  level: null,
  board: [],
  score: 0,
  moves: 0,
  selected: null,
  busy: false,
  progress: null
};

let msgTimer = null;
function showError(text) {
  const el = $('msg');
  el.textContent = text;
  el.classList.remove('hidden');
  if (msgTimer) clearTimeout(msgTimer);
  msgTimer = setTimeout(() => el.classList.add('hidden'), 4000);
}
function clearError() {
  const el = $('msg');
  el.classList.add('hidden');
  el.textContent = '';
  if (msgTimer) { clearTimeout(msgTimer); msgTimer = null; }
}

function show(name) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  $('screen-' + name).classList.add('active');
}

function cellSizeForLevel(levelId) {
  if (levelId <= 3) return 84;
  if (levelId <= 6) return 68;
  return 56;
}

function applyBoardSize(level) {
  const size = cellSizeForLevel(level.id);
  const board = $('board');
  board.style.gridTemplateColumns = `repeat(${level.cols}, ${size}px)`;
  board.style.gridAutoRows = `${size}px`;
}

function normalizeStars(stars) {
  if (!stars) return {};
  if (Array.isArray(stars)) {
    const obj = {};
    stars.forEach((v, i) => {
      if (i >= 1 && Number(v) > 0) obj[String(i)] = Number(v);
    });
    return obj;
  }
  if (typeof stars === 'string') {
    try { return normalizeStars(JSON.parse(stars)); } catch { return {}; }
  }
  if (typeof stars === 'object') {
    const obj = {};
    for (const [k, v] of Object.entries(stars)) {
      const n = Number(v);
      if (!Number.isNaN(n) && n > 0) obj[String(k)] = n;
    }
    return obj;
  }
  return {};
}

function normalizeProgress(p) {
  return {
    current_level: Number(p?.current_level || 1),
    best_score: Number(p?.best_score || 0),
    stars_json: normalizeStars(p?.stars_json)
  };
}

function updateSidebar() {
  $('user').textContent = state.user || '—';
  const p = normalizeProgress(state.progress);
  $('bestScore').textContent = p.best_score;
  const done = Object.values(p.stars_json).filter(v => Number(v) > 0).length;
  $('levelsDone').textContent = `${done} / 10`;
}

async function refreshProgress() {
  try {
    const p = await req('/progress');
    state.progress = normalizeProgress(p);
  } catch {
    state.progress = normalizeProgress(state.progress);
  }
  updateSidebar();
}

async function afterLogin(username) {
  state.user = username;
  $('sidebar').classList.remove('hidden');
  $('rules').classList.remove('hidden');
  clearError();
  await refreshProgress();
  renderLevels($('levels'), state.progress, startLevel);
  show('levels');
}

function updateHud() {
  $('hudScore').textContent = state.score;
  $('hudMoves').textContent = state.moves;
}

function renderBoard() {
  const el = $('board');
  el.innerHTML = '';
  const { rows, cols, blocked } = state.level;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = document.createElement('div');
      d.className = 'cell';
      const isBlocked = blocked.some(([br, bc]) => br === r && bc === c);
      if (isBlocked) {
        d.classList.add('blocked');
      } else {
        const tile = state.board[r][c];
        if (tile) {
          const img = document.createElement('img');
          img.src = `img/${tile}`;
          img.alt = tile;
          img.draggable = false;
          d.appendChild(img);
        }
        if (state.selected && state.selected[0] === r && state.selected[1] === c) {
          d.classList.add('sel');
        }
        d.onclick = () => onCellClick(r, c);
      }
      el.appendChild(d);
    }
  }
}

function onCellClick(r, c) {
  if (state.busy || state.moves <= 0) return;
  if (!state.selected) {
    state.selected = [r, c];
    renderBoard();
    return;
  }
  const [sr, sc] = state.selected;
  if (sr === r && sc === c) {
    state.selected = null;
    renderBoard();
    return;
  }
  if (Math.abs(sr - r) + Math.abs(sc - c) !== 1) {
    state.selected = [r, c];
    renderBoard();
    return;
  }
  const { rows, cols } = state.level;
  const b = state.board.map(x => [...x]);
  [b[sr][sc], b[r][c]] = [b[r][c], b[sr][sc]];
  if (findMatches(b, rows, cols).size === 0) {
    state.selected = null;
    renderBoard();
    showError('Нет совпадений — попробуйте другую комбинацию');
    return;
  }
  state.board = b;
  state.selected = null;
  state.moves--;
  state.busy = true;
  animateResolve();
}

async function animateResolve() {
  const { rows, cols, blocked } = state.level;
  const res = resolve(state.board, rows, cols, blocked);
  state.board = res.board;
  state.score += res.gained;
  if (!hasMoves(state.board, rows, cols, blocked)) {
    state.board = createBoard(rows, cols, blocked);
    showError('Нет доступных ходов — поле перемешано');
  }
  updateHud();
  renderBoard();
  state.busy = false;
  if (state.score >= state.level.goal) {
    await finishLevel(true);
  } else if (state.moves <= 0) {
    await finishLevel(false);
  }
}

async function finishLevel(win) {
  state.busy = true;
  const stars = win ? getStars(state.score, state.level.goal) : 0;
  const cur = { ...normalizeStars(state.progress?.stars_json) };
  if (stars > Number(cur[String(state.level.id)] || 0)) {
    cur[String(state.level.id)] = stars;
  }
  try {
    await req('/progress', {
      method: 'PUT',
      body: JSON.stringify({ level: state.level.id, score: state.score, stars: cur })
    });
    await refreshProgress();
    renderLevels($('levels'), state.progress, startLevel);
  } catch (e) {
    showError(translateError(e.message));
  }
  if (win) {
    showError(`Победа! ${state.score} очков, ${'⭐'.repeat(stars)}`);
  } else {
    showError(`Ходы закончились. Набрано ${state.score} очков из ${state.level.goal}`);
  }
  setTimeout(() => {
    renderLevels($('levels'), state.progress, startLevel);
    show('levels');
    state.busy = false;
  }, 1800);
}

function startLevel(level) {
  clearError();
  state.level = level;
  const { rows, cols, blocked } = level;
  state.board = createBoard(rows, cols, blocked);
  if (!hasMoves(state.board, rows, cols, blocked)) {
    state.board = createBoard(rows, cols, blocked);
  }
  state.score = 0;
  state.moves = level.moves;
  state.selected = null;
  state.busy = false;
  $('hudLevel').textContent = level.id;
  $('hudGoal').textContent = level.goal;
  applyBoardSize(level);
  updateHud();
  renderBoard();
  show('game');
}

$('btnLeader').onclick = () => {
  clearError();
  show('leader');
  loadLeaderboard($('leaderTable'), showError);
};
$('btnBackFromLeader').onclick = () => { clearError(); show('levels'); };
$('btnBackToLevels').onclick = () => {
  clearError();
  renderLevels($('levels'), state.progress, startLevel);
  show('levels');
};
$('btnLogout').onclick = async () => {
  try { await req('/auth/logout', { method: 'POST' }); } catch {}
  setTokens('', '');
  localStorage.removeItem('username');
  state.user = null;
  state.progress = null;
  $('sidebar').classList.add('hidden');
  $('rules').classList.add('hidden');
  show('auth');
  clearError();
};

initAuth({ onLogin: afterLogin, showError, clearError });

(async function init() {
  const savedUser = localStorage.getItem('username');
  if (savedUser) {
    const p = await req('/progress').catch(() => null);
    if (p) await afterLogin(savedUser);
  }
})();