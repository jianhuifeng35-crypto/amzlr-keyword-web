(function () {
  'use strict';
  const {
    client, config, appUrl, apiUrl, requireSession,
    friendlyError, setNotice, setBusy, formatDateTime
  } = window.AMZLR;
  const form = document.getElementById('task-form');
  const asinInput = document.getElementById('asin');
  const priceInput = document.getElementById('product-price');
  const acosInput = document.getElementById('target-acos');
  const modeInput = document.getElementById('run-mode');
  const fileInput = document.getElementById('report-file');
  const submitButton = document.getElementById('task-submit');
  const refreshButton = document.getElementById('refresh-button');
  const notice = document.getElementById('task-notice');
  const tableBody = document.getElementById('tasks-body');
  const mobileList = document.getElementById('mobile-task-list');
  let session = null;
  let refreshInFlight = false;

  function clearErrors() {
    ['asin', 'product-price', 'target-acos', 'report-file'].forEach((name) => {
      const node = document.getElementById(`${name}-error`);
      if (node) node.textContent = '';
    });
  }
  function validateForm() {
    clearErrors();
    let valid = true;
    const asin = asinInput.value.trim().toUpperCase();
    const price = Number(priceInput.value);
    const acosPercent = Number(acosInput.value);
    const file = fileInput.files[0];
    if (!/^B0[A-Z0-9]{8}$/.test(asin)) {
      document.getElementById('asin-error').textContent = '请输入以 B0 开头的 10 位 ASIN。';
      valid = false;
    }
    if (!Number.isFinite(price) || price <= 0) {
      document.getElementById('product-price-error').textContent = '请输入大于 0 的当前售价。';
      valid = false;
    }
    if (!Number.isFinite(acosPercent) || acosPercent <= 0 || acosPercent > 100) {
      document.getElementById('target-acos-error').textContent = '目标 ACoS 需大于 0% 且不超过 100%。';
      valid = false;
    }
    if (!file) {
      document.getElementById('report-file-error').textContent = '请选择广告报表。';
      valid = false;
    } else {
      const extension = file.name.split('.').pop().toLowerCase();
      if (!['xlsx', 'csv'].includes(extension)) {
        document.getElementById('report-file-error').textContent = '只支持 .xlsx 或 .csv 文件。';
        valid = false;
      } else if (file.size > config.maxUploadBytes) {
        document.getElementById('report-file-error').textContent = '文件超过 20 MB，请缩小后重试。';
        valid = false;
      } else if (file.size === 0) {
        document.getElementById('report-file-error').textContent = '文件内容为空，请重新选择。';
        valid = false;
      }
    }
    return valid;
  }
  function taskStatusClass(status) {
    return ({ 待处理: 'pending', 进行中: 'running', 已完成: 'complete', 失败: 'failed' })[status] || 'unknown';
  }
  function runModeLabel(value) {
    return value === 'full200' ? '200 词正式分析' : value === 'sample20' ? '20 词试运行' : '—';
  }
  function emptyCell(message) {
    tableBody.replaceChildren();
    const row = document.createElement('tr');
    const cell = document.createElement('td');
    cell.colSpan = 5;
    const box = document.createElement('div');
    box.className = 'table-message';
    box.textContent = message;
    cell.appendChild(box);
    row.appendChild(cell);
    tableBody.appendChild(row);
    mobileList.replaceChildren();
  }
  function createStatus(status) {
    const badge = document.createElement('span');
    badge.className = `status-badge status-${taskStatusClass(status)}`;
    badge.textContent = status || '未知';
    return badge;
  }
  function createResult(task) {
    if (task.status === '已完成' && task.report_url) {
      const link = document.createElement('a');
      link.className = 'report-link';
      link.href = appUrl(`report/?task=${encodeURIComponent(task.id)}`);
      link.textContent = '查看报告 →';
      return link;
    }
    const text = document.createElement('span');
    text.className = task.status === '失败' ? 'failure-reason' : 'muted-small';
    text.textContent = task.status === '失败' ? (task.failure_reason || '处理失败，暂无详细原因') : '等待结果';
    return text;
  }
  function renderTasks(tasks) {
    if (!tasks.length) {
      emptyCell('还没有任务。填写上方信息，提交第一份关键词分析。');
      return;
    }
    tableBody.replaceChildren();
    mobileList.replaceChildren();
    tasks.forEach((task) => {
      const row = document.createElement('tr');
      [formatDateTime(task.created_at), task.asin, runModeLabel(task.run_mode)].forEach((value, index) => {
        const cell = document.createElement('td');
        cell.textContent = value;
        if (index === 1) cell.className = 'asin-cell';
        row.appendChild(cell);
      });
      const statusCell = document.createElement('td');
      statusCell.appendChild(createStatus(task.status));
      row.appendChild(statusCell);
      const resultCell = document.createElement('td');
      resultCell.appendChild(createResult(task));
      row.appendChild(resultCell);
      tableBody.appendChild(row);

      const card = document.createElement('article');
      card.className = 'mobile-task-card';
      const top = document.createElement('div');
      top.className = 'mobile-task-top';
      const asin = document.createElement('strong');
      asin.textContent = task.asin;
      top.append(asin, createStatus(task.status));
      const meta = document.createElement('p');
      meta.textContent = `${formatDateTime(task.created_at)} · ${runModeLabel(task.run_mode)}`;
      const result = document.createElement('div');
      result.className = 'mobile-task-result';
      result.appendChild(createResult(task));
      card.append(top, meta, result);
      mobileList.appendChild(card);
    });
  }
  async function refreshTasks() {
    if (refreshInFlight || !session) return;
    refreshInFlight = true;
    refreshButton.disabled = true;
    try {
      const { data, error } = await client.from('keyword_tasks')
        .select('id,asin,status,failure_reason,report_url,run_mode,created_at')
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      renderTasks(data || []);
    } catch (error) {
      emptyCell(friendlyError(error, '任务列表加载失败，请点击刷新重试。'));
    } finally {
      refreshButton.disabled = false;
      refreshInFlight = false;
    }
  }
  async function checkApi() {
    const indicator = document.getElementById('api-indicator');
    const text = document.getElementById('api-status-text');
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      const response = await fetch(apiUrl('/v1/session'), {
        method: 'GET', headers: { Authorization: `Bearer ${session.access_token}` },
        cache: 'no-store', signal: controller.signal
      });
      window.clearTimeout(timer);
      if (!response.ok) throw new Error(`API_${response.status}`);
      indicator.dataset.state = 'online';
      text.textContent = '即时接口鉴权正常';
    } catch (_error) {
      indicator.dataset.state = 'offline';
      text.textContent = '即时接口尚未上线';
    }
  }

  asinInput.addEventListener('input', () => {
    asinInput.value = asinInput.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
    document.getElementById('asin-error').textContent = '';
  });
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    document.getElementById('report-file-error').textContent = '';
    document.getElementById('upload-title').textContent = file ? file.name : '选择广告报表';
    document.getElementById('upload-detail').textContent = file
      ? `${(file.size / 1024 / 1024).toFixed(2)} MB · 点击可重新选择`
      : '点击选择 .xlsx 或 .csv 文件';
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    setNotice(notice, '');
    if (!validateForm() || !session) return;
    setBusy(submitButton, true, '正在上传并提交…');
    const taskId = crypto.randomUUID();
    const asin = asinInput.value.trim().toUpperCase();
    const file = fileInput.files[0];
    const extension = file.name.split('.').pop().toLowerCase();
    const storagePath = `${session.user.id}/${taskId}.${extension}`;
    try {
      const contentType = extension === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
      const upload = await client.storage.from(config.inboxBucket).upload(storagePath, file, {
        contentType, cacheControl: '0', upsert: false
      });
      if (upload.error) throw upload.error;
      const insert = await client.from('keyword_tasks').insert({
        id: taskId, user_id: session.user.id, asin,
        report_file_path: storagePath, status: '待处理',
        product_price: Number(priceInput.value),
        target_acos: Number(acosInput.value) / 100,
        run_mode: modeInput.value
      });
      if (insert.error) throw Object.assign(insert.error, { taskId, uploadSucceeded: true });
      form.reset();
      document.getElementById('upload-title').textContent = '选择广告报表';
      document.getElementById('upload-detail').textContent = '点击选择 .xlsx 或 .csv 文件';
      setNotice(notice, `任务已提交：${taskId.slice(0, 8)}。系统将自动开始处理。`, 'success');
      await refreshTasks();
    } catch (error) {
      const message = error.uploadSucceeded
        ? `文件已上传，但任务登记失败。请联系管理员并提供任务号 ${error.taskId}。`
        : friendlyError(error, '任务提交失败，请检查文件和网络后重试。');
      setNotice(notice, message, 'error');
    } finally {
      setBusy(submitButton, false, '');
    }
  });
  refreshButton.addEventListener('click', refreshTasks);
  document.getElementById('logout-button').addEventListener('click', async () => {
    await client.auth.signOut();
    window.location.replace(appUrl(''));
  });
  requireSession().then((activeSession) => {
    if (!activeSession) return;
    session = activeSession;
    document.getElementById('user-email').textContent = session.user.email || '已登录';
    refreshTasks();
    checkApi();
    window.setInterval(refreshTasks, 30000);
  }).catch(() => window.location.replace(appUrl('')));
})();
