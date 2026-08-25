(function () {
  'use strict';
  const { client, appUrl, requireSession, friendlyError, formatDateTime } = window.AMZLR;
  const state = document.getElementById('report-state');
  const frameShell = document.getElementById('report-frame-shell');
  const frame = document.getElementById('report-frame');
  const statusBadge = document.getElementById('report-status');
  const meta = document.getElementById('report-meta');
  document.getElementById('back-link').href = appUrl('tool/');
  document.getElementById('brand-link').href = appUrl('tool/');
  function showState(title, message, kind) {
    frameShell.hidden = true;
    state.hidden = false;
    state.className = `report-state page-container report-state-${kind || 'info'}`;
    state.replaceChildren();
    const symbol = document.createElement('span');
    symbol.className = 'state-symbol';
    symbol.textContent = kind === 'error' ? '!' : '…';
    const heading = document.createElement('h2');
    heading.textContent = title;
    const paragraph = document.createElement('p');
    paragraph.textContent = message;
    state.append(symbol, heading, paragraph);
  }
  function setStatus(text, type) {
    statusBadge.textContent = text;
    statusBadge.className = `status-badge status-${type}`;
  }
  function addReadingStyles(html) {
    const styles = `<style data-amzlr-report-shell>
      html{background:#fff} body{margin:0;min-width:1180px}
      .table-scroll{overflow:auto!important;max-width:100%!important}
      table{table-layout:fixed!important;min-width:2400px!important}
      th:first-child,td:first-child{position:sticky!important;left:0;z-index:3;background:inherit}
      th:first-child{z-index:5} img{max-width:100%;height:auto}
      img:not([src]),img[src=""]{visibility:hidden}
    </style>`;
    if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${styles}</head>`);
    return `${styles}${html}`;
  }
  async function loadReport() {
    const session = await requireSession();
    if (!session) return;
    const taskId = new URLSearchParams(window.location.search).get('task');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(taskId || '')) {
      setStatus('地址无效', 'failed');
      showState('报告地址不正确', '请返回任务工作台，从对应任务的“查看报告”按钮进入。', 'error');
      return;
    }
    try {
      const { data: task, error } = await client.from('keyword_tasks')
        .select('id,asin,status,failure_reason,report_url,created_at')
        .eq('id', taskId).maybeSingle();
      if (error) throw error;
      if (!task) {
        setStatus('不可访问', 'failed');
        showState('找不到这份报告', '任务不存在，或它不属于当前登录账号。', 'error');
        return;
      }
      meta.textContent = `${task.asin} · 提交于 ${formatDateTime(task.created_at)}`;
      if (task.status === '失败') {
        setStatus('处理失败', 'failed');
        showState('任务处理失败', task.failure_reason || '系统没有返回详细失败原因。', 'error');
        return;
      }
      if (task.status !== '已完成' || !task.report_url) {
        setStatus(task.status || '处理中', task.status === '进行中' ? 'running' : 'pending');
        showState('报告还在生成', `当前状态：${task.status || '待处理'}。请稍后返回任务工作台刷新状态。`, 'info');
        return;
      }
      const reportUrl = new URL(task.report_url);
      if (reportUrl.protocol !== 'https:') throw new Error('REPORT_URL_NOT_HTTPS');
      const response = await fetch(reportUrl.href, { cache: 'no-store', referrerPolicy: 'no-referrer' });
      if (!response.ok) throw new Error(`REPORT_FETCH_${response.status}`);
      const html = await response.text();
      if (!html.trim()) throw new Error('REPORT_EMPTY');
      frame.srcdoc = addReadingStyles(html);
      frameShell.hidden = false;
      state.hidden = true;
      setStatus('已完成', 'complete');
    } catch (error) {
      setStatus('加载失败', 'failed');
      showState('报告暂时无法打开', friendlyError(error, '请检查网络后重试；如果问题持续，请返回任务工作台查看状态。'), 'error');
    }
  }
  loadReport().catch(() => {
    setStatus('加载失败', 'failed');
    showState('报告暂时无法打开', '请刷新页面重试。', 'error');
  });
})();
