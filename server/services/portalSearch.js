const ckanClient = require('./ckanClient');
const config = require('../config/sources.json');

/**
 * Generic portal search – same signature as govdataSearch.
 * Searches any additional CKAN portal from sources.json.
 */
async function search(portalId, userInput) {
  const endpoint = config.ckanEndpoints.find(e => e.id === portalId);
  if (!endpoint || !endpoint.enabled) {
    return { datasets: [], meta: { source: portalId, error: 'disabled' }, fromCache: false };
  }

  const parts = [];
  if (userInput.keywords && userInput.keywords.length > 0) {
    parts.push(...userInput.keywords);
  }
  parts.push('förderung');
  const q = [...new Set(parts)].join(' ');

  try {
    const { data, fromCache } = await ckanClient.packageSearch(endpoint.baseUrl, {
      q,
      rows: 10
    });

    if (!data.success || !data.result) {
      return { datasets: [], meta: { source: portalId, query: q, error: 'no results' }, fromCache };
    }

    const datasets = data.result.results.map(ds => ({
      id: ds.id || ds.name,
      title: ds.title || ds.name || 'Ohne Titel',
      description: (ds.notes || '').slice(0, 500),
      organization: ds.organization ? ds.organization.title : null,
      tags: (ds.tags || []).map(t => t.name || t.display_name),
      resources: (ds.resources || []).map(r => ({
        id: r.id,
        name: r.name,
        format: (r.format || '').toLowerCase(),
        url: r.url,
        size: r.size
      })),
      url: ds.url || null,
      source: portalId
    }));

    return {
      datasets,
      meta: { source: portalId, query: q, totalResults: data.result.count },
      fromCache
    };
  } catch (err) {
    console.error(`[portalSearch:${portalId}] Error:`, err.message);
    return { datasets: [], meta: { source: portalId, query: q, error: err.message }, fromCache: false };
  }
}

module.exports = { search };
