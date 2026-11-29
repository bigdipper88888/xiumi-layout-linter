/*!
 * 秀米排版体检 · 交互层 (app.js)
 */
(function () {
  'use strict';

  const $ = function (selector, root) { return (root || document).querySelector(selector); };
  const $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };

  const RULE_LEVEL = {
    'font-size': 'error',
    'line-height': 'warn',
    'letter-spacing': 'warn',
    'indent': 'warn',
    'indent-space': 'error',
    'margin': 'warn',
    'heading': 'warn',
    'emphasis': 'info',
    'ending-image': 'warn',
    'signature': 'error',
    'pipe': 'error',
    'image-width': 'warn',
    'stray': 'warn',
    'paragraph-length': 'info'
  };

  const state = {
    tab: 'paste',
    fileContent: '',
    fileName: '',
    result: null,
    filter: 'all',
    busy: false
  };

  const el = {
    tabs: $$('.tab'),
    panes: { paste: $('#panePaste'), code: $('#paneCode'), file: $('#paneFile') },
    pasteZone: $('#pasteZone'),
    pasteMeta: $('#pasteMeta'),
    pasteClear: $('#pasteClear'),
    codeInput: $('#codeInput'),
    codeMeta: $('#codeMeta'),
    codeSample: $('#codeSample'),
    fileInput: $('#fileInput'),
    fileMeta: $('#fileMeta'),
    dropZone: $('#dropZone'),
    loadSample: $('#loadSample'),
    runCheck: $('#runCheck'),
    resultBody: $('#resultBody'),
    resultHint: $('#resultHint'),
    ruleGrid: $('#ruleGrid'),
    previewModal: $('#previewModal'),
    previewFrame: $('#previewFrame'),
    toast: $('#toast')
  };

  /* ------------------------------------------------------------------ *
   * 通用
   * ------------------------------------------------------------------ */
  let toastTimer = null;
  function toast(message) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 2600);
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function cssEscape(value) {
    if (window.CSS && typeof window.CSS.escape === 'function') return window.CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  /* ------------------------------------------------------------------ *
   * 标签页
   * ------------------------------------------------------------------ */
  function setTab(name) {
    if (!el.panes[name]) return;
    state.tab = name;
    el.tabs.forEach(function (tab) {
      const active = tab.dataset.tab === name;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    Object.keys(el.panes).forEach(function (key) {
      const pane = el.panes[key];
      const active = key === name;
      pane.classList.toggle('is-active', active);
      pane.hidden = !active;
    });
  }

  el.tabs.forEach(function (tab) {
    tab.addEventListener('click', function () { setTab(tab.dataset.tab); });
  });

  /* ------------------------------------------------------------------ *
   * 输入：粘贴
   * ------------------------------------------------------------------ */
  function watchImages(root) {
    $$('img', root).forEach(function (img) {
      const mark = function () {
        if (img.naturalWidth > 0) return;
        img.classList.add('is-broken');
        if (!img.alt) img.alt = '图片未能加载';
      };
      img.addEventListener('error', mark);
      img.addEventListener('load', function () { img.classList.remove('is-broken'); });
      if (img.complete) mark();
    });
  }

  function syncPasteMeta() {
    const chars = (el.pasteZone.innerText || '').replace(/\s/g, '').length;
    const images = el.pasteZone.querySelectorAll('img').length;
    const empty = !chars && !images;
    el.pasteZone.classList.toggle('is-empty', empty);
    if (empty) {
      el.pasteMeta.textContent = '等待粘贴…';
    } else {
      el.pasteMeta.innerHTML = '已接收 <strong>' + chars + '</strong> 字 · <strong>' + images + '</strong> 张图';
    }
  }

  el.pasteZone.addEventListener('input', syncPasteMeta);

  el.pasteZone.addEventListener('paste', function (event) {
    event.preventDefault();
    const html = event.clipboardData ? event.clipboardData.getData('text/html') : '';
    const text = event.clipboardData ? event.clipboardData.getData('text/plain') : '';
    if (html) {
      const clean = XiumiLinter.sanitize(html);
      el.pasteZone.innerHTML = clean.body.innerHTML;
      watchImages(el.pasteZone);
      toast('已接收富文本，共 ' + el.pasteZone.querySelectorAll('img').length + ' 张图');
    } else if (text) {
      el.pasteZone.textContent = text;
      toast('只接收到纯文本，样式可能需要从秀米重新复制');
    }
    syncPasteMeta();
  });

  // 拖入图片/文本时不跳转页面
  ['dragover', 'drop'].forEach(function (type) {
    el.pasteZone.addEventListener(type, function (event) {
      if (type === 'dragover') event.preventDefault();
    });
  });

  el.pasteClear.addEventListener('click', function () {
    el.pasteZone.innerHTML = '';
    syncPasteMeta();
    el.pasteZone.focus();
  });

  /* ------------------------------------------------------------------ *
   * 输入：HTML 源码
   * ------------------------------------------------------------------ */
  function syncCodeMeta() {
    const length = el.codeInput.value.length;
    el.codeMeta.textContent = length ? length.toLocaleString('zh-CN') + ' 字符' : '0 字符';
  }

  el.codeInput.addEventListener('input', syncCodeMeta);

  el.codeSample.addEventListener('click', function () {
    el.codeInput.value = window.SAMPLE_ARTICLE || '';
    syncCodeMeta();
    toast('示例已填入，点击「开始检测」试试');
  });

  /* ------------------------------------------------------------------ *
   * 输入：文件
   * ------------------------------------------------------------------ */
  function readFile(file) {
    if (!file) return;
    if (!/\.(html?|txt)$/i.test(file.name) && file.type.indexOf('text') === -1) {
      toast('请选择 .html 或 .txt 文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = function () {
      state.fileContent = String(reader.result || '');
      state.fileName = file.name;
      el.fileMeta.innerHTML = '已读取 <strong>' + escapeHtml(file.name) + '</strong> · ' +
        state.fileContent.length.toLocaleString('zh-CN') + ' 字符';
      el.codeInput.value = state.fileContent;
      syncCodeMeta();
      setTab('code');
      toast('文件已载入，点击「开始检测」');
    };
    reader.onerror = function () { toast('文件读取失败，请重试'); };
    reader.readAsText(file, 'utf-8');
  }

  el.fileInput.addEventListener('change', function () { readFile(el.fileInput.files[0]); });

  ['dragenter', 'dragover'].forEach(function (type) {
    el.dropZone.addEventListener(type, function (event) {
      event.preventDefault();
      el.dropZone.classList.add('is-over');
    });
  });
  ['dragleave', 'drop'].forEach(function (type) {
    el.dropZone.addEventListener(type, function (event) {
      event.preventDefault();
      el.dropZone.classList.remove('is-over');
    });
  });
  el.dropZone.addEventListener('drop', function (event) {
    if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length) {
      readFile(event.dataTransfer.files[0]);
    }
  });

  /* ------------------------------------------------------------------ *
   * 读取待检测内容
   * ------------------------------------------------------------------ */
  function currentSource() {
    if (state.tab === 'paste') return el.pasteZone.innerHTML;
    return el.codeInput.value;
  }

  function hasContent(html) {
    if (!html || !html.trim()) return false;
    const probe = document.createElement('div');
    probe.innerHTML = html;
    return Boolean(probe.textContent.trim() || probe.querySelector('img'));
  }

  /* ------------------------------------------------------------------ *
   * 检测
   * ------------------------------------------------------------------ */
  async function runCheck() {
    if (state.busy) return;
    const html = currentSource();
    if (!hasContent(html)) {
      toast('还没有内容：请先粘贴秀米图文、填入源码或上传文件');
      if (state.tab === 'paste') el.pasteZone.focus();
      return;
    }

    state.busy = true;
    el.runCheck.disabled = true;
    el.runCheck.classList.add('is-busy');
    el.runCheck.querySelector('span').textContent = '检测中…';
    el.resultHint.textContent = '正在分析排版…';

    try {
      const result = await XiumiLinter.analyze(html);
      state.result = result;
      state.filter = 'all';
      renderResult(result);
      if (window.matchMedia('(max-width: 1040px)').matches) {
        $('#resultPanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } catch (error) {
      console.error(error);
      toast(error && error.message ? error.message : '检测失败，请检查 HTML 内容');
      el.resultHint.textContent = '检测失败';
    } finally {
      state.busy = false;
      el.runCheck.disabled = false;
      el.runCheck.classList.remove('is-busy');
      el.runCheck.querySelector('span').textContent = '开始检测';
    }
  }

  el.runCheck.addEventListener('click', runCheck);

  document.addEventListener('keydown', function (event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      runCheck();
    }
  });

  el.loadSample.addEventListener('click', function () {
    setTab('paste');
    const clean = XiumiLinter.sanitize(window.SAMPLE_ARTICLE || '');
    el.pasteZone.innerHTML = clean.body.innerHTML;
    watchImages(el.pasteZone);
    syncPasteMeta();
    toast('示例已载入，点击「开始检测」');
  });

  /* ------------------------------------------------------------------ *
   * 报告渲染
   * ------------------------------------------------------------------ */
  function describe(issue) {
    const values = issue.details || [];
    const n = issue.count;
    const list = values.length ? '（' + values.join('、') + '）' : '';
    switch (issue.rule) {
      case 'font-size':
        return '检测到 ' + n + ' 处正文字号偏离 16px' + list + '，规范只允许 16px，长文配图少时可用 14px。';
      case 'line-height':
        return n + ' 个段落的行高不在 1.8–2.2 之间' + list + '，看起来会偏挤或偏散。';
      case 'letter-spacing':
        return n + ' 个段落的字间距超出 0–1' + list + '。';
      case 'indent':
        return n + ' 个正文段落没有首行缩进' + list + '。';
      case 'indent-space':
        return n + ' 个段落在行首手动敲了空格代替缩进。';
      case 'margin':
        return '正文距屏幕边缘 ' + (values.join('，') || '过窄') + '，规范要求 18–25px。';
      case 'heading':
        return (values.length ? values.join('；') : '标题层级需要调整') + '。';
      case 'emphasis':
        return (values[0] || '正文较长') + '，没有加粗、划线或底色等标记。';
      case 'ending-image':
        return values.join('；') || '结尾没有检测到公众号图片。';
      case 'signature':
        return values.join('；') || '结尾缺少规范的署名信息。';
      case 'pipe':
        return n + ' 行署名的竖线格式不对' + list + '。';
      case 'image-width':
        return n + ' 张图片宽度异常' + list + '。';
      case 'stray':
        return '检测到' + (values[0] || '多余的空格或空行') + '，这些空白会打乱行距和留白。';
      case 'paragraph-length':
        return n + ' 个段落超过 180 字，阅读时容易疲劳。';
      default:
        return values.join('；');
    }
  }

  function issueCard(issue) {
    const samples = (issue.samples || []).map(function (sample) {
      if (!sample.lintId) return '';
      return '<li><button class="sample-btn" type="button" data-goto="' + escapeHtml(sample.lintId) + '">' +
        '<span>' + escapeHtml(sample.label) + '</span>' +
        '<q>' + escapeHtml(sample.excerpt) + '</q></button></li>';
    }).join('');

    return '<article class="issue" data-sev="' + issue.severity + '">' +
      '<div class="issue-head"><span class="sev-dot" aria-hidden="true"></span>' +
      '<h3>' + escapeHtml(issue.title) + '</h3>' +
      (issue.count > 1 ? '<span class="count-pill">' + issue.count + ' 处</span>' : '') +
      '</div>' +
      '<p class="issue-detail">' + escapeHtml(describe(issue)) + '</p>' +
      '<p class="issue-spec"><strong>规范</strong><span>' + escapeHtml(issue.spec) + '</span></p>' +
      '<p class="issue-fix">' + escapeHtml(issue.fix) + '</p>' +
      (samples ? '<ul class="samples">' + samples + '</ul>' : '') +
      '</article>';
  }

  function ringColor(tone) {
    if (tone === 'good') return '#2b8f61';
    if (tone === 'ok') return '#4f8e6b';
    if (tone === 'warn') return '#c08a2a';
    return '#c0503c';
  }

  function paletteHtml(palette) {
    if (!palette || !palette.length) return '';
    const swatches = palette.map(function (item) {
      return '<li>' +
        '<button class="swatch" type="button" data-hex="' + escapeHtml(item.hex) + '" title="复制 ' + escapeHtml(item.hex) + '">' +
          '<span class="swatch-chip" style="background-color:' + escapeHtml(item.hex) + '"></span>' +
          '<span class="swatch-meta"><b>' + escapeHtml(item.hex) + '</b><small>' + escapeHtml(item.role) + '</small></span>' +
        '</button>' +
      '</li>';
    }).join('');
    return '<div class="palette">' +
      '<div class="palette-head">' +
        '<div><p class="step">COLOR CARD</p><h3>文章色卡</h3></div>' +
        '<span>从文字、底色、线条与图片中提取 · 点击复制</span>' +
      '</div>' +
      '<ul class="swatches">' + swatches + '</ul>' +
    '</div>';
  }

  function renderResult(result) {
    const stats = result.stats;
    const counts = result.severityCounts;
    const total = result.issues.length;
    const circumference = 2 * Math.PI * 44;
    const offset = circumference * (1 - result.score / 100);
    const tone = result.grade.tone;

    const filterDefs = [
      { key: 'all', label: '全部', count: total },
      { key: 'error', label: '错误', count: counts.error },
      { key: 'warn', label: '警告', count: counts.warn },
      { key: 'info', label: '提示', count: counts.info }
    ];
    const filters = filterDefs.map(function (item) {
      return '<button class="filter-btn' + (item.key === 'all' ? ' is-active' : '') + '" type="button" data-filter="' + item.key + '">' +
        item.label + ' <b>' + item.count + '</b></button>';
    }).join('');

    const visible = state.filter === 'all' ? result.issues : result.issues.filter(function (i) { return i.severity === state.filter; });
    const issuesHtml = total
      ? (visible.length
        ? visible.map(issueCard).join('')
        : '<div class="no-issue"><h3>这一类没有问题</h3><p>切换上方筛选查看其他结果。</p></div>')
      : '<div class="no-issue"><h3>全部通过，可以送审了</h3><p>' + result.checks + ' 项规范没有发现明显问题。提交前再通读一遍确认语义与事实。</p></div>';

    const lineHeightText = stats.lineHeightMin == null
      ? '未显式设置'
      : (stats.lineHeightMin === stats.lineHeightMax
        ? stats.lineHeightMin.toFixed(2)
        : stats.lineHeightMin.toFixed(2) + '–' + stats.lineHeightMax.toFixed(2));

    let imageNote = '';
    if (stats.imagesFailed > 0) {
      const failedUrls = stats.failedImageUrls || [];
      imageNote = '<details class="image-note">' +
        '<summary><b>有 ' + stats.imagesFailed + ' 张图片未能加载</b><span>查看地址</span></summary>' +
        '<p>可能是图床防盗链或网络问题。图片宽度、结尾图和色卡取色会受影响，文字类规则不受影响。</p>' +
        (failedUrls.length
          ? '<ul class="failed-urls">' + failedUrls.map(function (url) {
            return '<li><code>' + escapeHtml(url) + '</code>' +
              '<button class="url-copy" type="button" data-copy-url="' + escapeHtml(url) + '">复制</button></li>';
          }).join('') + '</ul>'
          : '') +
        '</details>';
    }

    el.resultBody.innerHTML =
      '<div class="result-body">' +
        '<div class="score-card">' +
          '<div class="score-ring">' +
            '<svg viewBox="0 0 104 104" width="104" height="104" aria-hidden="true">' +
              '<circle class="track" cx="52" cy="52" r="44" fill="none" stroke-width="7"></circle>' +
              '<circle class="bar" cx="52" cy="52" r="44" fill="none" stroke-width="7" stroke="' + ringColor(tone) + '" ' +
                'stroke-dasharray="' + circumference.toFixed(1) + '" stroke-dashoffset="' + circumference.toFixed(1) + '"></circle>' +
            '</svg>' +
            '<span class="value"><b>' + result.score + '</b><span>SCORE</span></span>' +
          '</div>' +
          '<div class="score-info">' +
            '<span class="grade-badge" data-tone="' + tone + '"><i>' + result.grade.letter + '</i>' + escapeHtml(result.grade.label) + '</span>' +
            '<h3>' + (total ? total + ' 项规范待处理' : '排版规范全部通过') + '</h3>' +
            '<p>' + escapeHtml(result.grade.hint) + '</p>' +
            '<span class="checked">共检查 ' + result.checks + ' 条规则 · 基准字号 ' + stats.baseSize + 'px · 行高 ' + lineHeightText + ' · 最小留白 ' + stats.minInset + 'px</span>' +
          '</div>' +
        '</div>' +
        '<div class="stat-grid">' +
          '<div class="stat"><span>正文字数</span><strong>' + stats.chars.toLocaleString('zh-CN') + '<em>字</em></strong></div>' +
          '<div class="stat"><span>段落</span><strong>' + stats.paragraphs + '<em>段</em></strong></div>' +
          '<div class="stat"><span>图片</span><strong>' + stats.images + '<em>张</em></strong></div>' +
          '<div class="stat"><span>预计阅读</span><strong>' + stats.readingMinutes + '<em>分钟</em></strong></div>' +
        '</div>' +
        imageNote +
        paletteHtml(result.palette) +
        '<div class="result-toolbar">' +
          '<div class="filters">' + filters + '</div>' +
          '<div class="tool-btns">' +
            '<button class="tool-btn" type="button" data-action="preview">预览标注</button>' +
            '<button class="tool-btn" type="button" data-action="image">下载报告图</button>' +
            '<button class="tool-btn" type="button" data-action="copy">复制报告</button>' +
            '<button class="tool-btn" type="button" data-action="download">下载 .md</button>' +
          '</div>' +
        '</div>' +
        '<div class="issue-list" id="issueList">' + issuesHtml + '</div>' +
      '</div>';

    el.resultHint.textContent = total ? '发现 ' + total + ' 类问题' : '全部通过';

    // 分数环动画
    const bar = $('.score-ring .bar', el.resultBody);
    if (bar) {
      requestAnimationFrame(function () {
        bar.style.strokeDashoffset = String(offset);
      });
    }

    bindResultEvents();
  }

  function bindResultEvents() {
    $$('.filter-btn', el.resultBody).forEach(function (button) {
      button.addEventListener('click', function () {
        if (!state.result) return;
        state.filter = button.dataset.filter;
        $$('.filter-btn', el.resultBody).forEach(function (b) { b.classList.toggle('is-active', b === button); });
        renderIssuesOnly();
      });
    });

    $$('[data-goto]', el.resultBody).forEach(function (button) {
      button.addEventListener('click', function () { openPreview(button.dataset.goto); });
    });

    $$('[data-action]', el.resultBody).forEach(function (button) {
      button.addEventListener('click', function () {
        const action = button.dataset.action;
        if (!state.result) return;
        if (action === 'preview') openPreview(null);
        else if (action === 'image') downloadReportImage();
        else if (action === 'copy') copyReport();
        else if (action === 'download') downloadReport();
      });
    });

    $$('[data-hex]', el.resultBody).forEach(function (button) {
      button.addEventListener('click', function () {
        copyText(button.dataset.hex, '已复制 ' + button.dataset.hex);
      });
    });

    $$('[data-copy-url]', el.resultBody).forEach(function (button) {
      button.addEventListener('click', function () {
        copyText(button.dataset.copyUrl, '图片地址已复制');
      });
    });
  }

  function renderIssuesOnly() {
    const result = state.result;
    if (!result) return;
    const visible = state.filter === 'all' ? result.issues : result.issues.filter(function (i) { return i.severity === state.filter; });
    const list = $('#issueList');
    if (!list) return;
    list.innerHTML = visible.length
      ? visible.map(issueCard).join('')
      : '<div class="no-issue"><h3>这一类没有问题</h3><p>切换上方筛选查看其他结果。</p></div>';
    $$('[data-goto]', list).forEach(function (button) {
      button.addEventListener('click', function () { openPreview(button.dataset.goto); });
    });
  }

  /* ------------------------------------------------------------------ *
   * 预览
   * ------------------------------------------------------------------ */
  let lastFocus = null;

  function openPreview(lintId) {
    if (!state.result) return;
    lastFocus = document.activeElement;
    el.previewModal.hidden = false;
    document.body.style.overflow = 'hidden';
    el.previewFrame.srcdoc = XiumiLinter.previewDocument(state.result.previewHtml);
    el.previewFrame.onload = function () {
      if (!lintId) return;
      try {
        const doc = el.previewFrame.contentDocument;
        const target = doc && doc.querySelector('[data-lint-id="' + cssEscape(lintId) + '"]');
        if (!target) return;
        target.scrollIntoView({ block: 'center' });
        target.classList.add('lx-active');
        setTimeout(function () { target.classList.remove('lx-active'); }, 2600);
      } catch (error) {
        /* 预览定位失败不影响文字报告 */
      }
    };
    const closeBtn = $('.icon-btn', el.previewModal);
    if (closeBtn) closeBtn.focus();
  }

  function closePreview() {
    el.previewModal.hidden = true;
    document.body.style.overflow = '';
    el.previewFrame.srcdoc = 'about:blank';
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  $$('[data-close]', el.previewModal).forEach(function (node) {
    node.addEventListener('click', closePreview);
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !el.previewModal.hidden) closePreview();
  });

  /* ------------------------------------------------------------------ *
   * 导出报告
   * ------------------------------------------------------------------ */
  function buildMarkdown(result) {
    const now = new Date();
    const stamp = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' +
      pad(now.getHours()) + ':' + pad(now.getMinutes());
    const lines = [];
    lines.push('# 秀米排版体检报告');
    lines.push('');
    lines.push('- 检测时间：' + stamp);
    lines.push('- 得分：**' + result.score + ' / 100**（' + result.grade.letter + ' · ' + result.grade.label + '）');
    lines.push('- 统计：' + result.stats.chars + ' 字 · ' + result.stats.paragraphs + ' 段 · ' +
      result.stats.images + ' 张图 · 预计阅读 ' + result.stats.readingMinutes + ' 分钟');
    lines.push('- 基准字号：' + result.stats.baseSize + 'px');
    lines.push('');
    if (result.palette && result.palette.length) {
      lines.push('## 文章色卡');
      lines.push('');
      result.palette.forEach(function (item) {
        lines.push('- `' + item.hex + '` ' + item.role);
      });
      lines.push('');
    }
    if (!result.issues.length) {
      lines.push('未发现明显的规范问题，可以送审。');
    } else {
      result.issues.forEach(function (issue) {
        lines.push('## [' + XiumiLinter.SEVERITY_LABEL[issue.severity] + '] ' + issue.title + (issue.count > 1 ? '（' + issue.count + ' 处）' : ''));
        lines.push('');
        lines.push(describe(issue));
        lines.push('');
        lines.push('- 规范：' + issue.spec);
        lines.push('- 建议：' + issue.fix);
        (issue.samples || []).forEach(function (sample) {
          if (sample.lintId) lines.push('- 位置：' + sample.label + '「' + sample.excerpt + '」');
        });
        lines.push('');
      });
    }
    lines.push('---');
    lines.push('由「秀米排版体检」生成，结果为初筛参考，终审请以人工判断为准。');
    return lines.join('\n');
  }

  function copyText(text, message) {
    const done = function () { toast(message || '已复制'); };
    const fallback = function () {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(area);
      area.select();
      try { document.execCommand('copy'); done(); }
      catch (error) { toast('复制失败，请手动选择复制'); }
      area.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else {
      fallback();
    }
  }

  function copyReport() {
    if (!state.result) return;
    copyText(buildMarkdown(state.result), '报告已复制到剪贴板');
  }

  function downloadReport() {
    if (!state.result) return;
    const now = new Date();
    const name = '排版体检报告-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' + pad(now.getHours()) + pad(now.getMinutes()) + '.md';
    const blob = new Blob([buildMarkdown(state.result)], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    toast('报告已开始下载');
  }

  function downloadReportImage() {
    if (!state.result) return;
    if (!window.XiumiReportImage) {
      toast('报告图片组件没有加载，请刷新页面重试');
      return;
    }

    let canvas;
    try {
      canvas = XiumiReportImage.render(state.result);
    } catch (error) {
      console.error(error);
      toast('生成报告图片失败，请重试');
      return;
    }

    const now = new Date();
    const name = '排版体检报告-' + now.getFullYear() + pad(now.getMonth() + 1) + pad(now.getDate()) + '-' +
      pad(now.getHours()) + pad(now.getMinutes()) + '.png';

    const save = function (href, revoke) {
      const link = document.createElement('a');
      link.href = href;
      link.download = name;
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (revoke) setTimeout(function () { URL.revokeObjectURL(href); }, 1500);
      toast('报告图片已开始下载');
    };

    if (canvas.toBlob) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          toast('生成报告图片失败，请重试');
          return;
        }
        save(URL.createObjectURL(blob), true);
      }, 'image/png');
    } else {
      save(canvas.toDataURL('image/png'), false);
    }
  }

  /* ------------------------------------------------------------------ *
   * 规则清单
   * ------------------------------------------------------------------ */
  function renderRules() {
    const rules = XiumiLinter.RULES;
    const levelLabel = { error: '必改', warn: '建议', info: '提示' };
    el.ruleGrid.innerHTML = Object.keys(rules).map(function (key, index) {
      const rule = rules[key];
      const level = RULE_LEVEL[key] || 'warn';
      return '<details class="rule">' +
        '<summary>' +
          '<span class="rule-index">' + pad(index + 1) + '</span>' +
          '<span class="rule-title">' + escapeHtml(rule.name || rule.title) + '</span>' +
          '<span class="rule-flag ' + level + '">' + levelLabel[level] + '</span>' +
        '</summary>' +
        '<div class="rule-body"><b>规范依据</b>' + escapeHtml(rule.spec) + '<br><b>修改建议</b>' + escapeHtml(rule.fix) + '</div>' +
      '</details>';
    }).join('');
  }

  /* ------------------------------------------------------------------ *
   * 启动
   * ------------------------------------------------------------------ */
  function init() {
    syncPasteMeta();
    syncCodeMeta();
    renderRules();
    setTab('paste');

    const params = new URLSearchParams(window.location.search);
    if (params.get('demo') === '1') {
      el.pasteZone.innerHTML = XiumiLinter.sanitize(window.SAMPLE_ARTICLE || '').body.innerHTML;
      watchImages(el.pasteZone);
      syncPasteMeta();
      runCheck().then(function () {
        if (params.get('preview') === '1' && state.result) openPreview(null);
      });
    }
  }

  init();
})();
