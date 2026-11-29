/*!
 * 秀米排版体检 · 规则引擎 (analyzer.js)
 * 依据《全媒体推送部规范》中的「格式规范」与《排版教程》整理。
 * 纯前端、零依赖：所有内容仅在本地浏览器内解析，不会上传到任何服务器。
 */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. 规则元信息：报告里展示的标题、规范依据、修改建议
   * ------------------------------------------------------------------ */
  const RULES = {
    'font-size': {
      name: '正文字号',
      title: '正文字号不符合规范',
      spec: '基础字号为 16；文字过多、图片少的情况改为 14',
      fix: '选中正文，在秀米右侧「字号」中统一设为 16px（长文且配图少时可用 14px）。'
    },
    'line-height': {
      name: '行间距',
      title: '行间距不在 1.8–2.2 之间',
      spec: '行间距 1.8–2.2',
      fix: '在秀米「行距」中设为 1.8–2.0，长文可到 2.2；避免使用浏览器默认行高。'
    },
    'letter-spacing': {
      name: '字间距',
      title: '字间距超出 0–1',
      spec: '字间距 0–1',
      fix: '把字间距调回 0–1px，过大的字距会显得松散、影响阅读。'
    },
    'indent': {
      name: '首行缩进',
      title: '正文段落缺少首行缩进',
      spec: '每段落首行缩进（不能打空格）',
      fix: '用段落样式的「首行缩进 2 字符」实现，不要手动敲空格。'
    },
    'indent-space': {
      name: '空格缩进',
      title: '用空格代替了首行缩进',
      spec: '每段落首行缩进（不能打空格）',
      fix: '删掉行首的全角/半角空格，改用 text-indent: 2em（秀米「首行缩进」）。'
    },
    'margin': {
      name: '左右留白',
      title: '左右留白不足或过宽',
      spec: '卡片外文字左右边距 18–25，卡片内文字一般不需左右边距',
      fix: '给最外层容器留 18–25px 的左右边距，让文字不顶到屏幕边缘。'
    },
    'heading': {
      name: '标题层级',
      title: '标题层级不清晰',
      spec: '一二三级标题用大小 / 加粗 / 文字底色区分；标题和正文字号从大到小',
      fix: '一级标题 > 二级标题 > 三级标题 > 正文，至少用字号、加粗、底色中的一种拉开差距。'
    },
    'emphasis': {
      name: '重点标记',
      title: '重点文字没有标记',
      spec: '重点文字标记（加粗 / 划线 / 底色）',
      fix: '给关键句、重点词加粗或加底色，方便读者快速抓重点。'
    },
    'ending-image': {
      name: '结尾图片',
      title: '结尾缺少公众号图片',
      spec: '结尾放推送公众号图片，留出左右边距',
      fix: '在文末放公众号二维码 / 引导关注图，并让图片左右留出边距。'
    },
    'signature': {
      name: '结尾署名',
      title: '结尾署名不完整',
      spec: '结尾署名：图文来源 | …，编辑 | …，校对 | …，审核 | 陈志亮（党委副书记）',
      fix: '按四行补齐署名，字段顺序保持「图文来源 → 编辑 → 校对 → 审核」。'
    },
    'pipe': {
      name: '竖线空格',
      title: '署名竖线格式不规范',
      spec: '竖线两边都要打空格（图文来源 | 视情况而定）',
      fix: '改成「字段 + 空格 + | + 空格 + 内容」，并使用半角竖线 |。'
    },
    'image-width': {
      name: '图片宽度',
      title: '图片宽度异常',
      spec: '卡片也不要撑满整个屏幕，图片要留出边距',
      fix: '把图片宽度设为 100% 以内，或给父容器加左右边距。'
    },
    'stray': {
      name: '空格空行',
      title: '存在莫名的空格或空行',
      spec: '页面上不能有莫名的空格、空行；首行缩进不能打空格',
      fix: '删掉空段落、行尾空格、连续空格、全角空格和多余换行，改用段落间距与首行缩进控制留白。'
    },
    'paragraph-length': {
      name: '段落长度',
      title: '段落过长',
      spec: '正文中如果文字太多，可以挑关键句或重点词加粗',
      fix: '把长段落按语义拆成 2–3 段，并为关键句加粗。'
    }
  };

  const SEVERITY = { error: 3, warn: 2, info: 1 };
  const SEVERITY_LABEL = { error: '错误', warn: '警告', info: '提示' };
  const SIGNATURE_RE = /^(图文来源|编辑|校对|审核)\s*[|｜]/;
  const SIGNATURE_FIELDS = ['图文来源', '编辑', '校对', '审核'];

  const BASE_CSS = [
    'html,body{margin:0;padding:0;background:#fff;}',
    'body{width:375px;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;',
    'font-size:16px;line-height:1.8;color:#222;overflow-wrap:break-word;}',
    'img{height:auto;}',
    'table{border-collapse:collapse;max-width:100%;}'
  ].join('');

  /* ------------------------------------------------------------------ *
   * 2. 工具函数
   * ------------------------------------------------------------------ */
  function toNum(value, fallback) {
    const n = parseFloat(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function isTransparent(color) {
    if (!color) return true;
    if (color === 'transparent') return true;
    return /^rgba?\(\s*0,\s*0,\s*0,\s*0\s*\)$/.test(color);
  }

  function excerpt(text, max) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    const limit = max || 42;
    return t.length > limit ? t.slice(0, limit) + '…' : t;
  }

  function cssEscape(value) {
    if (global.CSS && typeof global.CSS.escape === 'function') return global.CSS.escape(value);
    return String(value).replace(/["\\]/g, '\\$&');
  }

  function worst(a, b) {
    return SEVERITY[a] >= SEVERITY[b] ? a : b;
  }

  /* ------------------------------------------------------------------ *
   * 3. 清洗 HTML：去掉脚本与事件，避免预览执行外部代码
   * ------------------------------------------------------------------ */
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(String(html || ''), 'text/html');
    doc.querySelectorAll('script,style,link,meta,iframe,object,embed,form,input,button,textarea,select,video,audio,source').forEach(function (el) {
      el.remove();
    });
    doc.body.querySelectorAll('*').forEach(function (el) {
      Array.prototype.slice.call(el.attributes).forEach(function (attr) {
        const name = attr.name.toLowerCase();
        const value = String(attr.value || '');
        if (name.indexOf('on') === 0) el.removeAttribute(attr.name);
        if ((name === 'href' || name === 'src' || name === 'xlink:href') && /^\s*(javascript|vbscript|data:text\/html)/i.test(value)) {
          el.removeAttribute(attr.name);
        }
        if (name === 'style' && /expression\s*\(|url\s*\(\s*['"]?\s*javascript:/i.test(value)) {
          el.removeAttribute(attr.name);
        }
      });
    });

    // 图片地址规范化：懒加载、协议相对地址、微信图床 http
    doc.body.querySelectorAll('img').forEach(function (img) {
      const lazy = img.getAttribute('data-src') || img.getAttribute('data-original') ||
        img.getAttribute('data-actualsrc') || img.getAttribute('data-lazy-src');
      let src = (img.getAttribute('src') || '').trim();
      // 有 data-src 时优先使用它：微信文章的 src 经常只是缩略图或占位图
      if (lazy && lazy.trim()) src = lazy.trim();

      if (src.indexOf('//') === 0) src = 'https:' + src;
      if (/^http:\/\/([^/]+\.)?qpic\.cn/i.test(src)) src = src.replace(/^http:/i, 'https:');
      // 微信图床的 /64、/128 缩略路径会返回 400，换成可用的 /640
      if (/^https:\/\/[^/]*qpic\.cn\//i.test(src)) {
        src = src.replace(/\/(?:64|128)(?=[?#]|$)/, '/640');
      }
      if (src) img.setAttribute('src', src);
      // 秀米图床会校验 Referer：来自 github.io 等外部站点会 403，去掉 Referer 才能加载
      if (/^https?:\/\//i.test(src)) img.setAttribute('referrerpolicy', 'no-referrer');
      img.setAttribute('loading', 'eager');
    });

    return doc;
  }

  /* ------------------------------------------------------------------ *
   * 4. 在离屏 iframe 中排版，拿到真实的 computed style
   * ------------------------------------------------------------------ */
  function withFrame(html, callback) {
    return new Promise(function (resolve, reject) {
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.setAttribute('tabindex', '-1');
      frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:375px;height:900px;border:0;visibility:hidden;';
      frame.srcdoc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><style>' + BASE_CSS + '</style></head><body>' + html + '</body></html>';
      let done = false;
      const finish = function () {
        if (done) return;
        done = true;
        try {
          resolve(callback(frame));
        } catch (err) {
          reject(err);
        } finally {
          frame.remove();
        }
      };
      frame.addEventListener('load', finish);
      // 兜底：远程图片较慢时 load 可能迟迟不触发，最多等 6 秒
      setTimeout(finish, 6000);
      document.body.appendChild(frame);
    });
  }

  /* ------------------------------------------------------------------ *
   * 5. 段落识别
   * ------------------------------------------------------------------ */
  function nearestBlock(el, win) {
    let cur = el;
    const body = win.document.body;
    while (cur && cur !== body) {
      const display = win.getComputedStyle(cur).display;
      if (display === 'inline-block' || display === 'inline-flex' || display === 'inline-grid' || display === 'table-cell') return cur;
      if (display && display.indexOf('inline') !== 0 && display !== 'contents') return cur;
      cur = cur.parentElement;
    }
    return body;
  }

  function blockText(el) {
    const parts = [];
    (function walk(node) {
      Array.prototype.forEach.call(node.childNodes, function (child) {
        if (child.nodeType === 3) {
          parts.push(child.nodeValue);
        } else if (child.nodeType === 1) {
          const tag = child.tagName.toLowerCase();
          if (tag === 'br') parts.push('\n');
          else if (tag === 'script' || tag === 'style') return;
          else walk(child);
        }
      });
    })(el);
    return parts.join('')
      .replace(/\u00a0/g, ' ')
      .split('\n')
      .map(function (line) { return line.replace(/[ \t]+/g, ' ').trim(); })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function horizontalInsets(el, win, body, bodyWidth) {
    const rect = el.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    const cs = win.getComputedStyle(el);
    const pl = toNum(cs.paddingLeft, 0);
    const pr = toNum(cs.paddingRight, 0);
    const left = rect.left - bodyRect.left + pl;
    const right = bodyRect.right - rect.right + pr;
    return {
      left: round1(Math.max(0, left)),
      right: round1(Math.max(0, right)),
      min: round1(Math.max(0, Math.min(left, right)))
    };
  }

  function paddedDepth(el, win, body) {
    let depth = 0;
    let cur = el;
    while (cur && cur !== body) {
      const cs = win.getComputedStyle(cur);
      if (toNum(cs.paddingLeft, 0) > 2 || toNum(cs.paddingRight, 0) > 2) depth += 1;
      cur = cur.parentElement;
    }
    return depth;
  }

  function hasBackground(cs) {
    return !isTransparent(cs.backgroundColor) && cs.backgroundColor !== 'rgb(255, 255, 255)';
  }

  /* ------------------------------------------------------------------ *
   * 5.5 颜色工具：把整篇文章的用色聚合成色卡
   * ------------------------------------------------------------------ */
  function parseCssColor(value) {
    if (!value) return null;
    const match = String(value).match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+))?\s*\)/i);
    if (!match) return null;
    return {
      r: Number(match[1]),
      g: Number(match[2]),
      b: Number(match[3]),
      a: match[4] === undefined ? 1 : Number(match[4])
    };
  }

  function rgbToHex(color) {
    const toHex = function (n) { return Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0'); };
    return '#' + toHex(color.r) + toHex(color.g) + toHex(color.b);
  }

  function colorLightness(color) {
    return (0.299 * color.r + 0.587 * color.g + 0.114 * color.b) / 255;
  }

  function colorSaturation(color) {
    const max = Math.max(color.r, color.g, color.b);
    const min = Math.min(color.r, color.g, color.b);
    return max === 0 ? 0 : (max - min) / max;
  }

  function colorDistance(a, b) {
    return Math.sqrt(
      Math.pow(a.r - b.r, 2) + Math.pow(a.g - b.g, 2) + Math.pow(a.b - b.b, 2)
    );
  }

  /* ------------------------------------------------------------------ *
   * 6. 主分析函数
   * ------------------------------------------------------------------ */
  async function analyze(inputHtml) {
    const doc = sanitize(inputHtml);
    const plain = (doc.body ? doc.body.textContent : '').replace(/\s+/g, '');

    if (!plain && !doc.body.querySelector('img')) {
      throw new Error('没有识别到可检测的内容，请先粘贴秀米图文或上传 HTML 文件。');
    }

    // 给每个元素编号，便于报告定位回预览
    Array.prototype.forEach.call(doc.body.querySelectorAll('*'), function (el, i) {
      el.setAttribute('data-lint-id', 'lx' + i);
    });

    const sourceHtml = doc.body.innerHTML;

    const core = await withFrame(sourceHtml, function (frame) {
      const win = frame.contentWindow;
      const idoc = frame.contentDocument;
      const body = idoc.body;
      const bodyWidth = body.getBoundingClientRect().width || 375;

      /* ---- 6.1 收集文本块 ---- */
      const blocks = [];
      const seen = new Map();
      {
        const walker = idoc.createTreeWalker(body, NodeFilter.SHOW_TEXT, null);
        let node;
        while ((node = walker.nextNode())) {
          if (!node.nodeValue || !node.nodeValue.trim()) continue;
          const el = node.parentElement;
          if (!el) continue;
          const inlineStyle = win.getComputedStyle(el);
          if (inlineStyle.display === 'none' || inlineStyle.visibility === 'hidden') continue;
          const blockEl = nearestBlock(el, win);
          let rec = seen.get(blockEl);
          if (!rec) {
            rec = { el: blockEl, firstEl: el, nodes: [] };
            seen.set(blockEl, rec);
          }
          rec.nodes.push(node);
        }
      }

      seen.forEach(function (rec, blockEl) {
        const text = blockText(blockEl) || rec.nodes.map(function (n) { return n.nodeValue; }).join('').trim();
        if (!text) return;
        const bcs = win.getComputedStyle(blockEl);
        if (bcs.display === 'none') return;
        const tcs = win.getComputedStyle(rec.firstEl);
        const fontSize = toNum(tcs.fontSize, 16);
        const lineHeightRaw = tcs.lineHeight;
        const lineHeightPx = lineHeightRaw === 'normal' ? null : toNum(lineHeightRaw, NaN);
        const lineHeight = Number.isFinite(lineHeightPx) ? lineHeightPx / fontSize : null;
        const rawJoined = rec.nodes.map(function (n) { return n.nodeValue; }).join('');
        const leadMatch = rawJoined.match(/^[\u3000\u00a0 ]{2,}/);
        const strayBody = rawJoined.replace(/^[\u3000\u00a0 ]+/, '');
        const stray = {
          nbsp: (strayBody.match(/\u00a0/g) || []).length,
          tab: (strayBody.match(/\t/g) || []).length,
          double: (strayBody.match(/[ \u3000]{2,}/g) || []).length,
          punct: (strayBody.match(/[ \u3000]+[，。！？；：、）》」]/g) || []).length +
            (strayBody.match(/[（《「][ \u3000]+/g) || []).length,
          trailing: 0
        };
        rec.nodes.forEach(function (n) {
          const value = n.nodeValue || '';
          if (/[ \u3000]+$/.test(value) && !/\n[ \u3000]*$/.test(value)) stray.trailing += 1;
        });
        // 重点标记可能只落在段内的某个 span 上，需要逐个检查后代的样式
        let emphasized = false;
        const styledNodes = [blockEl].concat(Array.prototype.slice.call(blockEl.querySelectorAll('*')));
        for (let si = 0; si < styledNodes.length; si += 1) {
          const scs = win.getComputedStyle(styledNodes[si]);
          const bold = (parseInt(scs.fontWeight, 10) || 400) >= 600;
          const underlined = /underline/.test((scs.textDecorationLine || '') + ' ' + (scs.textDecoration || ''));
          const bordered = (parseInt(scs.borderTopWidth, 10) || 0) + (parseInt(scs.borderBottomWidth, 10) || 0) > 0;
          const filled = scs.display.indexOf('inline') === 0 && !isTransparent(scs.backgroundColor) && scs.backgroundColor !== 'rgb(255, 255, 255)';
          if (bold || underlined || filled || bordered) { emphasized = true; break; }
        }
        blocks.push({
          el: blockEl,
          lintId: blockEl.getAttribute('data-lint-id'),
          text: text,
          stray: stray,
          leadingSpace: leadMatch ? leadMatch[0].length : 0,
          emphasized: emphasized,
          chars: text.replace(/\s/g, '').length,
          fontSize: round1(fontSize),
          lineHeight: lineHeight == null ? null : round1(lineHeight),
          letterSpacing: tcs.letterSpacing === 'normal' ? 0 : round1(toNum(tcs.letterSpacing, 0)),
          fontWeight: parseInt(tcs.fontWeight, 10) || 400,
          decoration: (tcs.textDecorationLine || '') + ' ' + (tcs.textDecoration || ''),
          background: tcs.backgroundColor,
          color: tcs.color,
          align: bcs.textAlign,
          indent: round1(toNum(bcs.textIndent, 0)),
          inset: horizontalInsets(blockEl, win, body, bodyWidth),
          depth: paddedDepth(blockEl, win, body)
        });
      });

      blocks.forEach(function (b, i) { b.index = i + 1; b.label = '第 ' + (i + 1) + ' 段'; });

      /* ---- 6.2 基准字号：长句的众数 ---- */
      const sizeCount = new Map();
      blocks.forEach(function (b) {
        if (b.chars < 20) return;
        if (SIGNATURE_RE.test(b.text.split('\n')[0])) return;
        const key = b.fontSize;
        sizeCount.set(key, (sizeCount.get(key) || 0) + 1);
      });
      let baseSize = 16;
      let best = -1;
      sizeCount.forEach(function (count, size) {
        if (count > best) { best = count; baseSize = size; }
      });

      /* ---- 6.3 标题判定 ---- */
      function looksLikeHeading(b) {
        const t = b.text.replace(/\n/g, ' ').trim();
        if (t.length < 2 || t.length > 32) return false;
        if (/[。！？；，、]$/.test(t)) return false;
        if (SIGNATURE_RE.test(t)) return false;
        if (b.chars > 28) return false;
        const bold = b.fontWeight >= 600;
        const big = b.fontSize > baseSize + 0.5;
        const bg = hasBackground({ backgroundColor: b.background });
        const underlined = /underline/.test(b.decoration);
        if (b.align === 'center' && (big || bold || bg)) return true;
        return big || bg || (bold && (t.length <= 20 || underlined));
      }
      blocks.forEach(function (b) { b.isHeading = looksLikeHeading(b); });

      /* ---- 6.4 署名行 ---- */
      const allLines = [];
      blocks.forEach(function (b) {
        b.text.split('\n').forEach(function (line) {
          const t = line.trim();
          if (t) allLines.push({ text: t, block: b });
        });
      });
      const sigEntries = allLines.filter(function (line) { return SIGNATURE_RE.test(line.text); });
      const sigLabels = new Set(sigEntries.map(function (e) { return (e.text.match(SIGNATURE_RE) || [])[1]; }));

      /* ---- 6.5 问题收集器（同一规则聚合成一条） ---- */
      const findings = new Map();
      function flag(rule, severity, sample, detail) {
        let f = findings.get(rule);
        if (!f) {
          f = { rule: rule, severity: severity, count: 0, samples: [], details: [] };
          findings.set(rule, f);
        }
        f.count += 1;
        f.severity = worst(f.severity, severity);
        if (sample && f.samples.length < 3) {
          const exists = f.samples.some(function (s) { return s.lintId === sample.lintId; });
          if (!exists) f.samples.push(sample);
        }
        if (detail && f.details.length < 6 && f.details.indexOf(detail) === -1) f.details.push(detail);
      }
      function sampleOf(b) {
        return { lintId: b.lintId, label: b.label, excerpt: excerpt(b.text) };
      }

      const totalChars = blocks.reduce(function (sum, b) { return sum + b.chars; }, 0);
      const images = Array.prototype.slice.call(body.querySelectorAll('img'));
      const measuredImages = images.filter(function (img) {
        return img.getBoundingClientRect().width > 0;
      });
      const failedImages = images.filter(function (img) {
        return img.complete && img.naturalWidth === 0;
      });
      const imagesFailed = failedImages.length;
      const bodyParagraphs = blocks.filter(function (b) {
        return !b.isHeading && b.chars >= 15 && !SIGNATURE_RE.test(b.text.split('\n')[0]) && b.align !== 'center';
      });

      /* ---- 规则 1：正文字号 ---- */
      bodyParagraphs.forEach(function (b) {
        const is14 = b.fontSize >= 13.5 && b.fontSize <= 14.5;
        const is16 = b.fontSize >= 15.5 && b.fontSize <= 16.5;
        if (is16) return;
        if (is14) {
          const textHeavy = totalChars >= 600 && images.length <= 3;
          if (!textHeavy) {
            flag('font-size', 'warn', sampleOf(b), b.fontSize + 'px');
          }
          return;
        }
        flag('font-size', 'error', sampleOf(b), b.fontSize + 'px');
      });

      /* ---- 规则 2：行间距 ---- */
      bodyParagraphs.forEach(function (b) {
        if (b.lineHeight == null) {
          flag('line-height', 'warn', sampleOf(b), '未设置');
          return;
        }
        if (b.lineHeight < 1.75 || b.lineHeight > 2.25) {
          flag('line-height', 'warn', sampleOf(b), b.lineHeight.toFixed(2));
        }
      });

      /* ---- 规则 3：字间距 ---- */
      bodyParagraphs.forEach(function (b) {
        if (b.letterSpacing > 1.05) flag('letter-spacing', 'warn', sampleOf(b), b.letterSpacing + 'px');
        else if (b.letterSpacing < -0.05) flag('letter-spacing', 'info', sampleOf(b), b.letterSpacing + 'px');
      });

      /* ---- 规则 4：首行缩进 ---- */
      bodyParagraphs.forEach(function (b) {
        if (b.chars < 25) return;
        if (b.leadingSpace) {
          flag('indent-space', 'error', sampleOf(b), '行首 ' + b.leadingSpace + ' 个空白字符');
          return;
        }
        if (b.align === 'center' || b.align === 'right') return;
        if (b.indent < b.fontSize * 0.9) {
          flag('indent', 'warn', sampleOf(b), b.indent + 'px');
        }
      });

      /* ---- 规则 5：左右留白 ---- */
      const marginTargets = blocks.filter(function (b) {
        return b.chars >= 8 && !SIGNATURE_RE.test(b.text.split('\n')[0]);
      });
      if (marginTargets.length) {
        let tight = null;
        let wide = null;
        marginTargets.forEach(function (b) {
          if (b.inset.min < 17.5 && (!tight || b.inset.min < tight.inset.min)) tight = b;
          if (b.inset.min > 25.5 && b.depth <= 1 && (!wide || b.inset.min > wide.inset.min)) wide = b;
        });
        if (tight) {
          flag('margin', 'warn', sampleOf(tight), '最窄处 ' + tight.inset.min + 'px');
        }
        if (wide) {
          flag('margin', 'info', sampleOf(wide), '最宽处 ' + wide.inset.min + 'px');
        }
      }

      /* ---- 规则 6：标题层级 ---- */
      const headings = blocks.filter(function (b) { return b.isHeading; });
      if (!headings.length) {
        if (totalChars >= 300) {
          flag('heading', 'info', sampleOf(blocks[0]), '全文未识别到标题');
        }
      } else {
        const maxHead = Math.max.apply(null, headings.map(function (h) { return h.fontSize; }));
        if (maxHead <= baseSize + 0.2) {
          flag('heading', 'info', sampleOf(headings[0]), '标题与正文同为 ' + baseSize + 'px');
        }
        headings.forEach(function (h) {
          if (h.fontSize < baseSize - 0.2) {
            flag('heading', 'warn', sampleOf(h), '标题仅 ' + h.fontSize + 'px，小于正文 ' + baseSize + 'px');
          }
        });
        const order = [];
        headings.forEach(function (h) {
          if (!order.some(function (o) { return o.size === h.fontSize; })) order.push({ size: h.fontSize, b: h });
        });
        for (let i = 1; i < order.length; i += 1) {
          if (order[i].size > order[i - 1].size + 0.3) {
            flag('heading', 'warn', sampleOf(order[i].b), '字号由 ' + order[i - 1].size + 'px 变为 ' + order[i].size + 'px');
            break;
          }
        }
      }

      /* ---- 规则 7：重点标记 ---- */
      const emphasized = blocks.filter(function (b) {
        if (b.isHeading) return false;
        return b.emphasized;
      });
      if (!emphasized.length && totalChars >= 250) {
        flag('emphasis', 'info', sampleOf(blocks[0]), '全文 ' + totalChars + ' 字，无加粗/划线/底色');
      }

      /* ---- 规则 8：结尾公众号图片 ---- */
      const scrollHeight = Math.max(body.scrollHeight, body.getBoundingClientRect().height);
      if (!images.length) {
        flag('ending-image', 'warn', null, '全文没有图片');
      } else {
        const lastImg = images[images.length - 1];
        const top = lastImg.getBoundingClientRect().top;
        if (scrollHeight > 200 && top < scrollHeight * 0.55) {
          flag('ending-image', 'warn', null, '最后一张图在文中靠前位置');
        }
      }

      /* ---- 规则 9：结尾署名 ---- */
      const missing = SIGNATURE_FIELDS.filter(function (field) { return !sigLabels.has(field); });
      if (!sigEntries.length) {
        flag('signature', 'error', null, '未找到「图文来源 / 编辑 / 校对 / 审核」');
      } else if (missing.length) {
        flag('signature', 'warn', { lintId: sigEntries[0].block.lintId, label: sigEntries[0].block.label, excerpt: excerpt(sigEntries[0].text) },
          '缺少：' + missing.join('、'));
      }
      if (sigEntries.length) {
        const lastSigIndex = Math.max.apply(null, sigEntries.map(function (e) { return e.block.index; }));
        if (lastSigIndex < blocks.length * 0.7) {
          flag('signature', 'info', null, '署名位于全文前 70%');
        }
        const seq = sigEntries.map(function (e) { return (e.text.match(SIGNATURE_RE) || [])[1]; })
          .filter(function (v, i, arr) { return arr.indexOf(v) === i; });
        const expected = SIGNATURE_FIELDS.filter(function (f) { return seq.indexOf(f) !== -1; });
        if (seq.join('|') !== expected.join('|')) {
          flag('signature', 'info', null, '当前顺序：' + seq.join(' → '));
        }
      }

      /* ---- 规则 10：竖线空格 ---- */
      sigEntries.forEach(function (entry) {
        if (entry.text.indexOf('｜') !== -1) {
          flag('pipe', 'warn', { lintId: entry.block.lintId, label: entry.block.label, excerpt: excerpt(entry.text) }, '使用了全角竖线 ｜');
        }
        if (/[^\s|]\||\|[^\s|]/.test(entry.text)) {
          flag('pipe', 'error', { lintId: entry.block.lintId, label: entry.block.label, excerpt: excerpt(entry.text) }, '竖线两侧缺少空格');
        }
      });

      /* ---- 规则 11：图片宽度 ---- */
      measuredImages.forEach(function (img) {
        const rect = img.getBoundingClientRect();
        const lintId = img.getAttribute('data-lint-id');
        if (rect.width > bodyWidth + 1) {
          flag('image-width', 'error', { lintId: lintId, label: '图片', excerpt: excerpt(img.getAttribute('alt') || img.getAttribute('src') || '图片', 40) },
            '宽度 ' + Math.round(rect.width) + 'px，超出 375px');
        } else if (rect.width >= bodyWidth - 1) {
          flag('image-width', 'info', { lintId: lintId, label: '图片', excerpt: '撑满屏幕宽度' }, '撑满屏幕');
        }
      });

      /* ---- 规则 12：莫名的空格 / 空行 ---- */
      let emptyCount = 0;
      let straySample = null;
      Array.prototype.forEach.call(body.querySelectorAll('p,section,div'), function (el) {
        if (el.textContent.trim()) return;
        if (el.querySelector('img,video,svg,table')) return;
        const rect = el.getBoundingClientRect();
        if (rect.height < 10) return;
        if (el.querySelector('p,section,div')) return;
        emptyCount += 1;
        if (!straySample) {
          straySample = { lintId: el.getAttribute('data-lint-id'), label: '空白段落', excerpt: '高度约 ' + Math.round(rect.height) + 'px' };
        }
      });

      // 连续 <br>：两行以上没有内容的换行
      let brRuns = 0;
      Array.prototype.forEach.call(body.querySelectorAll('p,section,div'), function (el) {
        let run = 0;
        Array.prototype.forEach.call(el.childNodes, function (node) {
          if (node.nodeType === 1 && node.tagName === 'BR') {
            run += 1;
            if (run === 2) brRuns += 1;
          } else if (node.nodeType === 3 && !node.nodeValue.trim()) {
            // 标签之间的缩进空白不打断 br 的连续关系
          } else {
            run = 0;
          }
        });
      });

      let nbspCount = 0;
      let tabCount = 0;
      let doubleCount = 0;
      let punctCount = 0;
      let trailingCount = 0;
      blocks.forEach(function (b) {
        nbspCount += b.stray.nbsp;
        tabCount += b.stray.tab;
        doubleCount += b.stray.double;
        punctCount += b.stray.punct;
        trailingCount += b.stray.trailing;
        if (!straySample && (b.stray.nbsp || b.stray.tab || b.stray.double || b.stray.punct || b.stray.trailing)) {
          straySample = sampleOf(b);
        }
      });

      const strayBits = [];
      if (emptyCount) strayBits.push(emptyCount + ' 个空段落');
      if (brRuns) strayBits.push(brRuns + ' 处连续空行');
      if (doubleCount) strayBits.push(doubleCount + ' 处连续空格');
      if (nbspCount) strayBits.push(nbspCount + ' 个 &nbsp;');
      if (tabCount) strayBits.push(tabCount + ' 个制表符');
      if (punctCount) strayBits.push(punctCount + ' 处标点前后空格');
      if (trailingCount) strayBits.push(trailingCount + ' 处行尾空格');
      if (strayBits.length) {
        flag('stray', 'warn', straySample, strayBits.join('、'));
      }

      /* ---- 规则 13：段落过长 ---- */
      bodyParagraphs.forEach(function (b) {
        if (b.chars > 180) flag('paragraph-length', 'info', sampleOf(b), b.chars + ' 字');
      });

      /* ---- 6.6 汇总统计 ---- */
      const insets = blocks.map(function (b) { return b.inset.min; });
      const lineHeights = bodyParagraphs.filter(function (b) { return b.lineHeight != null; }).map(function (b) { return b.lineHeight; });
      const stats = {
        chars: totalChars,
        paragraphs: blocks.length,
        images: images.length,
        imagesFailed: imagesFailed,
        failedImageUrls: failedImages.map(function (img) {
          return img.currentSrc || img.getAttribute('src') || '';
        }).filter(function (src) {
          return /^https?:\/\//i.test(src);
        }).slice(0, 6),
        headings: headings.length,
        baseSize: baseSize,
        minInset: insets.length ? round1(Math.min.apply(null, insets)) : 0,
        lineHeightMin: lineHeights.length ? round1(Math.min.apply(null, lineHeights)) : null,
        lineHeightMax: lineHeights.length ? round1(Math.max.apply(null, lineHeights)) : null,
        readingMinutes: Math.max(1, Math.ceil(totalChars / 300))
      };

      /* ---- 6.7 生成问题列表 ---- */
      const issues = [];
      findings.forEach(function (f) {
        const meta = RULES[f.rule] || { title: f.rule, spec: '', fix: '' };
        issues.push({
          rule: f.rule,
          title: meta.title,
          severity: f.severity,
          count: f.count,
          samples: f.samples,
          details: f.details,
          spec: meta.spec,
          fix: meta.fix
        });
      });
      issues.sort(function (a, b) {
        return (SEVERITY[b.severity] - SEVERITY[a.severity]) || (b.count - a.count) || a.title.localeCompare(b.title);
      });

      /* ---- 6.9 文章色卡：文字色 + 底色 + 线条 + 图片 ---- */
      const clusters = [];
      function addColor(color, weight, source) {
        if (!color || !Number.isFinite(color.r) || weight <= 0 || color.a < 0.25) return;
        // 纯白视为默认底色，不进入色卡
        if (color.r >= 250 && color.g >= 250 && color.b >= 250) return;
        let nearest = null;
        let bestDistance = 20;
        clusters.forEach(function (cluster) {
          const distance = colorDistance(cluster, color);
          if (distance < bestDistance) {
            bestDistance = distance;
            nearest = cluster;
          }
        });
        if (nearest) {
          const total = nearest.weight + weight;
          nearest.r = (nearest.r * nearest.weight + color.r * weight) / total;
          nearest.g = (nearest.g * nearest.weight + color.g * weight) / total;
          nearest.b = (nearest.b * nearest.weight + color.b * weight) / total;
          nearest.weight = total;
          nearest.sources[source] = true;
        } else {
          const sources = {};
          sources[source] = true;
          clusters.push({ r: color.r, g: color.g, b: color.b, weight: weight, sources: sources });
        }
      }

      blocks.forEach(function (b) {
        addColor(parseCssColor(b.color), b.chars, 'text');
      });

      Array.prototype.forEach.call(body.querySelectorAll('*'), function (element) {
        const rect = element.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;
        const cs = win.getComputedStyle(element);
        addColor(parseCssColor(cs.backgroundColor), Math.min(420, (rect.width * rect.height) / 140), 'background');
        const borderWidth = toNum(cs.borderTopWidth, 0) + toNum(cs.borderRightWidth, 0) +
          toNum(cs.borderBottomWidth, 0) + toNum(cs.borderLeftWidth, 0);
        if (borderWidth > 0) {
          addColor(parseCssColor(cs.borderTopColor), 6, 'border');
          addColor(parseCssColor(cs.borderLeftColor), 4, 'border');
        }
      });

      // 图片取色：同源图片可以读像素；跨域图片会被 canvas 拦截，忽略即可
      if (images.length) {
        try {
          const canvas = idoc.createElement('canvas');
          canvas.width = 28;
          canvas.height = 28;
          const context = canvas.getContext('2d', { willReadFrequently: true });
          if (context) {
            images.forEach(function (img) {
              if (!img.complete || img.naturalWidth === 0) return;
              try {
                context.clearRect(0, 0, 28, 28);
                context.drawImage(img, 0, 0, 28, 28);
                const data = context.getImageData(0, 0, 28, 28).data;
                for (let i = 0; i < data.length; i += 16) {
                  if (data[i + 3] < 180) continue;
                  addColor({ r: data[i], g: data[i + 1], b: data[i + 2], a: 1 }, 0.05, 'image');
                }
              } catch (error) {
                /* 跨域图片无法读像素，跳过 */
              }
            });
          }
        } catch (error) {
          /* canvas 不可用时只保留 CSS 用色 */
        }
      }

      let palette = [];
      const ranked = clusters.filter(function (c) { return c.weight >= 1; }).sort(function (a, b) { return b.weight - a.weight; });
      if (ranked.length) {
        const top = ranked.slice(0, 8);
        const byLight = top.slice().sort(function (a, b) { return colorLightness(a) - colorLightness(b); });
        const textCandidates = top.filter(function (c) { return c.sources.text; })
          .sort(function (a, b) { return b.weight - a.weight; });
        const textColor = textCandidates[0] || byLight[0];
        // 主色 / 强调色优先取排版用色（文字、底色、线条），避免照片颜色喧宾夺主
        const cssColors = top.filter(function (c) {
          return c.sources.text || c.sources.background || c.sources.border;
        });
        const mainPool = cssColors.length ? cssColors : top;
        const mainColor = mainPool.filter(function (c) {
          return colorSaturation(c) >= 0.15 && colorLightness(c) > 0.1 && colorLightness(c) < 0.9;
        }).sort(function (a, b) { return b.weight - a.weight; })[0] || top[0];
        const accentColor = mainPool.filter(function (c) { return colorSaturation(c) >= 0.32; })
          .sort(function (a, b) { return colorSaturation(b) - colorSaturation(a); })[0] || mainColor;
        const bgPool = top.filter(function (c) { return c.sources.background; });
        const bgColor = (bgPool.length ? bgPool : top).filter(function (c) { return colorLightness(c) >= 0.82; })
          .sort(function (a, b) { return colorLightness(b) - colorLightness(a); })[0];

        const roleMap = new Map();
        roleMap.set(mainColor, '主色');
        if (accentColor && accentColor !== mainColor) roleMap.set(accentColor, '强调色');
        if (textColor && !roleMap.has(textColor)) roleMap.set(textColor, '文字色');
        if (bgColor && !roleMap.has(bgColor)) roleMap.set(bgColor, '浅色');

        let chosen = top.slice(0, 6);
        [mainColor, accentColor].forEach(function (color) {
          if (color && chosen.indexOf(color) === -1) chosen[chosen.length - 1] = color;
        });
        chosen = chosen.filter(function (color, index, arr) { return arr.indexOf(color) === index; });

        const roleOrder = { '主色': 0, '强调色': 1, '文字色': 2, '浅色': 3, '辅助色': 4 };
        chosen.sort(function (a, b) {
          const roleA = roleOrder[roleMap.get(a) || '辅助色'];
          const roleB = roleOrder[roleMap.get(b) || '辅助色'];
          return roleA - roleB || b.weight - a.weight;
        });

        palette = chosen.map(function (color) {
          return {
            hex: rgbToHex(color).toUpperCase(),
            role: roleMap.get(color) || '辅助色',
            weight: Math.round(color.weight),
            sources: Object.keys(color.sources)
          };
        });
      }

      /* ---- 6.10 评分 ---- */
      const weights = { error: 6, warn: 2.5, info: 0.7 };
      let penalty = 0;
      issues.forEach(function (issue) {
        const extra = Math.min(Math.max(issue.count - 1, 0), 6) * 0.25;
        penalty += weights[issue.severity] * (1 + extra);
      });
      const score = clamp(Math.round(100 - penalty), 0, 100);
      let grade;
      if (score >= 88) grade = { letter: 'A', label: '可直接送审', tone: 'good', hint: '规范项基本到位，提交前再通读一遍即可。' };
      else if (score >= 72) grade = { letter: 'B', label: '小修即可', tone: 'ok', hint: '还有几处细节，按建议改完就能送审。' };
      else if (score >= 55) grade = { letter: 'C', label: '需要重点修改', tone: 'warn', hint: '字号、缩进或结尾署名存在明显问题，建议逐条修改。' };
      else grade = { letter: 'D', label: '建议重新排版', tone: 'bad', hint: '基础规范缺失较多，建议对照规则重新排一遍。' };

      return {
        issues: issues,
        stats: stats,
        palette: palette,
        score: score,
        grade: grade,
        checks: Object.keys(RULES).length,
        severityCounts: {
          error: issues.filter(function (i) { return i.severity === 'error'; }).length,
          warn: issues.filter(function (i) { return i.severity === 'warn'; }).length,
          info: issues.filter(function (i) { return i.severity === 'info'; }).length
        }
      };
    });

    /* ---- 在原始 DOM 上标注问题，用于预览高亮 ---- */
    core.issues.forEach(function (issue) {
      issue.samples.forEach(function (sample) {
        if (!sample.lintId) return;
        const el = doc.querySelector('[data-lint-id="' + cssEscape(sample.lintId) + '"]');
        if (!el) return;
        const current = el.getAttribute('data-lint-sev');
        if (!current || SEVERITY[issue.severity] > SEVERITY[current]) {
          el.setAttribute('data-lint-sev', issue.severity);
        }
      });
    });

    core.previewHtml = doc.body.innerHTML;
    core.sourceHtml = sourceHtml;
    core.rules = RULES;
    core.checkedAt = new Date().toISOString();
    return core;
  }

  /* ------------------------------------------------------------------ *
   * 7. 预览文档（供应用或测试复用）
   * ------------------------------------------------------------------ */
  function previewDocument(fragment) {
    return [
      '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=375">',
      '<style>',
      BASE_CSS,
      'body{background:#fff;padding-bottom:24px;width:100%;max-width:375px;}',
      '[data-lint-sev]{position:relative;scroll-margin:24px 0;}',
      '[data-lint-sev="error"]{outline:2px solid #d1523f !important;outline-offset:2px;background:rgba(209,82,63,.05) !important;}',
      '[data-lint-sev="warn"]{outline:2px dashed #c9891f !important;outline-offset:2px;background:rgba(201,137,31,.05) !important;}',
      '[data-lint-sev="info"]{outline:1px dotted #4a7d63 !important;outline-offset:2px;}',
      '.lx-active{box-shadow:0 0 0 4px rgba(29,107,71,.28) !important;transition:box-shadow .2s ease;}',
      '.lx-img-broken{outline:1px dashed #c9c2ac !important;outline-offset:2px;background:#f8f5ea !important;}',
      '</style></head><body>',
      fragment,
      '<script>',
      'document.querySelectorAll("img").forEach(function(img){',
      '  function mark(){ if (!img.complete || img.naturalWidth === 0) { img.classList.add("lx-img-broken"); if (!img.alt) img.alt = "图片未能加载"; } }',
      '  img.addEventListener("error", mark);',
      '  img.addEventListener("load", function(){ img.classList.remove("lx-img-broken"); });',
      '  if (img.complete) mark();',
      '});',
      '</scr' + 'ipt>',
      '</body></html>'
    ].join('');
  }

  global.XiumiLinter = {
    analyze: analyze,
    sanitize: sanitize,
    previewDocument: previewDocument,
    RULES: RULES,
    SEVERITY_LABEL: SEVERITY_LABEL
  };
})(window);
