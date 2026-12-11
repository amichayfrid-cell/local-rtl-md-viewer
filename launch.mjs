import http from 'node:http';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.MD_VIEWER_PORT || 4789);
const HOST = '127.0.0.1';

function checkHealth() {
  return new Promise((resolve) => {
    const req = http.get(`http://${HOST}:${PORT}/health`, { timeout: 400 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function ensureServerRunning() {
  if (await checkHealth()) return true;

  const serverScript = path.join(__dirname, 'server.mjs');
  const child = spawn(process.execPath, [serverScript], {
    cwd: __dirname,
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();

  for (let i = 0; i < 25; i++) {
    await new Promise((r) => setTimeout(r, 100));
    if (await checkHealth()) return true;
  }
  return false;
}

function openInDefaultBrowser(url) {
  // Using cmd /c start "" "<url>" opens the user's default browser cleanly on Windows
  const child = spawn('cmd.exe', ['/c', 'start', '', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
}

async function main() {
  const targetFile = process.argv[2] ? path.resolve(process.argv[2]) : '';
  const ok = await ensureServerRunning();
  if (!ok) {
    process.exit(1);
  }
  const url = targetFile
    ? `http://${HOST}:${PORT}/view?file=${encodeURIComponent(targetFile)}`
    : `http://${HOST}:${PORT}/`;
  openInDefaultBrowser(url);
}

main();
