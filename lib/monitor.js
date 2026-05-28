import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import http from 'node:http';

// OpenHardwareMonitor's /data.json endpoint. Defaults to the LAN IP of the box
// running OHM; override with OHM_URL (e.g. to point at another host or 127.0.0.1).
const DEFAULT_URL = process.env.OHM_URL ?? 'http://192.168.1.185:8085/data.json';
const CACHE_PATH = join(tmpdir(), 'ccstatusline-monitor.json');
const CACHE_TTL_MS = 2000;

export async function getMonitorData({ url = DEFAULT_URL, timeoutMs = 1500 } = {}) {
  const cached = await readCache();
  // Cache covers both successful fetches (data present) and recent failures (data: null).
  // The negative-cache entry prevents repeated timeout costs while OHM is down.
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  try {
    const data = await fetchJson(url, timeoutMs);
    await writeCache(data);
    return data;
  } catch {
    await writeCache(null);
    return null;
  }
}

// Use the built-in node:http client, NOT global fetch. On this machine undici's
// per-process init makes a fresh `fetch` take 1–2.5 s (the script is re-spawned
// every render, so that cost is never amortized), which blows the widget budget.
// http.get connects to the same endpoint in ~300 ms. Rejects on timeout, non-200,
// transport error, or bad JSON; getMonitorData turns any rejection into a null.
function fetchJson(url, timeoutMs) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, res => {
      if (res.statusCode !== 200) {
        res.resume(); // drain so the socket can be freed
        reject(new Error(`HTTP ${res.statusCode}`));
        return;
      }
      res.setEncoding('utf8');
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.setTimeout(timeoutMs, () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}

async function readCache() {
  try {
    const raw = await readFile(CACHE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeCache(data) {
  try {
    await writeFile(CACHE_PATH, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    // ignore
  }
}
