const { Router } = require('express');
const path = require('path');
const govdataSearch = require('../services/govdataSearch');
const portalSearch = require('../services/portalSearch');
const normalizer = require('../services/normalizer');
const resourceFetcher = require('../services/resourceFetcher');
const scoring = require('../services/scoring');

const staticCatalog = require('../data/static_catalog.json');

const router = Router();

/**
 * POST /api/search
 * Main search endpoint: combines static catalog, GovData, and optional portal results.
 */
router.post('/', async (req, res) => {
  try {
    const {
      orgType, geography, state, domain,
      keywords = [], budget, durationMonths, trl
    } = req.body;

    const userInput = { orgType, geography, state, domain, keywords, budget, durationMonths, trl };
    const debug = { sourcesQueried: [], cacheHits: 0 };
    let allOpportunities = [];

    // Step A: Static catalog (always available)
    allOpportunities.push(...staticCatalog);
    debug.sourcesQueried.push('static_catalog');

    // Step B: GovData CKAN search
    let govdataDatasets = [];
    try {
      const govResult = await govdataSearch.search(userInput);
      govdataDatasets = govResult.datasets;
      debug.sourcesQueried.push('govdata');
      if (govResult.fromCache) debug.cacheHits++;
      if (govResult.meta) debug.govdata = govResult.meta;

      // Normalize CKAN datasets to FundingOpportunity
      const normalized = govdataDatasets.map(ds => normalizer.normalizeDataset(ds));
      allOpportunities.push(...normalized);
    } catch (err) {
      debug.govdataError = err.message;
    }

    // Step B2: Optional portal search (Hamburg)
    try {
      const hamburgResult = await portalSearch.search('hamburg', userInput);
      if (hamburgResult.datasets.length > 0) {
        debug.sourcesQueried.push('hamburg');
        if (hamburgResult.fromCache) debug.cacheHits++;
        const normalized = hamburgResult.datasets.map(ds => normalizer.normalizeDataset(ds));
        allOpportunities.push(...normalized);
      }
    } catch (err) {
      debug.hamburgError = err.message;
    }

    // Step C+D: Fetch allowed resources from CKAN datasets
    try {
      const fetchResults = await resourceFetcher.fetchFromDatasets(govdataDatasets);
      if (fetchResults.length > 0) {
        const fromResources = normalizer.normalizeResourceResults(fetchResults);
        allOpportunities.push(...fromResources);
        debug.resourcesFetched = fetchResults.length;
        debug.cacheHits += fetchResults.filter(r => r.fromCache).length;
      }
    } catch (err) {
      debug.resourceError = err.message;
    }

    // Step E: Score and rank
    const ranked = scoring.rankOpportunities(allOpportunities, userInput);

    // Deduplicate by title (keep highest score)
    const seen = new Map();
    const deduped = [];
    for (const opp of ranked) {
      const key = opp.title.toLowerCase().trim();
      if (!seen.has(key)) {
        seen.set(key, true);
        deduped.push(opp);
      }
    }

    // Return top results
    const top = deduped.slice(0, 20);

    res.json({
      opportunities: top.map(o => ({
        id: o.id,
        title: o.title,
        funder: o.funder,
        description: o.description,
        geography: o.geography,
        url: o.url,
        score: o.score,
        scorePercent: o.scorePercent,
        reasons: o.reasons,
        source: o.source,
        domains: o.domains,
        budget: o.minBudget || o.maxBudget
          ? `${(o.minBudget || 0).toLocaleString('de-DE')}–${(o.maxBudget || 0).toLocaleString('de-DE')} EUR`
          : null,
        duration: o.minDurationMonths || o.maxDurationMonths
          ? `${o.minDurationMonths || '?'}–${o.maxDurationMonths || '?'} Monate`
          : null,
        evidence: o.debug
      })),
      debug
    });
  } catch (err) {
    console.error('[search] Error:', err);
    res.status(500).json({ error: 'Suche fehlgeschlagen', details: err.message });
  }
});

module.exports = router;
