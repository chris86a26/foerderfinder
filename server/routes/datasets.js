const { Router } = require('express');
const staticCatalog = require('../data/static_catalog.json');

const router = Router();

/**
 * GET /api/datasets/:id
 * Return details for a single opportunity from the static catalog.
 */
router.get('/:id', (req, res) => {
  const { id } = req.params;
  const entry = staticCatalog.find(o => o.id === id);

  if (!entry) {
    return res.status(404).json({ error: 'Datensatz nicht gefunden.' });
  }

  res.json(entry);
});

/**
 * GET /api/datasets
 * List all static catalog entries (for browsing).
 */
router.get('/', (_req, res) => {
  res.json(staticCatalog.map(o => ({
    id: o.id,
    title: o.title,
    funder: o.funder,
    geography: o.geography,
    domains: o.domains,
    source: o.source
  })));
});

module.exports = router;
