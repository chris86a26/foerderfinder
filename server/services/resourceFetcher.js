const { parse } = require('csv-parse/sync');
const ckanClient = require('./ckanClient');
const cache = require('./cache');
const config = require('../config/sources.json');

const MAX_SIZE = config.resourceDownload.maxSizeBytes;
const TIMEOUT_MS = config.resourceDownload.timeoutMs;
const ALLOWED_FORMATS = new Set(config.resourceDownload.allowedFormats);
const MAX_RESOURCES = config.resourceDownload.maxResourcesPerSearch;

/**
 * Filter resources to only those that are fetchable (allowlisted host, supported format).
 */
function filterFetchable(resources) {
  return resources.filter(r => {
    if (!r.url) return false;
    if (!ckanClient.isHostAllowed(r.url)) return false;
    if (!ALLOWED_FORMATS.has(r.format)) return false;
    return true;
  });
}

/**
 * Fetch and parse a single resource (CSV or JSON), with size limits.
 */
async function fetchResource(resource) {
  const ck = cache.cacheKey('res', resource.url);
  const cached = cache.get(ck);
  if (cached) return { data: cached, fromCache: true };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const res = await fetch(resource.url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'Foerderfinder-MVP/1.0' }
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    // Check Content-Length before downloading
    const cl = res.headers.get('content-length');
    if (cl && parseInt(cl, 10) > MAX_SIZE) {
      throw new Error(`Resource too large: ${cl} bytes`);
    }

    // Stream with size limit
    const chunks = [];
    let totalSize = 0;
    const reader = res.body.getReader();

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalSize += value.length;
      if (totalSize > MAX_SIZE) {
        reader.cancel();
        throw new Error(`Resource exceeded ${MAX_SIZE} byte limit during download`);
      }
      chunks.push(value);
    }

    const buffer = Buffer.concat(chunks);
    const text = buffer.toString('utf-8');

    let data;
    if (resource.format === 'json') {
      data = JSON.parse(text);
    } else if (resource.format === 'csv') {
      data = parse(text, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        relax_column_count: true
      });
    } else {
      throw new Error(`Unsupported format: ${resource.format}`);
    }

    cache.set(ck, data);
    return { data, fromCache: false };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Given a list of datasets (from CKAN search), try to fetch up to N resources.
 * Returns array of { datasetId, datasetTitle, resource, records }.
 */
async function fetchFromDatasets(datasets) {
  const fetchable = [];

  for (const ds of datasets) {
    const candidates = filterFetchable(ds.resources || []);
    for (const r of candidates) {
      fetchable.push({ datasetId: ds.id, datasetTitle: ds.title, resource: r });
      if (fetchable.length >= MAX_RESOURCES) break;
    }
    if (fetchable.length >= MAX_RESOURCES) break;
  }

  const results = [];
  for (const item of fetchable) {
    try {
      const { data, fromCache } = await fetchResource(item.resource);
      results.push({
        datasetId: item.datasetId,
        datasetTitle: item.datasetTitle,
        resource: item.resource,
        records: Array.isArray(data) ? data.slice(0, 100) : data,
        fromCache
      });
    } catch (err) {
      console.error(`[resourceFetcher] Failed ${item.resource.url}: ${err.message}`);
    }
  }

  return results;
}

module.exports = { filterFetchable, fetchResource, fetchFromDatasets };
