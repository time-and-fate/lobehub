import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const [executableArg, outputArg] = process.argv.slice(2);
if (!executableArg || !outputArg) throw new Error('Usage: smokeDesktop.mjs EXECUTABLE OUTPUT_DIR');
const executable = path.resolve(executableArg);
const output = path.resolve(outputArg);
fs.mkdirSync(output, { recursive: true });

const port = 19223;
const logfile = fs.openSync(path.join(output, 'launch.log'), 'w');
const child = spawn(
  executable,
  [
    // Only the root-owned CI test process needs this; it is not an installer setting.
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []),
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--password-store=basic',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${path.join(output, 'profile')}`,
  ],
  {
    detached: true,
    env: {
      ...process.env,
      XDG_CACHE_HOME: path.join(output, 'cache'),
      XDG_CONFIG_HOME: path.join(output, 'config'),
      XDG_DATA_HOME: path.join(output, 'data'),
    },
    stdio: ['ignore', logfile, logfile],
  },
);
let launchError;
child.on('error', (error) => (launchError = error));
let socket;
let nextId = 0;
const pending = new Map();
const errors = [];
let target;
let page;

const call = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP call timed out: ${method}`));
    }, 15000);
    pending.set(id, {
      reject: (error) => {
        clearTimeout(timer);
        reject(error);
      },
      resolve: (result) => {
        clearTimeout(timer);
        resolve(result);
      },
    });
    socket.send(JSON.stringify({ id, method, params }));
  });

try {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    if (launchError) throw launchError;
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Desktop exited before rendering: ${child.exitCode ?? child.signalCode}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
        signal: AbortSignal.timeout(2000),
      });
      const targets = await response.json();
      target = targets.find((entry) => {
        if (entry.type !== 'page' || !entry.url.startsWith('app://renderer')) return false;
        const pathname = new URL(entry.url).pathname;
        return !pathname.startsWith('/overlay') && !pathname.startsWith('/popup');
      });
      if (target) break;
    } catch {
      // The debug endpoint is not available until Chromium starts.
    }
    await sleep(1000);
  }
  if (!target) throw new Error('The packaged app://renderer window did not open.');

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await Promise.race([
    once(socket, 'open'),
    sleep(10000).then(() => {
      throw new Error('Could not connect to the renderer debug endpoint.');
    }),
  ]);
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(String(event.data));
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(JSON.stringify(message.error)));
    else request.resolve(message.result);
  });
  await call('Runtime.enable');
  await call('Page.enable');

  while (Date.now() < deadline) {
    const result = await call('Runtime.evaluate', {
      expression: `JSON.stringify({
        url: location.href,
        title: document.title,
        readyState: document.readyState,
        rootChildren: document.getElementById('root')?.childElementCount ?? 0,
        text: document.body.innerText.trim().slice(0, 3000)
      })`,
      returnByValue: true,
    });
    if (result.result?.value) page = JSON.parse(result.result.value);
    if (page?.rootChildren > 0 && page.text.length > 30) break;
    await sleep(1000);
  }
  if (!page || page.rootChildren === 0 || page.text.length <= 30) {
    throw new Error('The renderer opened but did not produce visible application content.');
  }
  await sleep(1500);
  const screenshot = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(output, 'renderer.png'), Buffer.from(screenshot.data, 'base64'));
  fs.writeFileSync(
    path.join(output, 'startup.json'),
    JSON.stringify({ passed: true, page, rendererExceptions: errors, freshProfile: true }, null, 2),
  );
  console.log(`Packaged renderer loaded: ${page.url}`);
  console.log(`Visible text: ${page.text.slice(0, 400)}`);
} catch (error) {
  fs.writeFileSync(
    path.join(output, 'startup-failure.json'),
    JSON.stringify(
      { error: String(error), target: target?.url, page, rendererExceptions: errors },
      null,
      2,
    ),
  );
  if (socket?.readyState === WebSocket.OPEN) {
    try {
      const screenshot = await call('Page.captureScreenshot', { format: 'png' });
      fs.writeFileSync(
        path.join(output, 'renderer-failure.png'),
        Buffer.from(screenshot.data, 'base64'),
      );
    } catch {
      // Preserve the launch log even if the renderer no longer responds.
    }
  }
  throw error;
} finally {
  socket?.close();
  for (const request of pending.values()) request.reject(new Error('Renderer test ended.'));
  if (child.pid) {
    try {
      process.kill(-child.pid, 'SIGTERM');
      await Promise.race([once(child, 'exit'), sleep(3000)]);
    } catch {
      // The process may already have exited.
    }
    try {
      process.kill(-child.pid, 'SIGKILL');
    } catch {
      // No process group remains.
    }
  }
  fs.closeSync(logfile);
}
