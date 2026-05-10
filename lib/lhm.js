import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Use 127.0.0.1 explicitly: 'localhost' resolves to both ::1 and 127.0.0.1, and
// when LHM is down Node tries IPv6 first and serializes the failures, doubling latency.
const DEFAULT_URL = 'http://127.0.0.1:8085/data.json';
const CACHE_PATH = join(tmpdir(), 'ccstatusline-lhm.json');
const CACHE_TTL_MS = 2000;

export async function getLhmData({ url = DEFAULT_URL, timeoutMs = 250 } = {}) {
  const cached = await readCache();
  // Cache covers both successful fetches (data present) and recent failures (data: null).
  // The negative-cache entry prevents repeated timeout costs while LHM is down.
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
