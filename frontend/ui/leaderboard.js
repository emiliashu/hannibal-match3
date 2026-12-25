import { req } from '../api.js';
import { translateError } from './auth.js';

export async function loadLeaderboard(tableEl, showError) {
  try {
    const rows = await req('/leaderboard');
    const tbody = tableEl.querySelector('tbody');
    tbody.innerHTML = '';
    if (!rows || rows.length === 0) {
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="4" class="center">Пока нет результатов</td>`;
      tbody.appendChild(tr);
      return;
    }
    rows.forEach((r, i) => {
      const tr = document.createElement('tr');
      for (const value of [i + 1, r.username, r.score, r.level]) {
        tr.insertCell().textContent = String(value ?? '');
      }
      tbody.appendChild(tr);
    });
  } catch (e) {
    showError(translateError('Ошибка загрузки таблицы лидеров: ' + e.message));
  }
}
