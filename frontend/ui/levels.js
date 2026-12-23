import { LEVELS } from '../game/levels.js';

function getStars(stars, levelId) {
  if (!stars) return 0;
  if (Array.isArray(stars)) return Number(stars[levelId] || 0);
  return Number(stars[String(levelId)] || 0);
}

export function renderLevels(container, progress, onSelect) {
  container.innerHTML = '';
  const stars = progress?.stars_json || {};

  LEVELS.forEach(l => {
    const count = getStars(stars, l.id);
    const div = document.createElement('div');
    div.className = 'level' + (count > 0 ? ' done' : '');
    div.innerHTML = `Уровень ${l.id}<br><small>${'⭐'.repeat(count)}</small>`;
    div.onclick = () => onSelect(l);
    container.appendChild(div);
  });
}