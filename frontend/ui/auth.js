import { req, setTokens } from '../api.js';

const ERROR_MAP = {
  'No token': 'Требуется авторизация',
  'Invalid token': 'Недействительный токен',
  'username 3-20 chars': 'Логин должен быть от 3 до 20 символов',
  'password min 6 chars': 'Пароль должен быть не короче 6 символов',
  'invalid characters': 'Логин содержит недопустимые символы',
  'username exists': 'Такой логин уже занят',
  'no match': 'Нет совпадений. Попробуйте другую комбинацию.',
  'invalid move': 'Этот ход недоступен.',
  'game changed': 'Партия уже изменилась. Выберите уровень заново.',
  'game not found': 'Партия не найдена. Выберите уровень заново.',
  'bad credentials': 'Неверный логин или пароль',
  'missing credentials': 'Введите логин и пароль',
  'password too long': 'Пароль слишком длинный',
  'network unavailable': 'Нет связи с сервером игры. Проверьте подключение и повторите попытку.',
  'server error': 'Ошибка сервера, попробуйте позже'
};

export function translateError(text) {
  return ERROR_MAP[text] || text;
}

export function initAuth({ onLogin, showError, clearError }) {
  let mode = 'login';
  const $ = id => document.getElementById(id);

  function setMode(nextMode) {
    mode = nextMode;
    $('authTitle').textContent = mode === 'login' ? 'Вход' : 'Регистрация';
    $('btnSubmitAuth').textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    $('btnToggleAuth').textContent = mode === 'login' ? 'Регистрация' : 'Вход';
    $('password').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
  }

  $('btnToggleAuth').onclick = () => {
    setMode(mode === 'login' ? 'register' : 'login');
    clearError();
  };

  $('username').addEventListener('input', clearError);
  $('password').addEventListener('input', clearError);

  $('formAuth').onsubmit = async (e) => {
    e.preventDefault();
    clearError();
    const username = $('username').value.trim();
    const password = $('password').value;
    $('btnSubmitAuth').disabled = true;
    $('btnToggleAuth').disabled = true;
    try {
      if (mode === 'register') {
        await req('/auth/register', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
      }
      const data = await req('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      setTokens(data.accessToken, data.refreshToken);
      localStorage.setItem('username', username);
      clearError();
      await onLogin(username);
    } catch (err) {
      showError(translateError(err.message));
    } finally {
      $('btnSubmitAuth').disabled = false;
      $('btnToggleAuth').disabled = false;
    }
  };

  return () => {
    setMode('login');
    $('formAuth').reset();
  };
}
