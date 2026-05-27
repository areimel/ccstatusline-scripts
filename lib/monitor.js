import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// OpenHardwareMonitor's /data.json endpoint. Defaults to the LAN IP of the box
// running OHM; override with OHM_URL (e.g. to point at another host or 127.0.0.1).
const DEFAULT_URL = process.env.OHM_URL ?? 'http://192.168.1.185:8085/data.json';
const CACHE_PATH = join(tmpdir(), 'ccstatusline-monitor.json');
const CACHE_TTL_MS = 2000;

// timeoutMs is 600 (not loopback-tight): the request crosses the LAN, so allow
// headroom for a cold connect. Still far under the 5 s widget timeout, and a true
// miss degrades to the --°C placeholder via the null return below.
export async function getMonitorData({ url = DEFAULT_URL, timeoutMs = 600 } = {}) {
  const cached = await readCache();
  // Cache covers both successful fetches (data present) and recent failures (data: null).
  // The negative-cache entry prevents repeated timeout costs while OHM is down.
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return cached.data;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      await writeCache(null);
      return null;
    }
    const data = await res.json();
    await writeCache(data);
    return data;
  } catch {
    await writeCache(null);
    return null;
  } finally {
    clearTimeout(timer);
  }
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
