const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { scoreOpportunity, rankOpportunities } = require('../server/services/scoring');

describe('scoring', function () {

  const baseOpp = {
    id: 'test-1',
    title: 'Test-Programm',
    funder: 'Test-Förderer',
    geography: ['deutschlandweit'],
    eligibleOrgTypes: ['kmu', 'startup'],
    domains: ['IT & Digital'],
    keywords: ['digitalisierung', 'innovation', 'ki'],
    minBudget: 50000,
    maxBudget: 500000,
    minDurationMonths: 6,
    maxDurationMonths: 24,
    trlMin: 3,
    trlMax: 8
  };

  it('should return max score for perfect match', function () {
    const user = {
      orgType: 'kmu',
      geography: 'deutschlandweit',
      state: '',
      domain: 'IT & Digital',
      keywords: ['digitalisierung', 'innovation', 'ki'],
      budget: 200000,
      durationMonths: 12,
      trl: 5
    };
    const result = scoreOpportunity(baseOpp, user);
    // deutschlandweit geography scores 18/20 by design (state-specific = 20)
    assert.ok(result.totalScore >= 95, `Near-perfect match should be >=95, got ${result.totalScore}`);
    assert.equal(result.components.orgType.value, 25);
    assert.equal(result.components.keywords.value, 25);
    assert.equal(result.components.budget.value, 15);
    assert.equal(result.components.duration.value, 10);
    assert.equal(result.components.trl.value, 5);
  });

  it('should score 0 for orgType mismatch', function () {
    const user = { orgType: 'kommune', keywords: [] };
    const result = scoreOpportunity(baseOpp, user);
    assert.equal(result.components.orgType.value, 0);
  });

  it('should give neutral score when orgType not specified', function () {
    const user = { orgType: '', keywords: [] };
    const result = scoreOpportunity(baseOpp, user);
    assert.equal(result.components.orgType.value, 10);
  });

  it('should give 20 for perfect state match', function () {
    const opp = { ...baseOpp, geography: ['Bayern'] };
    const user = { state: 'Bayern', geography: 'bundesland', keywords: [] };
    const result = scoreOpportunity(opp, user);
    assert.equal(result.components.geography.value, 20);
  });

  it('should penalize budget out of range', function () {
    const user = { budget: 10000, keywords: [] };
    const result = scoreOpportunity(baseOpp, user);
    assert.ok(result.components.budget.value < 15, 'Budget below min should score less than max');
  });

  it('should give full budget score when within range', function () {
    const user = { budget: 100000, keywords: [] };
    const result = scoreOpportunity(baseOpp, user);
    assert.equal(result.components.budget.value, 15);
  });

  it('should produce reasons for each component', function () {
    const user = { orgType: 'kmu', keywords: ['ki'] };
    const result = scoreOpportunity(baseOpp, user);
    assert.ok(result.reasons.length >= 4, 'Should have reasons from multiple components');
  });

  it('should rank multiple opportunities correctly', function () {
    const oppGood = { ...baseOpp, id: 'good' };
    const oppBad = {
      ...baseOpp,
      id: 'bad',
      eligibleOrgTypes: ['kommune'],
      keywords: ['landwirtschaft'],
      geography: ['Sachsen']
    };

    const user = {
      orgType: 'kmu',
      geography: 'deutschlandweit',
      keywords: ['digitalisierung'],
      budget: 100000,
      durationMonths: 12,
      trl: 5
    };

    const ranked = rankOpportunities([oppBad, oppGood], user);
    assert.equal(ranked[0].id, 'good', 'Better matching opp should rank first');
    assert.ok(ranked[0].score > ranked[1].score);
  });

  it('should handle null/missing fields gracefully', function () {
    const opp = { id: 'sparse', title: 'Sparse' };
    const user = { keywords: [] };
    const result = scoreOpportunity(opp, user);
    assert.ok(result.totalScore >= 0);
    assert.ok(result.reasons.length > 0);
  });
});
