// Lightweight RTL-first Local Markdown Viewer

const params = new URLSearchParams(window.location.search);
const currentFilePath = params.get('file') || '';
const currentFileBase = params.get('base') || '';

const els = {
  layout: document.getElementById('layout'),
  sidebar: document.getElementById('sidebar'),
  tocNav: document.getElementById('toc-nav'),
  fileName: document.getElementById('file-name'),
  liveDot: document.getElementById('live-dot'),
  homeView: document.getElementById('home-view'),
  docWrapper: document.getElementById('doc-wrapper'),
  docFullPath: document.getElementById('doc-full-path'),
  content: document.getElementById('content'),
  errorBox: document.getElementById('error-box'),
  errorTitle: document.getElementById('error-title'),
  errorMsg: document.getElementById('error-msg'),
  recentList: document.getElementById('recent-list'),
  artifactsList: document.getElementById('artifacts-list'),
  pathForm: document.getElementById('path-form'),
  pathInput: document.getElementById('path-input'),
  dropOverlay: document.getElementById('drop-overlay'),
  btnToc: document.getElementById('btn-toc'),
  btnTheme: document.getElementById('btn-theme'),
  btnFontDec: document.getElementById('btn-font-dec'),
  btnFontInc: document.getElementById('btn-font-inc'),
  btnWidth: document.getElementById('btn-width'),
  btnPrint: document.getElementById('btn-print'),
  btnCopyPath: document.getElementById('btn-copy-path'),
};

let currentBaseDir = '';
let lastRawMarkdown = '';
let eventSource = null;
let domPurifyPromise = null;

// --- Preferences ---
let dirMode = localStorage.getItem('mdv-dir-mode') || 'auto'; // 'auto' | 'rtl' | 'ltr'
let fontSize = Number(localStorage.getItem('mdv-font-size') || 16);
let isWide = localStorage.getItem('mdv-wide') === '1';
let tocCollapsed = localStorage.getItem('mdv-toc-collapsed') === '1';

function applyPreferences() {
  document.documentElement.style.setProperty('--doc-font-size', `${fontSize}px`);
  els.docWrapper.classList.toggle('wide', isWide);
  els.layout.classList.toggle('toc-collapsed', tocCollapsed || !currentFilePath);
  els.btnToc.setAttribute('aria-expanded', String(!tocCollapsed));

  document.querySelectorAll('.seg-btn[data-dir-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dirMode === dirMode);
  });
}

// --- Dark Mode Toggle (Modern Web Guidance two-state system/override) ---
const colorSchemeMeta = document.querySelector('meta[name="color-scheme"]');
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');

function getEffectiveTheme() {
  const stored = localStorage.getItem('color-scheme');
  if (stored === 'dark' || stored === 'light') return stored;
  return darkQuery.matches ? 'dark' : 'light';
}

function syncColorSchemeMeta() {
  let stored = null;
  try {
    stored = localStorage.getItem('color-scheme');
  } catch {}
  colorSchemeMeta.content = stored === 'dark' || stored === 'light' ? stored : 'light dark';
}

els.btnTheme.addEventListener('click', () => {
  const current = getEffectiveTheme();
  const target = current === 'dark' ? 'light' : 'dark';
  const systemScheme = darkQuery.matches ? 'dark' : 'light';
  try {
    if (target === systemScheme) {
      localStorage.removeItem('color-scheme');
    } else {
      localStorage.setItem('color-scheme', target);
    }
  } catch {}
  syncColorSchemeMeta();
  if (lastRawMarkdown) {
    renderMarkdown(lastRawMarkdown);
  }
});

window.addEventListener('storage', (e) => {
  if (e.key === 'color-scheme') {
    syncColorSchemeMeta();
    if (lastRawMarkdown) renderMarkdown(lastRawMarkdown);
  }
});

let mermaidPromise = null;

function loadLocalScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

// --- Safe HTML insertion (Native Sanitizer API with local DOMPurify fallback) ---
async function loadDOMPurify() {
  if (window.DOMPurify) return window.DOMPurify;
  domPurifyPromise ??= loadLocalScript('/vendor/purify.min.js').then(() => window.DOMPurify);
  return domPurifyPromise;
}

async function ensureMermaid() {
  if (window.mermaid) return window.mermaid;
  mermaidPromise ??= loadLocalScript('/vendor/mermaid.min.js').then(() => window.mermaid);
  return mermaidPromise;
}

async function safeSetHTML(el, html) {
  if ('setHTML' in Element.prototype) {
    el.setHTML(html);
  } else {
    try {
      const DOMPurify = await loadDOMPurify();
      el.innerHTML = DOMPurify.sanitize(html, {
        ADD_ATTR: ['target', 'dir', 'open'],
      });
    } catch {
      // Offline fallback: strip script/iframe tags manually
      el.innerHTML = html.replace(/<script[\s\S]*?<\/script>/gi, '');
    }
  }
}

// --- Smart RTL/LTR Direction Detection ---
const HEBREW_ARABIC_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;
const LATIN_RE = /[A-Za-z]/;

function detectTextDirection(element) {
  // Clone and remove inline code / katex so code identifiers don't fool Hebrew detection
  const clone = element.cloneNode(true);
  clone.querySelectorAll('code, pre, .katex, .mermaid-wrap').forEach((n) => n.remove());
  const text = (clone.textContent || '').trim();
  if (!text) return null;

  for (const ch of text) {
    if (HEBREW_ARABIC_RE.test(ch)) return 'rtl';
    if (LATIN_RE.test(ch)) return 'ltr';
  }
  return null;
}

function applyDirectionality(root) {
  if (dirMode === 'rtl' || dirMode === 'ltr') {
    root.setAttribute('dir', dirMode);
    root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,ul,ol,table,td,th,blockquote,.md-alert').forEach((el) => {
      el.setAttribute('dir', dirMode);
    });
    return;
  }

  // Smart Auto mode
  root.removeAttribute('dir');

  // 1. Leaf/block elements
  root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,td,th,summary,figcaption').forEach((el) => {
    const dir = detectTextDirection(el);
    if (dir) {
      el.setAttribute('dir', dir);
    } else {
      el.setAttribute('dir', 'auto');
    }
  });

  // 2. Containers (lists, tables, blockquotes, alerts) inherit direction from their dominant/first content
  root.querySelectorAll('ul, ol, table, blockquote, .md-alert').forEach((container) => {
    const children = container.querySelectorAll(':scope > li, :scope > p, :scope > thead th, :scope > tbody td');
    let rtlCount = 0;
    let ltrCount = 0;
    for (const child of children) {
      const d = child.getAttribute('dir');
      if (d === 'rtl') rtlCount++;
      else if (d === 'ltr') ltrCount++;
    }
    if (rtlCount > 0 || ltrCount > 0) {
      container.setAttribute('dir', rtlCount >= ltrCount ? 'rtl' : 'ltr');
    } else {
      const fallback = detectTextDirection(container);
      container.setAttribute('dir', fallback || 'auto');
    }
  });
}

// --- GitHub Alerts Transform ---
const ALERT_META = {
  NOTE: { label: 'הערה', cls: 'md-alert-note', icon: 'ℹ️' },
  TIP: { label: 'טיפ', cls: 'md-alert-tip', icon: '💡' },
  IMPORTANT: { label: 'חשוב', cls: 'md-alert-important', icon: '⚡' },
  WARNING: { label: 'אזהרה', cls: 'md-alert-warning', icon: '⚠️' },
  CAUTION: { label: 'זהירות', cls: 'md-alert-caution', icon: '🛑' },
};

function transformGitHubAlerts(root) {
  root.querySelectorAll('blockquote').forEach((bq) => {
    const firstP = bq.querySelector(':scope > p');
    if (!firstP) return;
    const match = firstP.innerHTML.match(/^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>|\n)?([\s\S]*)/i);
    if (!match) return;

    const kind = match[1].toUpperCase();
    const restHtml = match[2].trim();
    const meta = ALERT_META[kind];

    const box = document.createElement('div');
    box.className = `md-alert ${meta.cls}`;

    const title = document.createElement('div');
    title.className = 'md-alert-title';
    title.textContent = `${meta.icon} ${meta.label}`;
    box.appendChild(title);

    if (restHtml) {
      firstP.innerHTML = restHtml;
    } else {
      firstP.remove();
    }
    while (bq.firstChild) {
      box.appendChild(bq.firstChild);
    }
    bq.replaceWith(box);
  });
}

// --- Rewrite Local Links & Images (runs BEFORE sanitization so file:/// isn't stripped) ---
const MD_EXT_RE = /\.(md|markdown|mdown|mkd|mdx|txt)$/i;

function safeDecodeURI(str) {
  try {
    return decodeURIComponent(str);
  } catch {
    return str;
  }
}

function rewriteHrefForViewer(rawHref) {
  if (!rawHref) return rawHref;
  const href = rawHref.trim();
  if (!href || href.startsWith('#') || /^https?:\/\//i.test(href) || /^mailto:/i.test(href) || href.startsWith('/view?')) {
    return href;
  }

  // Split optional #hash
  const hashIdx = href.indexOf('#');
  const rawTarget = hashIdx >= 0 ? href.slice(0, hashIdx) : href;
  const hash = hashIdx >= 0 ? href.slice(hashIdx) : '';
  const decodedTarget = safeDecodeURI(rawTarget);

  // 1. file:/// or file:// links
  if (/^file:\/\//i.test(decodedTarget)) {
    let localPath = decodedTarget.replace(/^file:\/+/i, '');
    // Preserve leading slash only if not Windows drive path
    if (!/^[A-Za-z]:[\\/]/.test(localPath)) {
      localPath = '/' + localPath;
    }
    if (MD_EXT_RE.test(localPath)) {
      // Keep non-line hashes (e.g. #section), drop #L10-L20
      const keepHash = /^#L\d+/i.test(hash) ? '' : hash;
      return `/view?file=${encodeURIComponent(localPath)}${keepHash}`;
    }
    return href;
  }

  // 2. Absolute Windows path (/C:/... or C:/... or C:\...)
  if (/^\/?[A-Za-z]:[\\/]/.test(decodedTarget)) {
    const localPath = decodedTarget.replace(/^\/([A-Za-z]:[\\/])/, '$1');
    if (MD_EXT_RE.test(localPath)) {
      const keepHash = /^#L\d+/i.test(hash) ? '' : hash;
      return `/view?file=${encodeURIComponent(localPath)}${keepHash}`;
    }
    return href;
  }

  // 3. Relative .md link (e.g. ./other.md, ../plan.md, guide.md#intro)
  if (MD_EXT_RE.test(decodedTarget) && currentBaseDir) {
    const qs = new URLSearchParams({ file: decodedTarget, base: currentBaseDir });
    const keepHash = /^#L\d+/i.test(hash) ? '' : hash;
    return `/view?${qs.toString()}${keepHash}`;
  }

  return href;
}

function rewriteImageSrcForViewer(rawSrc) {
  if (!rawSrc) return rawSrc;
  const src = rawSrc.trim();
  if (!src || /^(https?:|data:|\/asset)/i.test(src)) return src;
  const qs = new URLSearchParams({ path: safeDecodeURI(src) });
  if (currentBaseDir) qs.set('base', currentBaseDir);
  return `/asset?${qs.toString()}`;
}

function rewriteTokensBeforeSanitize(tokens) {
  if (!Array.isArray(tokens)) return;
  for (const token of tokens) {
    if (token.type === 'link' && token.href) {
      token.href = rewriteHrefForViewer(token.href);
    } else if (token.type === 'image' && token.href) {
      token.href = rewriteImageSrcForViewer(token.href);
    }
    if (token.tokens) rewriteTokensBeforeSanitize(token.tokens);
    if (token.items) {
      for (const item of token.items) {
        if (item.tokens) rewriteTokensBeforeSanitize(item.tokens);
      }
    }
    if (token.header) {
      for (const cell of token.header) {
        if (cell.tokens) rewriteTokensBeforeSanitize(cell.tokens);
      }
    }
    if (token.rows) {
      for (const row of token.rows) {
        for (const cell of row) {
          if (cell.tokens) rewriteTokensBeforeSanitize(cell.tokens);
        }
      }
    }
  }
}

function rewriteLinksAndImages(root) {
  root.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') || '';
    if (!src || /^(https?:|data:|\/asset)/i.test(src)) return;
    img.setAttribute('src', rewriteImageSrcForViewer(src));
  });

  root.querySelectorAll('a[href]').forEach((a) => {
    const href = a.getAttribute('href') || '';
    if (!href || href.startsWith('#') || href.startsWith('/view?')) return;
    if (/^https?:\/\//i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      return;
    }
    const rewritten = rewriteHrefForViewer(href);
    if (rewritten !== href) {
      a.setAttribute('href', rewritten);
    }
  });
}

// --- Wrap Tables & Enhance Code Blocks ---
function enhanceTablesAndCode(root) {
  root.querySelectorAll('table').forEach((table) => {
    if (table.parentElement?.classList.contains('table-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'table-wrap';
    table.replaceWith(wrap);
    wrap.appendChild(table);
  });

  root.querySelectorAll('pre').forEach((pre) => {
    const code = pre.querySelector('code');
    if (!code) return;

    const langMatch = (code.className || '').match(/language-([\w-]+)/);
    const lang = langMatch ? langMatch[1].toLowerCase() : '';

    // Mermaid blocks handled separately
    if (lang === 'mermaid') {
      const wrap = document.createElement('div');
      wrap.className = 'mermaid-wrap';
      const mermaidDiv = document.createElement('div');
      mermaidDiv.className = 'mermaid';
      mermaidDiv.textContent = code.textContent || '';
      wrap.appendChild(mermaidDiv);
      pre.replaceWith(wrap);
      return;
    }

    if (window.hljs) {
      try {
        if (lang && window.hljs.getLanguage(lang)) {
          code.innerHTML = window.hljs.highlight(code.textContent || '', { language: lang }).value;
        } else {
          window.hljs.highlightElement(code);
        }
      } catch {}
    }

    const wrap = document.createElement('div');
    wrap.className = 'code-block-wrap';

    const header = document.createElement('div');
    header.className = 'code-block-header';

    const langSpan = document.createElement('span');
    langSpan.textContent = lang || 'code';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'copy-code-btn';
    copyBtn.textContent = 'העתק';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent || '');
        copyBtn.textContent = 'הועתק ✓';
        setTimeout(() => (copyBtn.textContent = 'העתק'), 1500);
      } catch {}
    });

    header.append(langSpan, copyBtn);
    pre.replaceWith(wrap);
    wrap.append(header, pre);
  });
}

// --- Render Mermaid & KaTeX ---
async function renderMermaidAndMath(root) {
  if (window.renderMathInElement) {
    try {
      window.renderMathInElement(root, {
        delimiters: [
          { left: '$$', right: '$$', display: true },
          { left: '\\[', right: '\\]', display: true },
          { left: '$', right: '$', display: false },
          { left: '\\(', right: '\\)', display: false },
        ],
        throwOnError: false,
      });
    } catch {}
  }

  const mermaidNodes = root.querySelectorAll('.mermaid');
  if (mermaidNodes.length) {
    try {
      const mermaidLib = await ensureMermaid();
      if (mermaidLib) {
        const theme = getEffectiveTheme() === 'dark' ? 'dark' : 'default';
        mermaidLib.initialize({ startOnLoad: false, theme, securityLevel: 'strict' });
        await mermaidLib.run({ nodes: mermaidNodes });
      }
    } catch (err) {
      console.warn('Mermaid render warning:', err);
    }
  }
}

// --- Build Table of Contents ---
let tocObserver = null;

function buildTOC(root) {
  if (tocObserver) {
    tocObserver.disconnect();
    tocObserver = null;
  }
  els.tocNav.replaceChildren();

  const headings = [...root.querySelectorAll('h1, h2, h3, h4')];
  if (!headings.length) {
    const empty = document.createElement('div');
    empty.className = 'muted-empty';
    empty.textContent = 'אין כותרות במסמך';
    els.tocNav.appendChild(empty);
    return;
  }

  const usedIds = new Set();
  const linkMap = new Map();

  headings.forEach((h, idx) => {
    const rawId = (h.textContent || `section-${idx}`)
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .replace(/\s+/g, '-') || `section-${idx}`;
    let id = rawId;
    let suffix = 2;
    while (usedIds.has(id)) id = `${rawId}-${suffix++}`;
    usedIds.add(id);
    h.id = id;

    const a = document.createElement('a');
    a.className = 'toc-link';
    a.href = `#${id}`;
    a.dataset.level = h.tagName.slice(1);
    a.textContent = h.textContent || '';
    const d = h.getAttribute('dir');
    if (d) a.setAttribute('dir', d);
    els.tocNav.appendChild(a);
    linkMap.set(id, a);
  });

  tocObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          linkMap.forEach((link) => link.classList.remove('active'));
          linkMap.get(entry.target.id)?.classList.add('active');
          break;
        }
      }
    },
    { rootMargin: '-60px 0px -75% 0px', threshold: 0 }
  );

  headings.forEach((h) => tocObserver.observe(h));
}

// --- Main Render Pipeline ---
async function renderMarkdown(markdownText) {
  lastRawMarkdown = markdownText;
  const scrollY = window.scrollY;

  let html = '';
  if (window.marked) {
    window.marked.setOptions({ gfm: true, breaks: false });
    const tokens = window.marked.lexer(markdownText);
    rewriteTokensBeforeSanitize(tokens);
    html = window.marked.parser(tokens);
  } else {
    // Offline minimal fallback
    html = `<pre>${markdownText.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]))}</pre>`;
  }

  await safeSetHTML(els.content, html);
  transformGitHubAlerts(els.content);
  rewriteLinksAndImages(els.content);
  enhanceTablesAndCode(els.content);
  applyDirectionality(els.content);
  await renderMermaidAndMath(els.content);
  buildTOC(els.content);

  if (scrollY > 0) {
    window.scrollTo({ top: scrollY, behavior: 'instant' });
  }
}

// --- Load File & Live Reload ---
async function loadFile(filePath, isReload = false, baseDir = '') {
  try {
    const qs = new URLSearchParams({ path: filePath });
    if (baseDir) qs.set('base', baseDir);
    const res = await fetch(`/api/file?${qs.toString()}`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'שגיאה בטעינת הקובץ');
    }

    currentBaseDir = data.dir || '';
    // Normalize URL bar to canonical resolved path when opened via relative base
    if (baseDir && data.path) {
      const canonicalUrl = `/view?file=${encodeURIComponent(data.path)}${window.location.hash}`;
      window.history.replaceState(null, '', canonicalUrl);
    }
    els.homeView.hidden = true;
    els.errorBox.hidden = true;
    els.docWrapper.hidden = false;

    document.title = `${data.name} — MD Viewer`;
    els.fileName.textContent = data.name;
    els.docFullPath.textContent = data.path;

    await renderMarkdown(data.content);

    if (isReload) {
      els.liveDot.classList.remove('pulse');
      void els.liveDot.offsetWidth;
      els.liveDot.classList.add('pulse');
    } else {
      connectLiveReload(data.path);
    }
  } catch (err) {
    els.homeView.hidden = true;
    els.docWrapper.hidden = true;
    els.errorBox.hidden = false;
    els.errorMsg.textContent = err.message || String(err);
  }
}

function connectLiveReload(filePath) {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  eventSource = new EventSource(`/api/events?path=${encodeURIComponent(filePath)}`);
  eventSource.addEventListener('connected', () => {
    els.liveDot.hidden = false;
  });
  eventSource.addEventListener('reload', () => {
    loadFile(filePath, true);
  });
  eventSource.onerror = () => {
    els.liveDot.hidden = true;
  };
}

// --- Home View ---
function renderFileList(ul, items, emptyText) {
  ul.replaceChildren();
  if (!items || !items.length) {
    const li = document.createElement('li');
    li.className = 'muted-empty';
    li.textContent = emptyText;
    ul.appendChild(li);
    return;
  }
  for (const item of items) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = `/view?file=${encodeURIComponent(item.path)}`;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'file-list-name';
    nameSpan.textContent = item.name;

    const dirSpan = document.createElement('span');
    dirSpan.className = 'file-list-dir';
    dirSpan.textContent = item.dir;

    a.append(nameSpan, dirSpan);
    li.appendChild(a);
    ul.appendChild(li);
  }
}

async function loadHome() {
  els.homeView.hidden = false;
  els.docWrapper.hidden = true;
  els.errorBox.hidden = true;
  els.layout.classList.add('toc-collapsed');
  try {
    const res = await fetch('/api/recent');
    const data = await res.json();
    renderFileList(els.recentList, data.recent, 'עדיין לא נפתחו קבצים');
    renderFileList(els.artifactsList, data.artifacts, 'לא נמצאו קבצי Markdown בתיקיית Antigravity');
  } catch {
    renderFileList(els.artifactsList, [], 'לא ניתן לטעון רשימת קבצים');
  }
}

// --- UI Event Listeners ---
document.querySelectorAll('.seg-btn[data-dir-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    dirMode = btn.dataset.dirMode;
    try { localStorage.setItem('mdv-dir-mode', dirMode); } catch {}
    applyPreferences();
    if (lastRawMarkdown) applyDirectionality(els.content);
  });
});

els.btnToc.addEventListener('click', () => {
  tocCollapsed = !tocCollapsed;
  try { localStorage.setItem('mdv-toc-collapsed', tocCollapsed ? '1' : '0'); } catch {}
  applyPreferences();
});

els.btnFontDec.addEventListener('click', () => {
  fontSize = Math.max(12, fontSize - 1);
  try { localStorage.setItem('mdv-font-size', String(fontSize)); } catch {}
  applyPreferences();
});

els.btnFontInc.addEventListener('click', () => {
  fontSize = Math.min(24, fontSize + 1);
  try { localStorage.setItem('mdv-font-size', String(fontSize)); } catch {}
  applyPreferences();
});

els.btnWidth.addEventListener('click', () => {
  isWide = !isWide;
  try { localStorage.setItem('mdv-wide', isWide ? '1' : '0'); } catch {}
  applyPreferences();
});

els.btnPrint.addEventListener('click', () => window.print());

els.btnCopyPath.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(els.docFullPath.textContent || '');
    els.btnCopyPath.textContent = 'הועתק ✓';
    setTimeout(() => (els.btnCopyPath.textContent = 'העתק נתיב'), 1500);
  } catch {}
});

els.pathForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const raw = els.pathInput.value.trim().replace(/^"(.*)"$/, '$1');
  if (!raw) return;
  window.location.href = `/view?file=${encodeURIComponent(raw)}`;
});

// Drag & Drop support anywhere on page
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dragDepth++;
  els.dropOverlay.hidden = false;
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('dragleave', () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) els.dropOverlay.hidden = true;
});
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  dragDepth = 0;
  els.dropOverlay.hidden = true;
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  const text = await file.text();
  currentBaseDir = '';
  els.homeView.hidden = true;
  els.errorBox.hidden = true;
  els.docWrapper.hidden = false;
  els.liveDot.hidden = true;
  els.layout.classList.toggle('toc-collapsed', tocCollapsed);
  document.title = `${file.name} — MD Viewer`;
  els.fileName.textContent = file.name;
  els.docFullPath.textContent = `${file.name} (נטען בגרירה — ללא ריענון אוטומטי)`;
  await renderMarkdown(text);
});

// --- Init ---
applyPreferences();
if (currentFilePath) {
  loadFile(currentFilePath, false, currentFileBase);
} else {
  loadHome();
}
