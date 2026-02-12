/**
 * Deterministic, explainable scoring for FundingOpportunity vs. user criteria.
 *
 * Weights:
 *   orgType     0–25
 *   geography   0–20
 *   keywords    0–25
 *   budget      0–15
 *   duration    0–10
 *   trl         0–5
 *   TOTAL       0–100
 */

function scoreOrgType(opportunity, userInput) {
  const score = { value: 0, max: 25, reason: null };

  if (!opportunity.eligibleOrgTypes || opportunity.eligibleOrgTypes.length === 0) {
    score.value = 10; // unknown → neutral
    score.reason = 'Keine Angabe zum Organisationstyp beim Programm – neutral gewertet.';
    return score;
  }

  if (!userInput.orgType) {
    score.value = 10;
    score.reason = 'Kein Organisationstyp angegeben – neutral gewertet.';
    return score;
  }

  if (opportunity.eligibleOrgTypes.includes(userInput.orgType)) {
    score.value = 25;
    score.reason = `Organisationstyp "${userInput.orgType}" ist förderfähig.`;
  } else {
    score.value = 0;
    score.reason = `Organisationstyp "${userInput.orgType}" passt nicht (erwartet: ${opportunity.eligibleOrgTypes.join(', ')}).`;
  }

  return score;
}

function scoreGeography(opportunity, userInput) {
  const score = { value: 0, max: 20, reason: null };

  if (!opportunity.geography || opportunity.geography.length === 0) {
    score.value = 10;
    score.reason = 'Keine geografische Einschränkung beim Programm.';
    return score;
  }

  const geo = userInput.geography || 'deutschlandweit';
  const state = userInput.state;

  const oppGeo = opportunity.geography.map(g => g.toLowerCase());

  if (oppGeo.includes('deutschlandweit')) {
    score.value = 18;
    score.reason = 'Programm ist deutschlandweit verfügbar.';
  } else if (state && oppGeo.some(g => g.toLowerCase() === state.toLowerCase())) {
    score.value = 20;
    score.reason = `Programm ist spezifisch für ${state} – perfekter Match.`;
  } else if (geo === 'deutschlandweit') {
    score.value = 5;
    score.reason = `Programm ist regional beschränkt auf ${opportunity.geography.join(', ')}.`;
  } else {
    score.value = 0;
    score.reason = `Regionale Einschränkung: Programm für ${opportunity.geography.join(', ')}, Ihr Standort: ${state || geo}.`;
  }

  return score;
}

function scoreKeywords(opportunity, userInput) {
  const score = { value: 0, max: 25, reason: null };

  const userKws = [
    ...(userInput.keywords || []),
    ...(userInput.domain ? [userInput.domain.toLowerCase()] : [])
  ].map(k => k.toLowerCase());

  if (userKws.length === 0) {
    score.value = 10;
    score.reason = 'Keine Keywords angegeben – neutral gewertet.';
    return score;
  }

  const oppKws = [
    ...(opportunity.keywords || []),
    ...(opportunity.domains || [])
  ].map(k => k.toLowerCase());

  if (oppKws.length === 0) {
    score.value = 5;
    score.reason = 'Programm hat keine Keywords – geringe Relevanz.';
    return score;
  }

  const matches = userKws.filter(uk =>
    oppKws.some(ok => ok.includes(uk) || uk.includes(ok))
  );

  const overlap = matches.length / Math.max(userKws.length, 1);
  score.value = Math.round(overlap * 25);
  score.reason = matches.length > 0
    ? `Keyword-Übereinstimmung: ${matches.join(', ')} (${matches.length}/${userKws.length}).`
    : 'Keine Keyword-Übereinstimmung.';

  return score;
}

function scoreBudget(opportunity, userInput) {
  const score = { value: 0, max: 15, reason: null };

  if (!userInput.budget) {
    score.value = 8;
    score.reason = 'Kein Budget angegeben – neutral gewertet.';
    return score;
  }

  const budget = Number(userInput.budget);

  if (!opportunity.minBudget && !opportunity.maxBudget) {
    score.value = 8;
    score.reason = 'Keine Budgetangabe beim Programm.';
    return score;
  }

  const min = opportunity.minBudget || 0;
  const max = opportunity.maxBudget || Infinity;

  if (budget >= min && budget <= max) {
    score.value = 15;
    score.reason = `Budget ${budget.toLocaleString('de-DE')} EUR liegt im Förderrahmen (${min.toLocaleString('de-DE')}–${max.toLocaleString('de-DE')} EUR).`;
  } else if (budget < min) {
    const ratio = budget / min;
    score.value = Math.round(ratio * 10);
    score.reason = `Budget ${budget.toLocaleString('de-DE')} EUR liegt unter dem Minimum von ${min.toLocaleString('de-DE')} EUR.`;
  } else {
    const ratio = max / budget;
    score.value = Math.round(ratio * 10);
    score.reason = `Budget ${budget.toLocaleString('de-DE')} EUR übersteigt das Maximum von ${max.toLocaleString('de-DE')} EUR.`;
  }

  score.value = Math.min(score.value, 15);
  return score;
}

function scoreDuration(opportunity, userInput) {
  const score = { value: 0, max: 10, reason: null };

  if (!userInput.durationMonths) {
    score.value = 5;
    score.reason = 'Keine Laufzeit angegeben – neutral gewertet.';
    return score;
  }

  const dur = Number(userInput.durationMonths);

  if (!opportunity.minDurationMonths && !opportunity.maxDurationMonths) {
    score.value = 5;
    score.reason = 'Keine Laufzeitangabe beim Programm.';
    return score;
  }

  const min = opportunity.minDurationMonths || 0;
  const max = opportunity.maxDurationMonths || Infinity;

  if (dur >= min && dur <= max) {
    score.value = 10;
    score.reason = `Laufzeit ${dur} Monate liegt im Rahmen (${min}–${max} Monate).`;
  } else {
    score.value = 3;
    score.reason = `Laufzeit ${dur} Monate liegt außerhalb des Rahmens (${min}–${max} Monate).`;
  }

  return score;
}

function scoreTrl(opportunity, userInput) {
  const score = { value: 0, max: 5, reason: null };

  if (!userInput.trl) {
    score.value = 3;
    score.reason = 'Kein TRL angegeben – neutral gewertet.';
    return score;
  }

  const trl = Number(userInput.trl);

  if (opportunity.trlMin == null && opportunity.trlMax == null) {
    score.value = 3;
    score.reason = 'Keine TRL-Angabe beim Programm.';
    return score;
  }

  const min = opportunity.trlMin || 1;
  const max = opportunity.trlMax || 9;

  if (trl >= min && trl <= max) {
    score.value = 5;
    score.reason = `TRL ${trl} liegt im Bereich (${min}–${max}).`;
  } else {
    score.value = 0;
    score.reason = `TRL ${trl} liegt außerhalb des Bereichs (${min}–${max}).`;
  }

  return score;
}

/**
 * Score a single opportunity against user input.
 * Returns { totalScore, maxScore, components, reasons[] }.
 */
function scoreOpportunity(opportunity, userInput) {
  const components = {
    orgType: scoreOrgType(opportunity, userInput),
    geography: scoreGeography(opportunity, userInput),
    keywords: scoreKeywords(opportunity, userInput),
    budget: scoreBudget(opportunity, userInput),
    duration: scoreDuration(opportunity, userInput),
    trl: scoreTrl(opportunity, userInput)
  };

  const totalScore = Object.values(components).reduce((sum, c) => sum + c.value, 0);
  const maxScore = Object.values(components).reduce((sum, c) => sum + c.max, 0);
  const reasons = Object.values(components)
    .filter(c => c.reason)
    .map(c => c.reason);

  return { totalScore, maxScore, components, reasons };
}

/**
 * Score and rank a list of opportunities.
 */
function rankOpportunities(opportunities, userInput) {
  return opportunities
    .map(opp => {
      const scoring = scoreOpportunity(opp, userInput);
      return {
        ...opp,
        score: scoring.totalScore,
        maxScore: scoring.maxScore,
        scorePercent: Math.round((scoring.totalScore / scoring.maxScore) * 100),
        reasons: scoring.reasons,
        debug: { components: scoring.components }
      };
    })
    .sort((a, b) => b.score - a.score);
}

module.exports = { scoreOpportunity, rankOpportunities };
