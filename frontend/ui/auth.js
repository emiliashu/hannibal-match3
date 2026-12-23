import { req, setTokens } from '../api.js';

const ERROR_MAP = {
  'No token': 'Требуется авторизация',
  'Invalid token': 'Недействительный токен',
  'username 3-20 chars': 'Логин должен быть от 3 до 20 символов',
  'password min 6 chars': 'Пароль должен быть не короче 6 символов',
  'invalid characters': 'Логин содержит недопустимые символы',
  'username exists': 'Такой логин уже занят',
  'bad credentials': 'Неверный логин или пароль',
  'server error': 'Ошибка сервера, попробуйте позже'
};

export function translateError(text) {
  return ERROR_MAP[text] || text;
}

export function initAuth({ onLogin, showError, clearError }) {
  let mode = 'login';
  const $ = id => document.getElementById(id);

  $('btnToggleAuth').onclick = () => {
    mode = mode === 'login' ? 'register' : 'login';
    $('authTitle').textContent = mode === 'login' ? 'Вход' : 'Регистрация';
    $('btnSubmitAuth').textContent = mode === 'login' ? 'Войти' : 'Зарегистрироваться';
    $('btnToggleAuth').textContent = mode === 'login' ? 'Регистрация' : 'Вход';
    clearError();
  };

  $('username').addEventListener('input', clearError);
  $('password').addEventListener('input', clearError);

  $('formAuth').onsubmit = async (e) => {
    e.preventDefault();
    clearError();
    const username = $('username').value.trim();
    const password = $('password').value;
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
      onLogin(username);
    } catch (err) {
      showError(translateError(err.message));
    }
  };
}