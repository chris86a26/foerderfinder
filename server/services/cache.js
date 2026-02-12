const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const config = require('../config/sources.json');
const CACHE_DIR = path.resolve(__dirname, '../../cache');
const TTL = config.cache.ttlMs;

function ensureCacheDir() {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
}

function cacheKey(prefix, params) {
  const hash = crypto.createHash('sha256')
    .update(JSON.stringify({ prefix, params }))
    .digest('hex')
    .slice(0, 16);
  return `${prefix}_${hash}`;
}

function get(key) {
  ensureCacheDir();
  const filePath = path.join(CACHE_DIR, `${key}.json`);
  if (!fs.existsSync(filePath)) return null;

  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    const entry = JSON.parse(raw);
    if (Date.now() - entry.timestamp > TTL) {
      fs.unlinkSync(filePath);
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

function set(key, data) {
  ensureCacheDir();
  const filePath = path.join(CACHE_DIR, `${key}.json`);
  const entry = { timestamp: Date.now(), data };
  fs.writeFileSync(filePath, JSON.stringify(entry), 'utf-8');
}

function clear() {
  ensureCacheDir();
  const files = fs.readdirSync(CACHE_DIR);
  for (const f of files) {
    if (f.endsWith('.json')) {
      fs.unlinkSync(path.join(CACHE_DIR, f));
    }
  }
}

module.exports = { cacheKey, get, set, clear };
