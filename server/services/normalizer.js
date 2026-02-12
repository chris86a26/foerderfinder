const keywordsConfig = require('../config/keywords.json');

/**
 * Normalize a CKAN dataset (metadata-level) into a FundingOpportunity.
 * Attempts best-effort field extraction.
 */
function normalizeDataset(dataset) {
  const tags = (dataset.tags || []).map(t =>
    typeof t === 'string' ? t.toLowerCase() : (t.name || '').toLowerCase()
  );

  // Infer domains from tags
  const domains = [];
  for (const [domain, domainKws] of Object.entries(keywordsConfig.domainMapping)) {
    const match = domainKws.some(kw => tags.some(t => t.includes(kw)));
    if (match) domains.push(domain);
  }

  return {
    id: dataset.id,
    title: dataset.title || 'Unbenannt',
    funder: dataset.organization || null,
    description: dataset.description || '',
    geography: ['deutschlandweit'],
    eligibleOrgTypes: null, // cannot infer from metadata
    domains: domains.length > 0 ? domains : null,
    keywords: tags,
    minBudget: null,
    maxBudget: null,
    currency: 'EUR',
    minDurationMonths: null,
    maxDurationMonths: null,
    trlMin: null,
    trlMax: null,
    url: dataset.url || null,
    source: dataset.source || 'ckan'
  };
}

/**
 * Normalize a record from a fetched CSV/JSON resource.
 * Best-effort: looks for common field names.
 */
function normalizeRecord(record, meta) {
  const keys = Object.keys(record);
  const find = (patterns) => {
    for (const p of patterns) {
      const key = keys.find(k => k.toLowerCase().includes(p));
      if (key && record[key]) return record[key];
    }
    return null;
  };

  const title = find(['title', 'name', 'bezeichnung', 'programm', 'titel']) || meta.datasetTitle;
  const description = find(['description', 'beschreibung', 'desc', 'inhalt', 'text']) || '';
  const org = find(['organization', 'organisation', 'funder', 'fördergeber', 'ministerium']) || meta.resource.name;
  const url = find(['url', 'link', 'website', 'homepage']) || null;
  const keywordsRaw = find(['keywords', 'tags', 'schlagworte', 'themen']) || '';
  const keywords = typeof keywordsRaw === 'string'
    ? keywordsRaw.split(/[,;|]/).map(k => k.trim().toLowerCase()).filter(Boolean)
    : [];

  return {
    id: `${meta.datasetId}-${title ? title.slice(0, 20).replace(/\W/g, '') : 'rec'}`,
    title,
    funder: org,
    description: typeof description === 'string' ? description.slice(0, 500) : '',
    geography: ['deutschlandweit'],
    eligibleOrgTypes: null,
    domains: null,
    keywords,
    minBudget: null,
    maxBudget: null,
    currency: 'EUR',
    minDurationMonths: null,
    maxDurationMonths: null,
    trlMin: null,
    trlMax: null,
    url,
    source: `ckan-resource:${meta.datasetId}`
  };
}

/**
 * Normalize an array of resource fetch results into FundingOpportunity[].
 */
function normalizeResourceResults(fetchResults) {
  const opportunities = [];

  for (const fr of fetchResults) {
    if (Array.isArray(fr.records)) {
      for (const rec of fr.records.slice(0, 20)) {
        opportunities.push(normalizeRecord(rec, fr));
      }
    }
  }

  return opportunities;
}

module.exports = { normalizeDataset, normalizeRecord, normalizeResourceResults };
