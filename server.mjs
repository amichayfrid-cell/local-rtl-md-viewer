import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PUBLIC_DIR = path.join(__dirname, 'public');
const RECENT_FILE = path.join(__dirname, 'recent.json');
const PORT = Number(process.env.MD_VIEWER_PORT || 4789);
const HOST = '127.0.0.1';
const IDLE_TIMEOUT_MS = 60 * 1000; // 1 minute after last tab closes

const ALLOWED_DOC_EXTS = new Set(['.md', '.markdown', '.mdown', '.mkd', '.mdx', '.txt']);
const ASSET_MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
};
const STATIC_MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
};

let lastActivity = Date.now();
const activeWatchers = new Map(); // filePath -> Set<http.ServerResponse>

function touchActivity() {
  lastActivity = Date.now();
}

function normalizeFilePath(rawPath) {
  if (!rawPath || typeof rawPath !== 'string') return '';
  let p = rawPath.trim();
  if (p.startsWith('"') && p.endsWith('"')) {
    p = p.slice(1, -1);
  }
  if (p.toLowerCase().startsWith('file:///')) {
    try {
      p = decodeURIComponent(p.slice(8));
    } catch {
      p = p.slice(8);
    }
  }
  // Strip line anchor like #L10-L20
  const hashIdx = p.indexOf('#');
  if (hashIdx !== -1 && !fs.existsSync(p)) {
    p = p.slice(0, hashIdx);
  }
  // Handle leading slash on Windows drive paths like /C:/Users/...
  if (/^\/[A-Za-z]:\//.test(p)) {
    p = p.slice(1);
  }
  return path.resolve(p);
}

function readRecent() {
  try {
    const raw = fs.readFileSync(RECENT_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordRecent(filePath) {
  try {
    const list = readRecent().filter((item) => item.path.toLowerCase() !== filePath.toLowerCase());
    list.unshift({
      path: filePath,
      name: path.basename(filePath),
      dir: path.dirname(filePath),
      openedAt: Date.now(),
    });
    fs.writeFileSync(RECENT_FILE, JSON.stringify(list.slice(0, 25), null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function findRecentAntigravityArtifacts(limit = 15) {
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  const results = [];
  try {
    if (!fs.existsSync(brainDir)) return [];
    const convDirs = fs.readdirSync(brainDir, { withFileTypes: true });
    for (const entry of convDirs) {
      if (!entry.isDirectory()) continue;
      const convPath = path.join(brainDir, entry.name);
      let files;
      try {
        files = fs.readdirSync(convPath, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const f of files) {
        if (!f.isFile()) continue;
        const ext = path.extname(f.name).toLowerCase();
        if (!ALLOWED_DOC_EXTS.has(ext) || f.name.endsWith('.metadata.json')) continue;
        const fullPath = path.join(convPath, f.name);
        try {
          const stat = fs.statSync(fullPath);
          results.push({
            path: fullPath,
            name: f.name,
            dir: convPath,
            mtimeMs: stat.mtimeMs,
          });
        } catch {
          // ignore
        }
      }
    }
  } catch {
    return [];
  }
  results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return results.slice(0, limit);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function serveStaticFile(res, filePath, contentType) {
  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }
}

function attachWatcher(filePath, res) {
  let entry = activeWatchers.get(filePath);
  if (!entry) {
    const clients = new Set();
    let debounceTimer = null;
    let watcher = null;
    const dir = path.dirname(filePath);
    const targetName = path.basename(filePath).toLowerCase();

    try {
      watcher = fs.watch(dir, { persistent: false }, (_eventType, filename) => {
        if (filename && filename.toLowerCase() !== targetName) return;
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          for (const client of clients) {
            try {
              client.write(`event: reload\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`);
            } catch {
              clients.delete(client);
            }
          }
        }, 120);
      });
      watcher.on('error', () => {});
    } catch {
      // Fallback: no watcher available
    }

    entry = { clients, watcher };
    activeWatchers.set(filePath, entry);
  }

  entry.clients.add(res);

  const cleanup = () => {
    entry.clients.delete(res);
    if (entry.clients.size === 0) {
      if (entry.watcher) {
        try {
          entry.watcher.close();
        } catch {
          // ignore
        }
      }
      activeWatchers.delete(filePath);
      if (activeWatchers.size === 0) {
        touchActivity(); // Start the 1-minute idle countdown from when the last tab closed
      }
    }
  };

  res.on('close', cleanup);
  res.on('error', cleanup);
}

const server = http.createServer((req, res) => {
  touchActivity();
  const reqUrl = new URL(req.url || '/', `http://${HOST}:${PORT}`);
  const pathname = reqUrl.pathname;

  if (pathname === '/health') {
    return sendJson(res, 200, { ok: true, pid: process.pid });
  }

  if (pathname === '/' || pathname === '/view') {
    return serveStaticFile(res, path.join(PUBLIC_DIR, 'viewer.html'), 'text/html; charset=utf-8');
  }

  if (pathname.startsWith('/static/') || pathname.startsWith('/vendor/')) {
    const isVendor = pathname.startsWith('/vendor/');
    const prefix = isVendor ? '/vendor/' : '/static/';
    const rel = pathname.slice(prefix.length);
    const baseDir = isVendor ? path.join(PUBLIC_DIR, 'vendor') : PUBLIC_DIR;
    const target = path.resolve(baseDir, rel);
    // Prevent path traversal outside baseDir
    if (!target.startsWith(baseDir + path.sep) && target !== baseDir) {
      res.writeHead(403);
      return res.end('Forbidden');
    }
    const ext = path.extname(target).toLowerCase();
    const mime = STATIC_MIME_TYPES[ext];
    if (!mime) {
      res.writeHead(404);
      return res.end('Not found');
    }
    return serveStaticFile(res, target, mime);
  }

  if (pathname === '/api/recent') {
    const recent = readRecent().filter((item) => fs.existsSync(item.path));
    const artifacts = findRecentAntigravityArtifacts(15);
    return sendJson(res, 200, { recent, artifacts });
  }

  if (pathname === '/api/file') {
    const rawPath = reqUrl.searchParams.get('path') || '';
    const baseDir = reqUrl.searchParams.get('base') || '';
    let filePath = '';
    if (
      rawPath &&
      baseDir &&
      !path.isAbsolute(rawPath) &&
      !rawPath.toLowerCase().startsWith('file://') &&
      !/^\/?[A-Za-z]:[\\/]/.test(rawPath)
    ) {
      let decoded = rawPath;
      try { decoded = decodeURIComponent(rawPath); } catch {}
      const cleanRel = decoded.split('#')[0];
      filePath = path.resolve(baseDir, cleanRel);
    } else {
      filePath = normalizeFilePath(rawPath);
    }
    if (!filePath) {
      return sendJson(res, 400, { error: 'חסר נתיב לקובץ' });
    }
    const ext = path.extname(filePath).toLowerCase();
    if (!ALLOWED_DOC_EXTS.has(ext)) {
      return sendJson(res, 403, { error: `סוג הקובץ אינו נתמך (${ext || 'ללא סיומת'})` });
    }
    if (!fs.existsSync(filePath)) {
      return sendJson(res, 404, { error: 'הקובץ לא נמצא', path: filePath });
    }
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile()) {
        return sendJson(res, 400, { error: 'הנתיב אינו קובץ' });
      }
      const content = fs.readFileSync(filePath, 'utf8');
      recordRecent(filePath);
      return sendJson(res, 200, {
        path: filePath,
        name: path.basename(filePath),
        dir: path.dirname(filePath),
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        content,
      });
    } catch (err) {
      return sendJson(res, 500, { error: `שגיאה בקריאת הקובץ: ${err.message}` });
    }
  }

  if (pathname === '/api/events') {
    const rawPath = reqUrl.searchParams.get('path') || '';
    const filePath = normalizeFilePath(rawPath);
    if (!filePath || !fs.existsSync(filePath)) {
      res.writeHead(404);
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write(`event: connected\ndata: ${JSON.stringify({ path: filePath })}\n\n`);
    attachWatcher(filePath, res);
    return;
  }

  if (pathname === '/asset') {
    const rawPath = reqUrl.searchParams.get('path') || '';
    const baseDir = reqUrl.searchParams.get('base') || '';
    let resolved = '';
    if (rawPath && !path.isAbsolute(rawPath) && !rawPath.startsWith('file:///') && !/^\/[A-Za-z]:\//.test(rawPath) && baseDir) {
      resolved = path.resolve(baseDir, rawPath);
    } else {
      resolved = normalizeFilePath(rawPath);
    }
    const ext = path.extname(resolved).toLowerCase();
    const mime = ASSET_MIME_TYPES[ext];
    if (!mime || !fs.existsSync(resolved)) {
      res.writeHead(404);
      return res.end('Asset not found');
    }
    return serveStaticFile(res, resolved, mime);
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

// Auto-exit 1 minute after last tab closes
const idleTimer = setInterval(() => {
  if (activeWatchers.size === 0 && Date.now() - lastActivity > IDLE_TIMEOUT_MS) {
    server.close(() => process.exit(0));
  }
}, 15_000);
idleTimer.unref();

server.listen(PORT, HOST, () => {
  console.log(`MD Viewer running at http://${HOST}:${PORT}`);
});
