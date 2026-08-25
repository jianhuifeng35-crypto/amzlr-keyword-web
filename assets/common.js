(function () {
  'use strict';
  const config = window.AMZLR_CONFIG;
  const library = window.supabase;
  if (!config || !library || typeof library.createClient !== 'function') {
    throw new Error('PUBLIC_CLIENT_CONFIG_MISSING');
  }
  const client = library.createClient(config.supabaseUrl, config.supabasePublishableKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  function basePath() {
    const projectPages = window.location.hostname.endsWith('.github.io')
      && window.location.pathname.startsWith(config.githubProjectPath);
    return projectPages ? config.githubProjectPath : '';
  }
  function appUrl(relativePath) {
    const clean = String(relativePath || '').replace(/^\/+/, '');
    return `${basePath()}/${clean}`.replace(/\/{2,}/g, '/');
  }
  function apiUrl(pathname) {
    const path = String(pathname || '');
    return `${config.apiOrigin}${path.startsWith('/') ? '' : '/'}${path}`;
  }
  async function getSession() {
    const result = await client.auth.getSession();
    if (result.error) throw result.error;
    return result.data.session;
  }
  async function requireSession() {
    const session = await getSession();
    if (!session) {
      window.location.replace(appUrl(''));
      return null;
    }
    return session;
  }
  function friendlyError(error, fallback) {
    const message = String(error && error.message ? error.message : '').toLowerCase();
    const status = error && error.status;
    if (message.includes('invalid login credentials')) return '邮箱或密码不正确。';
    if (message.includes('email not confirmed')) return '请先打开确认邮件完成邮箱验证。';
    if (message.includes('user already registered')) return '这个邮箱已经注册，请直接登录。';
    if (message.includes('password should be')) return '密码至少需要 6 位。';
    if (message.includes('rate limit') || status === 429) return '操作太频繁，请稍后再试。';
    if (message.includes('failed to fetch') || message.includes('network')) return '网络连接失败，请检查网络后重试。';
    if (message.includes('row-level security') || message.includes('permission denied')) return '当前账号没有执行此操作的权限。';
    if (message.includes('duplicate')) return '这项内容已经存在，请刷新后重试。';
    return fallback || '操作没有完成，请稍后重试。';
  }
  function setNotice(element, message, type) {
    if (!element) return;
    element.textContent = message || '';
    element.className = `notice${type ? ` notice-${type}` : ''}`;
    element.hidden = !message;
  }
  function setBusy(button, busy, busyLabel) {
    if (!button) return;
    const label = button.querySelector('.button-label');
    if (!button.dataset.defaultLabel && label) button.dataset.defaultLabel = label.textContent;
    button.disabled = Boolean(busy);
    button.classList.toggle('is-busy', Boolean(busy));
    if (label) label.textContent = busy ? busyLabel : button.dataset.defaultLabel;
  }
  function formatDateTime(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return new Intl.DateTimeFormat('zh-CN', {
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    }).format(date).replace(/\//g, '-');
  }
  window.AMZLR = Object.freeze({
    client, config, appUrl, apiUrl, getSession, requireSession,
    friendlyError, setNotice, setBusy, formatDateTime
  });
})();
