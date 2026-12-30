/**
 * IMSWeb 平台账号的浏览器会话适配。
 *
 * 游戏与账号接口保持同源：本地用 server.mjs 的 /api/platform/auth/* 代理，
 * 部署到 IMSWeb 的 /games/idol-match 时直接访问该站同源的正式账号接口。
 * 会话保存在 httpOnly Cookie 中；本文件不读取、也不持久化 access / refresh token。
 */

const AUTH_BASE = '/api/platform/auth';

export class AccountError extends Error {
  constructor(code, message, status = 0) {
    super(message || code);
    this.name = 'AccountError';
    this.code = code;
    this.status = status;
  }
}

const ERROR_TEXT = {
  PLATFORM_CREDENTIALS_INVALID: '邮箱或密码不正确，请检查后再试。',
  PLATFORM_ACCOUNT_SUSPENDED: '这个 IMSWeb 账号目前已被暂停。',
  PLATFORM_ACCOUNT_UNAVAILABLE: '这个 IMSWeb 账号目前不可用。',
  PLATFORM_SESSION_INVALID: '登录已过期，请重新登录。',
  PLATFORM_CSRF_INVALID: '登录安全校验已失效，请刷新页面后重试。',
  PLATFORM_INVALID_JSON: '登录信息格式不正确，请刷新页面后重试。',
  ACCOUNT_SERVICE_UNAVAILABLE: '无法连接 IMSWeb 账号服务。本地账号代理需要 server.mjs；请确认服务器正在运行。',
  ACCOUNT_SESSION_EXPIRED: '登录已过期，请重新登录。',
  PASSWORD_TOO_LONG: '密码过长，请检查后再试。',
};

function readCookie(name) {
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const item = part.trim();
    if (item.startsWith(prefix)) {
      try {
        return decodeURIComponent(item.slice(prefix.length));
      } catch {
        return item.slice(prefix.length);
      }
    }
  }
  return '';
}

function normalizeProfile(profile, account) {
  if (!profile || typeof profile !== 'object') return null;
  const uid = Number(profile.uid);
  if (!Number.isFinite(uid) || typeof profile.displayName !== 'string' || !profile.displayName.trim()) return null;
  return {
    uid: Math.floor(uid),
    displayName: profile.displayName.trim().slice(0, 80),
    avatarUrl: typeof profile.avatarUrl === 'string' ? profile.avatarUrl : '',
    accountId: Number(account?.id) || null,
  };
}

export function accountErrorMessage(error) {
  if (!error) return '';
  if (error.code && ERROR_TEXT[error.code]) return ERROR_TEXT[error.code];
  if (error.status === 404) return ERROR_TEXT.ACCOUNT_SERVICE_UNAVAILABLE;
  return error.message || '账号服务暂时不可用，请稍后重试。';
}

export class AccountClient {
  constructor() {
    this.profile = null;
    this.lastError = null;
  }

  async request(path, { method = 'GET', body, retry = true } = {}) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const csrf = readCookie('ims_platform_csrf');
    if (method !== 'GET' && csrf) headers['X-CSRFToken'] = csrf;
    let response;
    try {
      response = await fetch(`${AUTH_BASE}${path}`, {
        method,
        credentials: 'same-origin',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
    } catch {
      throw new AccountError('ACCOUNT_SERVICE_UNAVAILABLE', '', 0);
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 401 && retry && path !== '/refresh' && csrf && (await this.refresh())) {
      return this.request(path, { method, body, retry: false });
    }
    if (response.status === 404) {
      throw new AccountError('ACCOUNT_SERVICE_UNAVAILABLE', '', 404);
    }
    return { response, payload };
  }

  setProfile(payload) {
    const profile = normalizeProfile(payload?.profile, payload?.account);
    this.profile = profile;
    return profile;
  }

  async refresh() {
    const csrf = readCookie('ims_platform_csrf');
    if (!csrf) return false;
    let response;
    try {
      response = await fetch(`${AUTH_BASE}/refresh`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'X-CSRFToken': csrf },
        cache: 'no-store',
      });
    } catch {
      return false;
    }
    if (!response.ok) return false;
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      return false;
    }
    if (payload?.success && this.setProfile(payload)) return true;
    return false;
  }

  /** 启动时检查 IMSWeb 登录态；过期时自动用刷新 Cookie + CSRF 头续期一次。 */
  async restore() {
    try {
      const { response, payload } = await this.request('/session', { retry: true });
      if (response.ok && payload?.success && this.setProfile(payload)) {
        this.lastError = null;
        return this.profile;
      }
      this.profile = null;
      this.lastError =
        response.status >= 500 || payload?.code === 'ACCOUNT_SERVICE_UNAVAILABLE'
          ? new AccountError('ACCOUNT_SERVICE_UNAVAILABLE', '', response.status)
          : null;
      return null;
    } catch (error) {
      this.profile = null;
      this.lastError = error;
      return null;
    }
  }

  async login(email, password) {
    const { response, payload } = await this.request('/login', {
      method: 'POST',
      body: { email: String(email).trim(), password: String(password) },
      retry: false,
    });
    if (response.ok && payload?.success && this.setProfile(payload)) {
      this.lastError = null;
      return this.profile;
    }
    const code =
      payload?.code ||
      (response.status === 400 || response.status === 422 ? 'PLATFORM_INVALID_JSON' : 'ACCOUNT_SERVICE_UNAVAILABLE');
    throw new AccountError(code, '', response.status);
  }

  async logout() {
    const { response, payload } = await this.request('/logout', { method: 'POST', retry: false });
    if (!response.ok && response.status !== 401) {
      throw new AccountError(payload?.code || 'ACCOUNT_SERVICE_UNAVAILABLE', '', response.status);
    }
    this.profile = null;
    this.lastError = null;
  }
}
