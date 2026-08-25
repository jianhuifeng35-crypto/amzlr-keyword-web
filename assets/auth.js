(function () {
  'use strict';
  const { client, appUrl, getSession, friendlyError, setNotice, setBusy } = window.AMZLR;
  const form = document.getElementById('auth-form');
  const emailInput = document.getElementById('email');
  const passwordInput = document.getElementById('password');
  const submitButton = document.getElementById('auth-submit');
  const notice = document.getElementById('auth-notice');
  const tabs = Array.from(document.querySelectorAll('.auth-tab'));
  const title = document.getElementById('auth-title');
  const subtitle = document.getElementById('auth-subtitle');
  let mode = 'login';
  function setMode(nextMode) {
    mode = nextMode;
    const isLogin = mode === 'login';
    tabs.forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    title.textContent = isLogin ? '欢迎回来' : '创建账号';
    subtitle.textContent = isLogin ? '登录后提交分析任务并查看报告。' : '注册后，你的任务和报告仅自己可见。';
    submitButton.querySelector('.button-label').textContent = isLogin ? '登录' : '注册';
    submitButton.dataset.defaultLabel = isLogin ? '登录' : '注册';
    passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
    setNotice(notice, '');
  }
  function validate() {
    let valid = true;
    const emailError = document.getElementById('email-error');
    const passwordError = document.getElementById('password-error');
    emailError.textContent = '';
    passwordError.textContent = '';
    if (!emailInput.validity.valid) {
      emailError.textContent = '请输入有效的邮箱地址。';
      valid = false;
    }
    if (passwordInput.value.length < 6) {
      passwordError.textContent = '密码至少需要 6 位。';
      valid = false;
    }
    return valid;
  }
  tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)));
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setNotice(notice, '');
    if (!validate()) return;
    setBusy(submitButton, true, mode === 'login' ? '正在登录…' : '正在注册…');
    try {
      const credentials = { email: emailInput.value.trim(), password: passwordInput.value };
      if (mode === 'login') {
        const { error } = await client.auth.signInWithPassword(credentials);
        if (error) throw error;
        window.location.replace(appUrl('tool/'));
        return;
      }
      const { data, error } = await client.auth.signUp({
        ...credentials,
        options: { emailRedirectTo: 'https://amzlr.com/' }
      });
      if (error) throw error;
      if (data.session) {
        window.location.replace(appUrl('tool/'));
      } else {
        setMode('login');
        setNotice(notice, '注册成功。请打开确认邮件完成验证，然后回来登录。', 'success');
      }
    } catch (error) {
      setNotice(notice, friendlyError(error, mode === 'login' ? '登录失败，请稍后重试。' : '注册失败，请稍后重试。'), 'error');
    } finally {
      setBusy(submitButton, false, '');
    }
  });
  getSession().then((session) => {
    if (session) window.location.replace(appUrl('tool/'));
  }).catch(() => setNotice(notice, '暂时无法连接登录服务，请刷新页面重试。', 'error'));
})();
