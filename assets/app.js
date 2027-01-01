/* hookd docs: progressive enhancement for copy buttons and fuzzy search. */
(() => {
  'use strict';
  const FALLBACK_I18N = {
    copy: 'Copy', copied: 'Copied', copy_failed: 'Copy failed',
    copy_aria: 'Copy {{label}} code', copied_aria: '{{label}} code copied',
    searching: 'Searching…', result_singular: '{{n}} result for “{{q}}”',
    result_plural: '{{n}} results for “{{q}}”',
    no_match_search: 'No page matched “{{q}}”. Try fewer words.',
    search_unavailable: 'Search is unavailable. Press Enter to use the full search page.',
    chart_unavailable: 'Download trend unavailable.', chart_empty: 'No release download history yet.',
    download_zero: '0 downloads', download_singular: '{{n}} download', download_plural: '{{n}} downloads',
    cumulative: '{{n}} cumulative',
    chart_aria: 'Approximate cumulative hookd downloads by release date; latest total {{n}}.'
  };
  let I18N = FALLBACK_I18N;
  try {
    const rawI18n = document.body && document.body.dataset ? document.body.dataset.i18n : '';
    if (rawI18n) I18N = Object.assign({}, FALLBACK_I18N, JSON.parse(rawI18n));
  } catch (_err) { I18N = FALLBACK_I18N; }
  const fmt = (template, values) => String(template).replace(/\{\{(\w+)\}\}/g, (_, key) =>
    values && values[key] !== undefined ? String(values[key]) : '');
  const LOCALE = document.documentElement.lang || 'en-US';

  // Language switcher: close on outside click/Escape and keep the current fragment.
  const langMenus = document.querySelectorAll('details.lang');
  langMenus.forEach((menu) => {
    menu.addEventListener('toggle', () => {
      if (!menu.open) return;
      langMenus.forEach((other) => { if (other !== menu) other.open = false; });
    });
  });
  if (langMenus.length) {
    document.addEventListener('click', (event) => {
      langMenus.forEach((menu) => {
        if (menu.open && !menu.contains(event.target)) menu.open = false;
      });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      langMenus.forEach((menu) => {
        if (menu.open) {
          menu.open = false;
          const summary = menu.querySelector('summary');
          if (summary) summary.focus();
        }
      });
    });
    const fragment = window.location.hash;
    if (fragment) {
      document.querySelectorAll('a[data-lang-link]').forEach((link) => {
        const href = link.getAttribute('href') || '';
        if (href.indexOf('#') === -1) link.setAttribute('href', href + fragment);
      });
    }
  }

  // Code block labels and copy buttons
  const LANG_LABELS = {
    yaml: 'YAML', yml: 'YAML', sh: 'Shell', bash: 'Shell', shell: 'Shell', json: 'JSON',
    ini: 'INI', http: 'HTTP', text: 'Text', txt: 'Text', toml: 'TOML', console: 'Console',
    powershell: 'PowerShell', ps: 'PowerShell', cmd: 'CMD', diff: 'Diff', sql: 'SQL', js: 'JS'
  };
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('copy failed');
  }
  const enhanceBlock = (block) => {
    if (block.closest('.hero-console, .example-code')) return;
    if (block.querySelector('.code-head')) return;
    const pre = block.querySelector('pre');
    const code = pre && pre.querySelector('code');
    if (!pre || !code) return;
    const rawLang = (block.dataset.lang || '').toLowerCase();
    const label = LANG_LABELS[rawLang] || (rawLang ? rawLang.toUpperCase() : 'Code');
    const head = document.createElement('div');
    head.className = 'code-head';
    const lang = document.createElement('span');
    lang.className = 'code-lang';
    lang.textContent = label;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'copy-btn';
    btn.textContent = I18N.copy;
    btn.setAttribute('aria-label', fmt(I18N.copy_aria, { label }));
    let resetTimer = 0;
    btn.addEventListener('click', async () => {
      try {
        await copyText(code.textContent || '');
        btn.textContent = I18N.copied;
        btn.dataset.copied = 'true';
        btn.setAttribute('aria-label', fmt(I18N.copied_aria, { label }));
      } catch (_err) {
        btn.textContent = I18N.copy_failed;
      }
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        btn.textContent = I18N.copy;
        delete btn.dataset.copied;
        btn.setAttribute('aria-label', fmt(I18N.copy_aria, { label }));
      }, 1800);
    });
    head.append(lang, btn);
    block.insertBefore(head, pre);
  };
  // Add copy chrome one block per idle slice so long pages never block interaction.
  const blocks = Array.from(document.querySelectorAll('.codeblock'));
  let blockIndex = 0;
  const nextBlock = () => {
    if (blockIndex >= blocks.length) return;
    enhanceBlock(blocks[blockIndex++]);
    scheduleBlock();
  };
  const scheduleBlock = () => {
    if (blockIndex >= blocks.length) return;
    if ('requestIdleCallback' in window) window.requestIdleCallback(nextBlock, { timeout: 600 });
    else window.setTimeout(nextBlock, 0);
  };
  scheduleBlock();

  // Adoption estimate: sum public GitHub release binary downloads across every hookd
  // version, and plot an approximate smooth cumulative curve by release publication date.
  // Checksum sidecars, SHA256SUMS.txt, and hookdw assets are excluded. Releases with
  // zero downloads stay on the timeline so every published version is represented.
  const downloadTargets = document.querySelectorAll('[data-hookd-downloads]');
  const downloadChart = document.querySelector('[data-hookd-downloads-chart]');
  if (downloadTargets.length) {
    const SVG_NS = 'http://www.w3.org/2000/svg';
    const RELEASES_URL = 'https://api.github.com/repos/SansarWork/hookd/releases?per_page=100';
    const REFRESH_MS = 60000;
    const VERSION_COLOR_COUNT = 10;
    const isHookdBinaryAsset = (name) => typeof name === 'string' &&
      name.startsWith('hookd-') &&
      !name.endsWith('.sha256') &&
      !name.endsWith('.txt') &&
      !name.endsWith('.sig') &&
      !name.endsWith('.asc');
    const fetchReleaseStats = async () => {
      let url = RELEASES_URL;
      const releases = [];
      let pages = 0;
      while (url && pages < 20) {
        pages += 1;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('GitHub API HTTP ' + res.status);
        const page = await res.json();
        if (!Array.isArray(page)) throw new Error('Invalid releases response');
        for (const release of page) {
          if (!release) continue;
          const time = Date.parse(release.published_at || release.created_at || '');
          if (!Number.isFinite(time)) continue;
          const version = typeof release.tag_name === 'string' ? release.tag_name : '';
          let downloads = 0;
          const assets = Array.isArray(release.assets) ? release.assets : [];
          for (const asset of assets) {
            if (!asset || !isHookdBinaryAsset(asset.name)) continue;
            const count = Number(asset.download_count);
            if (Number.isFinite(count) && count >= 0) downloads += count;
          }
          // Keep zero-download versions: they still belong on the version timeline.
          releases.push({ time, downloads, version });
        }
        const link = res.headers.get('Link') || '';
        const next = link.match(/<([^>]+)>;\s*rel="next"/);
        url = next ? next[1] : '';
      }
      releases.sort((a, b) => a.time - b.time);
      let total = 0;
      const points = [];
      for (const release of releases) {
        total += release.downloads;
        points.push({ time: release.time, total, downloads: release.downloads, version: release.version });
      }
      return { total, points };
    };
    const formatCount = (value) => {
      try { return value.toLocaleString(LOCALE); } catch (_err) { return String(value); }
    };
    const formatDownloads = (value) => value === 0 ? I18N.download_zero : (value === 1 ? fmt(I18N.download_singular, { n: formatCount(value) }) : fmt(I18N.download_plural, { n: formatCount(value) }));
    const formatDownloadDelta = (value) => '+' + formatCount(value);
    const formatAxis = (value) => {
      if (value >= 1000000) return (value / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
      if (value >= 1000) return (value / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
      return String(Math.round(value));
    };
    const formatTickDate = (time, span) => {
      const date = new Date(time);
      try {
        const opts = { month: 'short', day: 'numeric' };
        if (span > 300 * 86400000) opts.year = 'numeric';
        return date.toLocaleDateString(LOCALE, opts);
      } catch (_err) {
        return date.toISOString().slice(5, 10);
      }
    };
    const formatFullDate = (time) => {
      const date = new Date(time);
      try {
        return date.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
      } catch (_err) {
        return date.toISOString().slice(0, 10);
      }
    };
    const svgNode = (tag, attrs) => {
      const el = document.createElementNS(SVG_NS, tag);
      for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, String(value));
      return el;
    };
    const setChartMessage = (text) => {
      if (!downloadChart) return;
      const p = document.createElement('p');
      p.className = 'adoption-chart-placeholder';
      p.textContent = text;
      downloadChart.replaceChildren(p);
    };
    const versionClass = (index) => 'adoption-chart-version-' + (index % VERSION_COLOR_COUNT);
    const computeTangents = (coords) => {
      const n = coords.length;
      const tangents = new Array(n).fill(0);
      if (n < 2) return tangents;
      const dx = [];
      const slopes = [];
      for (let i = 0; i < n - 1; i++) {
        const width = coords[i + 1].x - coords[i].x;
        dx.push(width);
        slopes.push(width > 0 ? (coords[i + 1].y - coords[i].y) / width : 0);
      }
      for (let i = 1; i < n - 1; i++) {
        const s0 = slopes[i - 1];
        const s1 = slopes[i];
        if (s0 === 0 || s1 === 0 || (s0 > 0) !== (s1 > 0)) {
          tangents[i] = 0;
          continue;
        }
        const w1 = 2 * dx[i] + dx[i - 1];
        const w2 = dx[i] + 2 * dx[i - 1];
        tangents[i] = (w1 + w2) / (w1 / s0 + w2 / s1);
      }
      return tangents;
    };
    const renderChart = (points, total) => {
      if (!downloadChart) return;
      if (!points.length) {
        setChartMessage(I18N.chart_empty);
        return;
      }
      const width = 720;
      const height = 210;
      const left = 46;
      const right = 14;
      const top = 24;
      const bottom = 42;
      const plotW = width - left - right;
      const plotH = height - top - bottom;
      const baseline = top + plotH;
      const maxTotal = Math.max(1, total);
      const firstTime = points[0].time;
      const lastTime = points[points.length - 1].time;
      const span = lastTime - firstTime;
      const innerPad = 14;
      const usableW = Math.max(1, plotW - innerPad * 2);
      const yFor = (value) => top + plotH - (value / maxTotal) * plotH;
      const xFor = (index) => {
        if (points.length === 1) return left + plotW / 2;
        return left + innerPad + (index / (points.length - 1)) * usableW;
      };
      const coords = points.map((point, index) => ({
        x: xFor(index),
        y: yFor(point.total),
        point,
        index
      }));
      const tangents = computeTangents(coords);
      const svg = svgNode('svg', {
        viewBox: `0 0 ${width} ${height}`,
        class: 'adoption-chart',
        role: 'img',
        'aria-label': fmt(I18N.chart_aria, { n: formatCount(total) })
      });

      for (let i = 0; i <= 3; i++) {
        const value = (maxTotal * i) / 3;
        const y = yFor(value);
        svg.append(svgNode('line', {
          class: 'adoption-chart-grid', x1: left, y1: y, x2: width - right, y2: y
        }));
        const label = svgNode('text', {
          class: 'adoption-chart-axis', x: left - 8, y: y + 3, 'text-anchor': 'end'
        });
        label.textContent = formatAxis(value);
        svg.append(label);
      }

      for (let i = 1; i < coords.length; i++) {
        const a = coords[i - 1];
        const b = coords[i];
        const dx = b.x - a.x;
        const c1x = a.x + dx / 3;
        const c1y = a.y + (tangents[i - 1] * dx) / 3;
        const c2x = b.x - dx / 3;
        const c2y = b.y - (tangents[i] * dx) / 3;
        const curve = `C ${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
        const colorClass = versionClass(b.index);
        const areaD = `M ${a.x.toFixed(2)} ${baseline.toFixed(2)} L ${a.x.toFixed(2)} ${a.y.toFixed(2)} ${curve} L ${b.x.toFixed(2)} ${baseline.toFixed(2)} Z`;
        svg.append(svgNode('path', { class: `adoption-chart-area ${colorClass}`, d: areaD }));
        const lineD = `M ${a.x.toFixed(2)} ${a.y.toFixed(2)} ${curve}`;
        svg.append(svgNode('path', { class: `adoption-chart-line ${colorClass}`, d: lineD }));
      }

      for (const c of coords) {
        const colorClass = versionClass(c.index);
        const dot = svgNode('circle', {
          class: `adoption-chart-dot ${colorClass}`,
          cx: c.x,
          cy: c.y,
          r: coords.length === 1 ? 4.2 : 3.6
        });
        const title = svgNode('title', {});
        const label = c.point.version || formatTickDate(c.point.time, span);
        title.textContent = `${label} · ${formatFullDate(c.point.time)} · ${formatDownloads(c.point.downloads)} · ${fmt(I18N.cumulative, { n: formatCount(c.point.total) })}`;
        dot.append(title);
        svg.append(dot);
      }

      const versionY = height - 28;
      const dateY = height - 10;
      for (const c of coords) {
        const colorClass = versionClass(c.index);
        const versionLabel = svgNode('text', {
          class: `adoption-chart-axis adoption-chart-version-label ${colorClass}`,
          x: c.x,
          y: versionY,
          'text-anchor': 'middle'
        });
        versionLabel.textContent = c.point.version || ('#' + (c.index + 1));
        svg.append(versionLabel);
        const countLabel = svgNode('text', {
          class: `adoption-chart-axis adoption-chart-version-count ${colorClass}`,
          x: c.x,
          y: c.y - 9,
          'text-anchor': 'middle'
        });
        countLabel.textContent = formatDownloadDelta(c.point.downloads);
        svg.append(countLabel);
        const dateLabel = svgNode('text', {
          class: 'adoption-chart-axis',
          x: c.x,
          y: dateY,
          'text-anchor': 'middle'
        });
        dateLabel.textContent = formatTickDate(c.point.time, span);
        svg.append(dateLabel);
      }
      downloadChart.replaceChildren(svg);
    };
    const setDownloadText = (text) => {
      downloadTargets.forEach((el) => { el.textContent = text; });
    };
    let hasData = false;
    const refreshDownloads = async () => {
      if (document.hidden) return;
      try {
        const stats = await fetchReleaseStats();
        hasData = true;
        setDownloadText(formatCount(stats.total));
        renderChart(stats.points, stats.total);
      } catch (_err) {
        if (!hasData) {
          setDownloadText('—');
          setChartMessage(I18N.chart_unavailable);
        }
      }
    };
    refreshDownloads();
    window.setInterval(refreshDownloads, REFRESH_MS);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) refreshDownloads();
    });
  }

  // Search dialog
  const dialog = document.getElementById('search-dialog');
  if (!dialog) return;
  const form = document.getElementById('search-form');
  const input = document.getElementById('search-input');
  const resultsEl = document.getElementById('search-results');
  const statusEl = document.getElementById('search-status');
  if (!form || !input || !resultsEl || !statusEl) return;

  const DEFAULT_STATUS = (statusEl.textContent || '').trim() || 'Type to search guides, references, and event filters.';
  const apiBase = dialog.dataset.searchApi || '/api/search';
  const kindDefault = dialog.dataset.kindDefault || 'Documentation';
  let current = [];
  let active = -1;
  let controller = null;
  let timer = 0;

  const setStatus = (text) => { statusEl.textContent = text; };
  const clearActive = () => {
    active = -1;
    input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-expanded', 'false');
  };
  const setActive = (index) => {
    active = index;
    const nodes = resultsEl.children;
    for (let i = 0; i < nodes.length; i++) {
      const on = i === index;
      nodes[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (index >= 0 && nodes[index]) {
      input.setAttribute('aria-activedescendant', nodes[index].id);
      input.setAttribute('aria-expanded', 'true');
      nodes[index].scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
      input.setAttribute('aria-expanded', 'false');
    }
  };
  const go = (url) => { window.location.assign(url); };
  const reset = () => {
    current = [];
    resultsEl.replaceChildren();
    clearActive();
    setStatus(DEFAULT_STATUS);
  };
  const render = (results) => {
    current = results;
    resultsEl.replaceChildren();
    active = -1;
    if (!results.length) {
      input.removeAttribute('aria-activedescendant');
      input.setAttribute('aria-expanded', 'false');
      return;
    }
    results.forEach((r, i) => {
      const li = document.createElement('li');
      li.className = 'search-result';
      li.id = 'search-opt-' + i;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', 'false');
      const kicker = document.createElement('span');
      kicker.className = 'result-kicker';
      kicker.textContent = r.section || kindDefault;
      const title = document.createElement('span');
      title.className = 'result-title';
      title.textContent = r.title;
      const snip = document.createElement('span');
      snip.className = 'result-snippet';
      snip.textContent = r.snippet || '';
      li.append(kicker, title, snip);
      li.addEventListener('mouseenter', () => setActive(i));
      li.addEventListener('click', () => go(r.url));
      resultsEl.appendChild(li);
    });
    setActive(0);
  };
  const search = async (q) => {
    if (controller) controller.abort();
    controller = new AbortController();
    const mine = controller;
    setStatus(I18N.searching);
    try {
      const res = await fetch(apiBase + '?q=' + encodeURIComponent(q), {
        headers: { 'Accept': 'application/json' },
        signal: mine.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (input.value.trim() !== q) return;
      render(Array.isArray(data.results) ? data.results : []);
      const n = current.length;
      setStatus(n ? fmt(n === 1 ? I18N.result_singular : I18N.result_plural, { n, q }) : fmt(I18N.no_match_search, { q }));
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      reset();
      setStatus(I18N.search_unavailable);
    }
  };

  const openDialog = () => {
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    input.focus();
    input.select();
  };
  const closeDialog = () => {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  };

  document.querySelectorAll('[data-search-open]').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      openDialog();
    });
  });
  dialog.querySelectorAll('[data-search-close]').forEach((btn) => {
    btn.addEventListener('click', closeDialog);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener('close', () => {
    if (controller) controller.abort();
    reset();
  });

  input.addEventListener('input', () => {
    window.clearTimeout(timer);
    const q = input.value.trim();
    if (!q) {
      if (controller) controller.abort();
      reset();
      return;
    }
    timer = window.setTimeout(() => search(q), 70);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog();
    } else if (event.key === 'ArrowDown') {
      if (!current.length) return;
      event.preventDefault();
      setActive(active + 1 >= current.length ? 0 : active + 1);
    } else if (event.key === 'ArrowUp') {
      if (!current.length) return;
      event.preventDefault();
      setActive(active <= 0 ? current.length - 1 : active - 1);
    } else if (event.key === 'Home' && current.length) {
      event.preventDefault();
      setActive(0);
    } else if (event.key === 'End' && current.length) {
      event.preventDefault();
      setActive(current.length - 1);
    }
  });
  form.addEventListener('submit', (event) => {
    const q = input.value.trim();
    if (!q) {
      event.preventDefault();
      return;
    }
    if (current.length && active >= 0) {
      event.preventDefault();
      go(current[active].url);
    }
    // Otherwise let the form perform a normal GET /search/?q=...
  });

  document.addEventListener('keydown', (event) => {
    const target = event.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
    const commandK = (event.ctrlKey || event.metaKey) && !event.altKey &&
      (event.key.toLowerCase() === 'k' || event.code === 'KeyK');
    if (commandK || (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey)) {
      event.preventDefault();
      openDialog();
    }
  });
})();
