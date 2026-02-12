const { Router } = require('express');
const staticCatalog = require('../data/static_catalog.json');

const router = Router();

/**
 * POST /api/draft
 * Generate a 1-page Antragsskizze (Markdown) from opportunity + user project data.
 * Uses template-fill + heuristics (no LLM).
 */
router.post('/', (req, res) => {
  try {
    const { opportunityId, userProjectData = {} } = req.body;

    if (!opportunityId) {
      return res.status(400).json({ error: 'opportunityId ist erforderlich.' });
    }

    const {
      projectTitle = 'Mein Förderprojekt',
      projectDescription = '',
      orgName = 'Meine Organisation',
      orgType = 'KMU',
      goals = [],
      budget = 0,
      durationMonths = 12,
      teamSize = 3
    } = userProjectData;

    // Find opportunity in static catalog (or use provided data)
    const opp = staticCatalog.find(o => o.id === opportunityId) || {
      id: opportunityId,
      title: 'Förderprogramm',
      funder: 'Fördergeber',
      description: ''
    };

    const budgetNum = Number(budget) || 100000;
    const dur = Number(durationMonths) || 12;
    const wpCount = Math.max(2, Math.ceil(dur / 4));

    // Generate work packages
    const workPackages = [];
    for (let i = 1; i <= wpCount; i++) {
      const startMonth = Math.floor((i - 1) * (dur / wpCount)) + 1;
      const endMonth = Math.floor(i * (dur / wpCount));
      let label;
      if (i === 1) label = 'Analyse & Konzeption';
      else if (i === wpCount) label = 'Evaluation & Dokumentation';
      else if (i === 2) label = 'Entwicklung & Umsetzung';
      else label = `Umsetzungsphase ${i - 1}`;

      workPackages.push({
        number: i,
        title: label,
        startMonth,
        endMonth,
        budgetShare: Math.round(budgetNum / wpCount)
      });
    }

    // Budget breakdown
    const personnel = Math.round(budgetNum * 0.6);
    const material = Math.round(budgetNum * 0.2);
    const external = Math.round(budgetNum * 0.15);
    const travel = Math.round(budgetNum * 0.05);

    // Generate Markdown
    const md = `# Antragsskizze: ${escapeMarkdown(projectTitle)}

**Förderprogramm:** ${escapeMarkdown(opp.title)}
**Fördergeber:** ${escapeMarkdown(opp.funder || 'k.A.')}
**Antragsteller:** ${escapeMarkdown(orgName)} (${escapeMarkdown(orgType)})
**Laufzeit:** ${dur} Monate | **Budget:** ${budgetNum.toLocaleString('de-DE')} EUR

---

## 1. Zusammenfassung

${escapeMarkdown(projectDescription || `Das Projekt "${projectTitle}" zielt darauf ab, im Rahmen des Förderprogramms "${opp.title}" innovative Lösungen zu entwickeln und umzusetzen. ${orgName} plant die Durchführung über ${dur} Monate mit einem Gesamtbudget von ${budgetNum.toLocaleString('de-DE')} EUR.`)}

## 2. Ausgangslage & Bedarf

- Beschreibung des aktuellen Stands und identifizierter Herausforderungen
- Markt-/Bedarfsanalyse im relevanten Themenfeld
- Begründung, warum eine Förderung notwendig ist

## 3. Ziele & KPIs

${goals.length > 0
  ? goals.map((g, i) => `${i + 1}. ${escapeMarkdown(g)}`).join('\n')
  : `1. Entwicklung und Validierung des Lösungsansatzes
2. Erreichung der technischen Machbarkeit (Prototyp/MVP)
3. Vorbereitung der Markteinführung / Skalierung`}

**Messbare Indikatoren:**
| KPI | Zielwert | Zeitpunkt |
|-----|----------|-----------|
| Meilenstein 1 | Konzept fertig | Monat ${Math.ceil(dur * 0.25)} |
| Meilenstein 2 | Prototyp/MVP | Monat ${Math.ceil(dur * 0.6)} |
| Meilenstein 3 | Pilottest abgeschlossen | Monat ${Math.ceil(dur * 0.85)} |

## 4. Arbeitspakete & Zeitplan

| AP | Titel | Zeitraum | Budget (EUR) |
|----|-------|----------|-------------|
${workPackages.map(wp =>
  `| AP${wp.number} | ${wp.title} | M${wp.startMonth}–M${wp.endMonth} | ${wp.budgetShare.toLocaleString('de-DE')} |`
).join('\n')}

## 5. Budgetplanung

| Kostenart | Betrag (EUR) | Anteil |
|-----------|-------------|--------|
| Personal (${teamSize} Personen) | ${personnel.toLocaleString('de-DE')} | 60 % |
| Sachmittel / Material | ${material.toLocaleString('de-DE')} | 20 % |
| Fremdleistungen | ${external.toLocaleString('de-DE')} | 15 % |
| Reisekosten | ${travel.toLocaleString('de-DE')} | 5 % |
| **Gesamt** | **${budgetNum.toLocaleString('de-DE')}** | **100 %** |

## 6. Risiken & Gegenmaßnahmen

| Risiko | Wahrscheinlichkeit | Gegenmaßnahme |
|--------|-------------------|---------------|
| Technische Machbarkeit | Mittel | Frühzeitige Prototypenentwicklung |
| Zeitverzögerung | Mittel | Pufferzeiten in Arbeitspaketen |
| Personalverfügbarkeit | Gering | Backup-Ressourcen identifizieren |

## 7. Passung zum Förderprogramm

Das Vorhaben passt zum Programm **${escapeMarkdown(opp.title)}**, weil:
- ${opp.description ? escapeMarkdown(opp.description.slice(0, 200)) : 'Die Projektziele mit den Förderzielen übereinstimmen'}
- Die Organisation als ${escapeMarkdown(orgType)} zur Zielgruppe gehört
- Budget und Laufzeit im Förderrahmen liegen

---

*Diese Skizze wurde automatisch generiert und dient als Ausgangspunkt. Bitte passen Sie alle Inhalte an Ihr konkretes Vorhaben an. Keine Rechts- oder Förderberatung.*
`;

    // Structured JSON for programmatic use
    const structuredJson = {
      projectTitle,
      opportunity: { id: opp.id, title: opp.title, funder: opp.funder },
      applicant: { name: orgName, type: orgType },
      duration: dur,
      totalBudget: budgetNum,
      workPackages,
      budgetBreakdown: { personnel, material, external, travel },
      goals: goals.length > 0 ? goals : ['Lösungsentwicklung', 'Prototyp/MVP', 'Markteinführung']
    };

    res.json({ markdownDraft: md, structuredJson });
  } catch (err) {
    console.error('[draft] Error:', err);
    res.status(500).json({ error: 'Skizze konnte nicht generiert werden.', details: err.message });
  }
});

/** Escape special Markdown characters in user input to prevent injection. */
function escapeMarkdown(text) {
  if (!text) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

module.exports = router;
