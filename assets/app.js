/* hookd docs: progressive enhancement for copy buttons and fuzzy search. */
(() => {
  'use strict';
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
    btn.textContent = 'Copy';
    btn.setAttribute('aria-label', 'Copy ' + label + ' code');
    let resetTimer = 0;
    btn.addEventListener('click', async () => {
      try {
        await copyText(code.textContent || '');
        btn.textContent = 'Copied';
        btn.dataset.copied = 'true';
        btn.setAttribute('aria-label', label + ' code copied');
      } catch (_err) {
        btn.textContent = 'Copy failed';
      }
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        btn.textContent = 'Copy';
        delete btn.dataset.copied;
        btn.setAttribute('aria-label', 'Copy ' + label + ' code');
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
  // version. Checksum sidecars, SHA256SUMS.txt, and hookdw assets are excluded.
  const downloadTargets = document.querySelectorAll('[data-hookd-downloads]');
  if (downloadTargets.length) {
    const RELEASES_URL = 'https://api.github.com/repos/SansarWork/hookd/releases?per_page=100';
    const REFRESH_MS = 60000;
    const isHookdBinaryAsset = (name) => typeof name === 'string' &&
      name.startsWith('hookd-') &&
      !name.endsWith('.sha256') &&
      !name.endsWith('.txt') &&
      !name.endsWith('.sig') &&
      !name.endsWith('.asc');
    const fetchAllReleases = async () => {
      let url = RELEASES_URL;
      let total = 0;
      let pages = 0;
      while (url && pages < 20) {
        pages += 1;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error('GitHub API HTTP ' + res.status);
        const releases = await res.json();
        if (!Array.isArray(releases)) throw new Error('Invalid releases response');
        for (const release of releases) {
          const assets = Array.isArray(release && release.assets) ? release.assets : [];
          for (const asset of assets) {
            if (!asset || !isHookdBinaryAsset(asset.name)) continue;
            const count = Number(asset.download_count);
            if (Number.isFinite(count) && count > 0) total += count;
          }
        }
        const link = res.headers.get('Link') || '';
        const next = link.match(/<([^>]+)>;\s*rel="next"/);
        url = next ? next[1] : '';
      }
      return total;
    };
    const formatCount = (value) => {
      try { return value.toLocaleString('en-US'); } catch (_err) { return String(value); }
    };
    const setDownloadText = (text) => {
      downloadTargets.forEach((el) => { el.textContent = text; });
    };
    let lastValue = null;
    const refreshDownloads = async () => {
      if (document.hidden) return;
      try {
        const total = await fetchAllReleases();
        lastValue = total;
        setDownloadText(formatCount(total));
      } catch (_err) {
        if (lastValue === null) setDownloadText('—');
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

  const DEFAULT_STATUS = 'Type to search guides, references, and event filters.';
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
      kicker.textContent = r.section || 'Documentation';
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
    setStatus('Searching…');
    try {
      const res = await fetch('/api/search?q=' + encodeURIComponent(q), {
        headers: { 'Accept': 'application/json' },
        signal: mine.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const data = await res.json();
      if (input.value.trim() !== q) return;
      render(Array.isArray(data.results) ? data.results : []);
      const n = current.length;
      setStatus(n ? n + (n === 1 ? ' result' : ' results') + ' for “' + q + '”' : 'No page matched “' + q + '”. Try fewer words.');
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      reset();
      setStatus('Search is unavailable. Press Enter to use the full search page.');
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
