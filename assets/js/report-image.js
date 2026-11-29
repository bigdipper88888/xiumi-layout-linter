/*!
 * 秀米排版体检 · 报告图片 (report-image.js)
 * 纯 Canvas 绘制，不依赖任何第三方库，也不会上传内容。
 * 用法：XiumiReportImage.render(result) -> HTMLCanvasElement
 */
(function (global) {
  'use strict';

  const W = 1080;
  const CARD_X = 40;
  const CARD_W = W - 80;
  const PAD = 56;
  const X = CARD_X + PAD;
  const INNER_W = CARD_W - PAD * 2;

  const SANS = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
  const MONO = '"SFMono-Regular", Consolas, "Liberation Mono", monospace';

  const C = {
    paper: '#F5F1E6',
    card: '#FFFDF8',
    ink: '#17251D',
    soft: '#33463C',
    muted: '#66766C',
    faint: '#99A69A',
    line: '#E2DCC9',
    tile: '#F8F5EA',
    green: '#1D6B47',
    greenSoft: '#E6EFE6',
    error: '#BF4A36',
    warn: '#B0761B',
    info: '#4A7D63'
  };

  const TONE = {
    good: '#2B8F61',
    ok: '#4F8E6B',
    warn: '#C08A2A',
    bad: '#C0503C'
  };

  const SEV = {
    error: { color: C.error, label: '错误' },
    warn: { color: C.warn, label: '警告' },
    info: { color: C.info, label: '提示' }
  };

  function setFont(ctx, weight, size, family) {
    ctx.font = weight + ' ' + size + 'px ' + (family || SANS);
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') {
      ctx.roundRect(x, y, w, h, radius);
      return;
    }
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function truncate(ctx, text, maxWidth) {
    const value = String(text == null ? '' : text);
    if (ctx.measureText(value).width <= maxWidth) return value;
    let low = 0;
    let high = value.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (ctx.measureText(value.slice(0, mid) + '…').width <= maxWidth) low = mid;
      else high = mid - 1;
    }
    return value.slice(0, low) + '…';
  }

  function wrap(ctx, text, maxWidth, maxLines) {
    const chars = Array.from(String(text == null ? '' : text));
    const lines = [];
    let line = '';
    chars.forEach(function (char) {
      if (ctx.measureText(line + char).width > maxWidth && line) {
        lines.push(line);
        line = char;
      } else {
        line += char;
      }
    });
    if (line) lines.push(line);
    const limit = maxLines || 2;
    if (lines.length > limit) {
      const kept = lines.slice(0, limit);
      kept[limit - 1] = truncate(ctx, kept[limit - 1] + '…', maxWidth);
      return kept;
    }
    return lines;
  }

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  function formatDate(iso) {
    const d = iso ? new Date(iso) : new Date();
    if (Number.isNaN(d.getTime())) return '';
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) +
      '  ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function drawLogo(ctx, x, y, size) {
    ctx.save();
    const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
    gradient.addColorStop(0, '#2A8A5F');
    gradient.addColorStop(1, '#12492F');
    roundRect(ctx, x, y, size, size, size * 0.24);
    ctx.fillStyle = gradient;
    ctx.fill();

    const sheetX = x + size * 0.19;
    const sheetY = y + size * 0.16;
    roundRect(ctx, sheetX, sheetY, size * 0.48, size * 0.64, size * 0.1);
    ctx.fillStyle = '#FBF6E7';
    ctx.fill();

    ctx.strokeStyle = '#2B8A5F';
    ctx.lineWidth = Math.max(2, size * 0.045);
    ctx.lineCap = 'round';
    [0.3, 0.43, 0.56].forEach(function (offset, index) {
      ctx.beginPath();
      ctx.moveTo(x + size * 0.29, y + size * offset);
      ctx.lineTo(x + size * (index === 2 ? 0.5 : 0.58), y + size * offset);
      ctx.stroke();
    });

    const badgeX = x + size * 0.73;
    const badgeY = y + size * 0.73;
    ctx.beginPath();
    ctx.arc(badgeX, badgeY, size * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#FBF6E7';
    ctx.fill();
    ctx.strokeStyle = '#1D6B47';
    ctx.lineWidth = Math.max(2.5, size * 0.055);
    ctx.beginPath();
    ctx.moveTo(badgeX - size * 0.08, badgeY + size * 0.01);
    ctx.lineTo(badgeX - size * 0.01, badgeY + size * 0.08);
    ctx.lineTo(badgeX + size * 0.1, badgeY - size * 0.07);
    ctx.stroke();
    ctx.restore();
  }

  function drawBadge(ctx, x, y, grade) {
    const tone = TONE[grade.tone] || C.green;
    setFont(ctx, 600, 20);
    const labelWidth = ctx.measureText(grade.label).width;
    const width = 62 + labelWidth + 24;
    roundRect(ctx, x, y, width, 44, 22);
    ctx.fillStyle = tone + '1F';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + 26, y + 22, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.globalAlpha = 0.75;
    ctx.fill();
    ctx.globalAlpha = 1;
    setFont(ctx, 700, 16);
    ctx.fillStyle = tone;
    ctx.textAlign = 'center';
    ctx.fillText(grade.letter, x + 26, y + 28);
    ctx.textAlign = 'left';
    setFont(ctx, 600, 20);
    ctx.fillText(grade.label, x + 50, y + 29);
    return width;
  }

  function paletteRole(item) {
    return item.role || '辅助色';
  }

  function issueLine(issue) {
    if (issue.details && issue.details.length) return issue.details.join('；');
    return issue.spec || '';
  }

  function render(result) {
    const issues = result.issues || [];
    const palette = result.palette || [];
    const stats = result.stats;
    const shownIssues = issues.slice(0, 10);
    const extraIssues = Math.max(0, issues.length - shownIssues.length);

    const headerH = 120;
    const dividerH = 44;
    const scoreH = 210;
    const statsH = 128;
    const paletteH = 190;
    const issueBlockH = issues.length
      ? 56 + shownIssues.length * 80 + (extraIssues ? 40 : 12)
      : 100;
    const footerH = 120;
    const bodyH = headerH + dividerH + scoreH + statsH + paletteH + issueBlockH + footerH;
    const cardH = PAD + bodyH + 40;
    const H = 40 + cardH + 40;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 背景与卡片
    ctx.fillStyle = C.paper;
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W * 0.82, 120, 0, W * 0.82, 120, 720);
    glow.addColorStop(0, 'rgba(214, 228, 210, .65)');
    glow.addColorStop(1, 'rgba(214, 228, 210, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, 720);

    ctx.save();
    ctx.shadowColor = 'rgba(23, 37, 29, .14)';
    ctx.shadowBlur = 46;
    ctx.shadowOffsetY = 18;
    roundRect(ctx, CARD_X, 40, CARD_W, cardH, 36);
    ctx.fillStyle = C.card;
    ctx.fill();
    ctx.restore();

    // 顶部
    let y = 40 + PAD;
    drawLogo(ctx, X, y, 64);

    setFont(ctx, 700, 34);
    ctx.fillStyle = C.ink;
    ctx.fillText('秀米排版体检', X + 86, y + 34);
    setFont(ctx, 400, 19);
    ctx.fillStyle = C.muted;
    ctx.fillText('南农植保青年 · 公众号排版规范自检', X + 86, y + 64);

    setFont(ctx, 400, 17);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.faint;
    ctx.fillText(formatDate(result.checkedAt), X + INNER_W, y + 30);
    ctx.textAlign = 'left';

    y += headerH;
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X, y);
    ctx.lineTo(X + INNER_W, y);
    ctx.stroke();
    y += dividerH;

    // 分数
    const tone = TONE[result.grade.tone] || C.green;
    setFont(ctx, 700, 148, SANS);
    ctx.fillStyle = tone;
    ctx.fillText(String(result.score), X, y + 124);
    const scoreWidth = ctx.measureText(String(result.score)).width;
    setFont(ctx, 400, 28);
    ctx.fillStyle = C.faint;
    ctx.fillText('/ 100', X + scoreWidth + 14, y + 122);

    drawBadge(ctx, 500, y + 8, result.grade);

    setFont(ctx, 700, 31);
    ctx.fillStyle = C.ink;
    const headline = issues.length ? issues.length + ' 项规范待处理' : '排版规范全部通过';
    ctx.fillText(headline, 500, y + 92);

    setFont(ctx, 400, 20);
    ctx.fillStyle = C.soft;
    const hintLines = wrap(ctx, result.grade.hint || '', 440, 2);
    hintLines.forEach(function (line, index) {
      ctx.fillText(line, 500, y + 132 + index * 28);
    });

    setFont(ctx, 400, 15);
    ctx.fillStyle = C.faint;
    ctx.fillText('共检查 ' + result.checks + ' 条规则 · 基准字号 ' + stats.baseSize + 'px · 最小留白 ' + stats.minInset + 'px', 500, y + 196);

    y += scoreH;

    // 统计
    const statItems = [
      ['正文字数', String(stats.chars), '字'],
      ['段落', String(stats.paragraphs), '段'],
      ['图片', String(stats.images), '张'],
      ['预计阅读', String(stats.readingMinutes), '分钟']
    ];
    const statGap = 12;
    const statW = (INNER_W - statGap * 3) / 4;
    statItems.forEach(function (item, index) {
      const tileX = X + index * (statW + statGap);
      roundRect(ctx, tileX, y, statW, 100, 14);
      ctx.fillStyle = C.tile;
      ctx.fill();
      setFont(ctx, 400, 15);
      ctx.fillStyle = C.muted;
      ctx.fillText(item[0], tileX + 20, y + 32);
      setFont(ctx, 700, 32);
      ctx.fillStyle = C.ink;
      ctx.fillText(item[1], tileX + 20, y + 78);
      const valueWidth = ctx.measureText(item[1]).width;
      setFont(ctx, 400, 14);
      ctx.fillStyle = C.muted;
      ctx.fillText(item[2], tileX + 24 + valueWidth, y + 78);
    });

    y += statsH;

    // 色卡
    setFont(ctx, 700, 23);
    ctx.fillStyle = C.ink;
    ctx.fillText('文章色卡', X, y + 26);
    setFont(ctx, 400, 15);
    ctx.fillStyle = C.faint;
    ctx.textAlign = 'right';
    ctx.fillText('取自文字 / 底色 / 线条 / 图片', X + INNER_W, y + 26);
    ctx.textAlign = 'left';

    if (palette.length) {
      const gap = 14;
      const itemW = (INNER_W - gap * (palette.length - 1)) / palette.length;
      palette.forEach(function (item, index) {
        const itemX = X + index * (itemW + gap);
        roundRect(ctx, itemX, y + 46, itemW, 54, 9);
        ctx.fillStyle = item.hex;
        ctx.fill();
        ctx.strokeStyle = 'rgba(23,37,29,.10)';
        ctx.lineWidth = 1;
        ctx.stroke();

        setFont(ctx, 600, 15, MONO);
        ctx.fillStyle = C.soft;
        ctx.fillText(truncate(ctx, item.hex, itemW), itemX, y + 124);

        setFont(ctx, 400, 13);
        ctx.fillStyle = C.muted;
        ctx.fillText(truncate(ctx, paletteRole(item), itemW), itemX, y + 146);
      });
    } else {
      setFont(ctx, 400, 17);
      ctx.fillStyle = C.faint;
      ctx.fillText('未提取到可用的排版颜色', X, y + 70);
    }

    y += paletteH;

    // 问题列表
    if (issues.length) {
      setFont(ctx, 700, 23);
      ctx.fillStyle = C.ink;
      ctx.fillText('待处理问题', X, y + 26);
      setFont(ctx, 400, 15);
      ctx.fillStyle = C.faint;
      ctx.textAlign = 'right';
      ctx.fillText('按严重程度排序', X + INNER_W, y + 26);
      ctx.textAlign = 'left';

      shownIssues.forEach(function (issue, index) {
        const rowY = y + 56 + index * 80;
        const sev = SEV[issue.severity] || SEV.info;

        ctx.beginPath();
        ctx.arc(X + 6, rowY + 16, 5, 0, Math.PI * 2);
        ctx.fillStyle = sev.color;
        ctx.fill();

        setFont(ctx, 600, 20);
        ctx.fillStyle = C.ink;
        ctx.fillText(truncate(ctx, issue.title, 700), X + 26, rowY + 23);

        if (issue.count > 1) {
          setFont(ctx, 400, 14);
          ctx.fillStyle = C.muted;
          ctx.textAlign = 'right';
          ctx.fillText(issue.count + ' 处', X + INNER_W, rowY + 22);
          ctx.textAlign = 'left';
        }

        setFont(ctx, 400, 16);
        ctx.fillStyle = C.muted;
        ctx.fillText(truncate(ctx, issueLine(issue), 820), X + 26, rowY + 52);

        if (index < shownIssues.length - 1) {
          ctx.strokeStyle = '#EEE9DA';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(X + 26, rowY + 68);
          ctx.lineTo(X + INNER_W, rowY + 68);
          ctx.stroke();
        }
      });

      if (extraIssues) {
        setFont(ctx, 400, 15);
        ctx.fillStyle = C.faint;
        ctx.fillText('另有 ' + extraIssues + ' 项问题，详见文字报告', X + 26, y + 56 + shownIssues.length * 80 + 22);
      }
    } else {
      const checkX = X + 34;
      const checkY = y + 44;
      ctx.beginPath();
      ctx.arc(checkX, checkY, 24, 0, Math.PI * 2);
      ctx.fillStyle = C.greenSoft;
      ctx.fill();
      ctx.strokeStyle = C.green;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(checkX - 9, checkY);
      ctx.lineTo(checkX - 2, checkY + 8);
      ctx.lineTo(checkX + 10, checkY - 8);
      ctx.stroke();

      setFont(ctx, 600, 22);
      ctx.fillStyle = C.green;
      ctx.fillText('全部通过，可以送审了', X + 76, y + 40);
      setFont(ctx, 400, 16);
      ctx.fillStyle = C.muted;
      ctx.fillText('提交前再通读一遍，确认语义与事实。', X + 76, y + 70);
    }

    y += issueBlockH;

    // 页脚
    ctx.strokeStyle = C.line;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(X, y + 18);
    ctx.lineTo(X + INNER_W, y + 18);
    ctx.stroke();

    setFont(ctx, 400, 15);
    ctx.fillStyle = C.muted;
    ctx.fillText('南农植保青年 · 全媒体推送部', X, y + 52);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.green;
    ctx.fillText('秀米排版体检', X + INNER_W, y + 52);
    ctx.textAlign = 'left';

    setFont(ctx, 400, 13);
    ctx.fillStyle = C.faint;
    ctx.fillText('检测结果为初筛参考，终审请以人工判断为准', X, y + 82);

    return canvas;
  }

  global.XiumiReportImage = {
    render: render,
    width: W
  };
})(window);
