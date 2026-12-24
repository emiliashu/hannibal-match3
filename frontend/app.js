import { req, setTokens } from './api.js';
import { initAuth, translateError } from './ui/auth.js';
import { renderLevels } from './ui/levels.js';
import { loadLeaderboard } from './ui/leaderboard.js';

const $ = id => document.getElementById(id);

const state = {
  user: null,
  level: null,
  board: [],
  score: 0,
  moves: 0,
  selected: null,
  busy: false,
  progress: null,
  game: null,
  pendingMove: null,
  starting: false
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
  board.style.setProperty('--columns', level.cols);
  board.style.setProperty('--cell-size', `${size}px`);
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

async function afterLogin(username, savedProgress) {
  state.user = username;
  $('sidebar').classList.remove('hidden');
  $('rules').classList.remove('hidden');
  clearError();
  if (savedProgress) {
    state.progress = normalizeProgress(savedProgress);
    updateSidebar();
  } else {
    await refreshProgress();
  }
  renderLevels($('levels'), state.progress, startLevel);
  show('levels');
}

function updateHud() {
  $('hudScore').textContent = state.score;
  $('hudMoves').textContent = state.moves;
}

let renderedLevel = null;

function renderBoard() {
  const board = $('board');
  const { rows, cols, blocked } = state.level;
  if (renderedLevel !== state.level) {
    const cells = document.createDocumentFragment();
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = document.createElement('div');
        cell.className = 'cell';
        if (blocked.some(([br, bc]) => br === r && bc === c)) {
          cell.classList.add('blocked');
        } else {
          const img = document.createElement('img');
          img.decoding = 'async';
          img.draggable = false;
          cell.appendChild(img);
          cell.onclick = () => onCellClick(r, c);
        }
        cells.appendChild(cell);
      }
    }
    board.replaceChildren(cells);
    renderedLevel = state.level;
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = board.children[r * cols + c];
      const img = cell.firstElementChild;
      if (!img) continue;
      const tile = state.board[r][c];
      if (img.alt !== tile) {
        img.alt = tile;
        img.src = 'img/' + tile.replace(/\.jpg$/, '.webp');
      }
      cell.classList.toggle('sel', state.selected?.[0] === r && state.selected?.[1] === c);
    }
  }
}

function onCellClick(r, c) {
  if (state.busy || state.pendingMove || state.game?.status !== 'playing') return;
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

  const move = { from: [sr, sc], to: [r, c], revision: state.game.revision };
  state.selected = null;
  renderBoard();
  submitMove(move);
}

async function submitMove(move) {
  const game = state.game;
  if (!game || state.busy) return;
  state.busy = true;
  state.pendingMove = move;
  $('btnRetrySave').disabled = true;
  clearError();
  try {
    const next = await req(`/games/${game.id}/moves`, {
      method: 'POST', body: JSON.stringify(move)
    });
    if (state.game !== game) return;
    state.pendingMove = null;
    renderGame(next);
    if (next.status !== 'playing') await refreshProgress();
  } catch (error) {
    if (state.game !== game) return;
    if (['no match', 'invalid move', 'game changed', 'game not found'].includes(error.message)) {
      state.pendingMove = null;
      $('gameResult').classList.add('hidden');
      showError(translateError(error.message));
    } else {
      $('gameResult').classList.remove('hidden');
      $('btnRetrySave').classList.remove('hidden');
      $('resultText').textContent = 'Ход не подтверждён сервером. ' + translateError(error.message);
    }
  } finally {
    if (state.game?.id === game.id) {
      state.busy = false;
      $('btnRetrySave').disabled = false;
    }
  }
}

function renderGame(game) {
  state.game = game;
  state.board = game.board;
  state.score = game.score;
  state.moves = game.moves;
  updateHud();
  renderBoard();
  $('btnRetrySave').classList.add('hidden');
  $('gameResult').classList.toggle('hidden', game.status === 'playing');
  if (game.status === 'won') {
    $('resultText').textContent = `Победа! ${game.score} очков, ${'⭐'.repeat(game.stars)}. Результат сохранён.`;
  } else if (game.status === 'lost') {
    $('resultText').textContent = `Ходы закончились. Набрано ${game.score} очков из ${state.level.goal}. Результат сохранён.`;
  } else if (game.reshuffled) {
    showError('Нет доступных ходов. Поле перемешано.');
  } else if (game.matched === false) {
    showError('Совпадения нет. Потрачен один ход.');
  }
}

$('btnRetrySave').onclick = () => {
  if (state.pendingMove) submitMove(state.pendingMove);
};

async function startLevel(level) {
  if (state.starting) return;
  const username = state.user;
  state.starting = true;
  clearError();
  try {
    const game = await req('/games', { method: 'POST', body: JSON.stringify({ level: level.id }) });
    if (state.user !== username || !$('screen-levels').classList.contains('active')) return;
    state.pendingMove = null;
    state.level = level;
    state.selected = null;
    state.busy = false;
    $('btnRetrySave').disabled = false;
    $('hudLevel').textContent = level.id;
    $('hudGoal').textContent = level.goal;
    applyBoardSize(level);
    renderGame(game);
    show('game');
  } catch (error) {
    showError(translateError(error.message));
  } finally {
    state.starting = false;
  }
}

$('btnLeader').onclick = () => {
  clearError();
  show('leader');
  loadLeaderboard($('leaderTable'), showError);
};
$('btnBackFromLeader').onclick = () => { clearError(); show('levels'); };
$('btnBackToLevels').onclick = () => {
  state.game = null;
  state.pendingMove = null;
  clearError();
  renderLevels($('levels'), state.progress, startLevel);
  show('levels');
};
$('btnLogout').onclick = async () => {
  const button = $('btnLogout');
  button.disabled = true;
  try {
    await req('/auth/logout', { method: 'POST' });
  } catch (error) {
    showError(translateError(error.message));
    return;
  } finally {
    button.disabled = false;
  }
  setTokens('', '');
  localStorage.removeItem('username');
  state.user = null;
  state.game = null;
  state.pendingMove = null;
  state.progress = null;
  $('sidebar').classList.add('hidden');
  $('rules').classList.add('hidden');
  show('auth');
  resetAuth();
  clearError();
};

const resetAuth = initAuth({ onLogin: afterLogin, showError, clearError });

(async function init() {
  const savedUser = localStorage.getItem('username');
  if (savedUser) {
    const p = await req('/progress').catch(() => null);
    if (p) await afterLogin(savedUser, p);
  }
})();
