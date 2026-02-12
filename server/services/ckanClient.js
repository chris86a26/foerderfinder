const config = require('../config/sources.json');
const cache = require('./cache');

const ALLOWED_HOSTS = new Set(config.allowedHosts);
const TIMEOUT_MS = 5000;

/**
 * Check if a URL's host is in the allowlist (SSRF protection).
 */
function isHostAllowed(urlString) {
  try {
    const parsed = new URL(urlString);
    return ALLOWED_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Fetch JSON from a CKAN endpoint with timeout, caching, and SSRF protection.
 */
async function fetchCkan(endpointUrl, params = {}) {
  if (!isHostAllowed(endpointUrl)) {
    throw new Error(`SSRF blocked: host not in allowlist for ${endpointUrl}`);
  }

  const url = new URL(endpointUrl);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) {
      url.searchParams.set(k, String(v));
    }
  }

  const fullUrl = url.toString();
  const ck = cache.cacheKey('ckan', fullUrl);
  const cached = cache.get(ck);
  if (cached) {
    return { data: cached, fromCache: true };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(fullUrl, {
      signal: controller.signal,
      headers: { 'Accept': 'application/json', 'User-Agent': 'Foerderfinder-MVP/1.0' }
    });

    if (!res.ok) {
      throw new Error(`CKAN HTTP ${res.status} from ${url.hostname}`);
    }

    const json = await res.json();
    cache.set(ck, json);
    return { data: json, fromCache: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * CKAN package_search wrapper.
 */
async function packageSearch(baseUrl, { q, fq, rows = 10, start = 0 } = {}) {
  const endpoint = `${baseUrl}/package_search`;
  const params = { q, rows, start };
  if (fq) params.fq = fq;
  return fetchCkan(endpoint, params);
}

module.exports = { isHostAllowed, fetchCkan, packageSearch };
