const ckanClient = require('./ckanClient');
const config = require('../config/sources.json');
const keywordsConfig = require('../config/keywords.json');

const GOVDATA_ENDPOINT = config.ckanEndpoints.find(e => e.id === 'govdata');

/**
 * Build a CKAN query string from user input (domain, keywords, orgType).
 * Combines user keywords with funding-related terms for better recall.
 */
function buildQuery(userInput) {
  const parts = [];

  if (userInput.keywords && userInput.keywords.length > 0) {
    parts.push(...userInput.keywords);
  }

  if (userInput.domain) {
    const domainKeywords = keywordsConfig.domainMapping[userInput.domain];
    if (domainKeywords) {
      parts.push(...domainKeywords.slice(0, 3));
    }
  }

  // Always add a funding-related term for relevance
  parts.push('förderung');

  // Deduplicate and join
  const unique = [...new Set(parts.map(p => p.toLowerCase()))];
  return unique.join(' ');
}

/**
 * Search GovData CKAN for datasets matching user criteria.
 * Returns { datasets[], meta, fromCache }.
 */
async function search(userInput) {
  if (!GOVDATA_ENDPOINT || !GOVDATA_ENDPOINT.enabled) {
    return { datasets: [], meta: { source: 'govdata', error: 'disabled' }, fromCache: false };
  }

  const q = buildQuery(userInput);

  try {
    const { data, fromCache } = await ckanClient.packageSearch(GOVDATA_ENDPOINT.baseUrl, {
      q,
      rows: 15
    });

    if (!data.success || !data.result) {
      return { datasets: [], meta: { source: 'govdata', query: q, error: 'no results' }, fromCache };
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
      url: ds.url || `https://www.govdata.de/web/guest/suchen/-/details/${ds.name}`,
      source: 'govdata'
    }));

    return {
      datasets,
      meta: { source: 'govdata', query: q, totalResults: data.result.count },
      fromCache
    };
  } catch (err) {
    console.error('[govdataSearch] Error:', err.message);
    return { datasets: [], meta: { source: 'govdata', query: q, error: err.message }, fromCache: false };
  }
}

module.exports = { search, buildQuery };
