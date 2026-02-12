/* Förderfinder Frontend – Vanilla JS */
(function () {
  'use strict';

  // --- DOM refs ---
  const searchForm = document.getElementById('searchForm');
  const searchBtn = document.getElementById('searchBtn');
  const resultsSection = document.getElementById('resultsSection');
  const resultsList = document.getElementById('resultsList');
  const resultCount = document.getElementById('resultCount');
  const debugInfo = document.getElementById('debugInfo');
  const debugToggle = document.getElementById('debugToggle');
  const detailPanel = document.getElementById('detailPanel');
  const detailTitle = document.getElementById('detailTitle');
  const detailDescription = document.getElementById('detailDescription');
  const detailMeta = document.getElementById('detailMeta');
  const generateDraftBtn = document.getElementById('generateDraftBtn');
  const backToResults = document.getElementById('backToResults');
  const draftSection = document.getElementById('draftSection');
  const draftOutput = document.getElementById('draftOutput');
  const copyDraft = document.getElementById('copyDraft');
  const downloadDraft = document.getElementById('downloadDraft');

  let currentResults = [];
  let selectedOpportunity = null;
  let lastDraftMarkdown = '';
  let lastDebug = null;

  // --- Helpers ---
  function esc(str) {
    if (!str) return '';
    const d = document.createElement('div');
    d.textContent = String(str);
    return d.innerHTML;
  }

  function show(el) { el.classList.remove('hidden'); }
  function hide(el) { el.classList.add('hidden'); }

  function scoreClass(pct) {
    if (pct >= 65) return 'high';
    if (pct >= 40) return 'medium';
    return 'low';
  }

  // --- Search ---
  searchForm.addEventListener('submit', async function (e) {
    e.preventDefault();

    const keywordsRaw = document.getElementById('keywords').value;
    const keywords = keywordsRaw
      ? keywordsRaw.split(',').map(function (k) { return k.trim(); }).filter(Boolean)
      : [];

    const body = {
      orgType: document.getElementById('orgType').value || undefined,
      geography: document.getElementById('state').value ? 'bundesland' : 'deutschlandweit',
      state: document.getElementById('state').value || undefined,
      domain: document.getElementById('domain').value || undefined,
      keywords: keywords,
      budget: document.getElementById('budget').value ? Number(document.getElementById('budget').value) : undefined,
      durationMonths: document.getElementById('durationMonths').value ? Number(document.getElementById('durationMonths').value) : undefined,
      trl: document.getElementById('trl').value ? Number(document.getElementById('trl').value) : undefined
    };

    searchBtn.disabled = true;
    searchBtn.innerHTML = '<span class="spinner"></span> Suche läuft...';
    hide(detailPanel);
    hide(draftSection);

    try {
      var res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);

      var data = await res.json();
      currentResults = data.opportunities || [];
      lastDebug = data.debug || null;

      renderResults();
    } catch (err) {
      resultsList.innerHTML = '<p style="color:#dc2626;">Fehler bei der Suche: ' + esc(err.message) + '</p>';
      show(resultsSection);
    } finally {
      searchBtn.disabled = false;
      searchBtn.textContent = 'Förderprogramme suchen';
    }
  });

  function renderResults() {
    resultCount.textContent = '(' + currentResults.length + ' Treffer)';
    show(resultsSection);
    show(debugToggle);

    if (currentResults.length === 0) {
      resultsList.innerHTML = '<p style="color:#6b7280;">Keine passenden Förderprogramme gefunden. Versuchen Sie andere Suchkriterien.</p>';
      return;
    }

    var html = '';
    for (var i = 0; i < currentResults.length; i++) {
      var opp = currentResults[i];
      html += renderResultCard(opp, i);
    }
    resultsList.innerHTML = html;

    // Attach click handlers
    var cards = resultsList.querySelectorAll('.result-card');
    for (var j = 0; j < cards.length; j++) {
      cards[j].addEventListener('click', handleCardClick);
    }

    var toggles = resultsList.querySelectorAll('.debug-toggle');
    for (var k = 0; k < toggles.length; k++) {
      toggles[k].addEventListener('click', handleDebugToggle);
    }
  }

  function renderResultCard(opp, idx) {
    var cls = scoreClass(opp.scorePercent);
    var reasons = (opp.reasons || []);

    var reasonsHtml = '<ul>';
    for (var r = 0; r < reasons.length; r++) {
      reasonsHtml += '<li>' + esc(reasons[r]) + '</li>';
    }
    reasonsHtml += '</ul>';

    var tags = '';
    if (opp.domains) {
      for (var d = 0; d < opp.domains.length; d++) {
        tags += '<span class="tag">' + esc(opp.domains[d]) + '</span>';
      }
    }
    if (opp.source) {
      tags += '<span class="tag">' + esc(opp.source) + '</span>';
    }

    return '<div class="result-card" data-idx="' + idx + '">' +
      '<div class="result-header">' +
        '<span class="result-title">' + esc(opp.title) + '</span>' +
        '<span class="result-score ' + cls + '">' + opp.scorePercent + '%</span>' +
      '</div>' +
      '<div class="result-meta">' +
        (opp.funder ? '<span>' + esc(opp.funder) + '</span>' : '') +
        (opp.budget ? '<span>' + esc(opp.budget) + '</span>' : '') +
        (opp.duration ? '<span>' + esc(opp.duration) + '</span>' : '') +
      '</div>' +
      (tags ? '<div style="margin-top:6px;">' + tags + '</div>' : '') +
      '<span class="debug-toggle" data-idx="' + idx + '">Warum dieser Score?</span>' +
      '<div class="result-reasons" id="reasons-' + idx + '">' + reasonsHtml + '</div>' +
    '</div>';
  }

  function handleCardClick(e) {
    // Don't navigate if clicking the debug toggle
    if (e.target.classList.contains('debug-toggle')) return;
    var idx = parseInt(this.getAttribute('data-idx'), 10);
    showDetail(currentResults[idx]);
  }

  function handleDebugToggle(e) {
    e.stopPropagation();
    var idx = this.getAttribute('data-idx');
    var panel = document.getElementById('reasons-' + idx);
    if (panel) panel.classList.toggle('open');
  }

  // Debug info toggle
  debugToggle.addEventListener('click', function () {
    if (!lastDebug) return;
    debugInfo.textContent = JSON.stringify(lastDebug, null, 2);
    debugInfo.classList.toggle('hidden');
  });

  // --- Detail view ---
  function showDetail(opp) {
    selectedOpportunity = opp;
    detailTitle.textContent = opp.title;
    detailDescription.textContent = opp.description || '';

    var meta = '';
    if (opp.funder) meta += '<strong>Fördergeber:</strong> ' + esc(opp.funder) + '<br>';
    if (opp.budget) meta += '<strong>Budget:</strong> ' + esc(opp.budget) + '<br>';
    if (opp.duration) meta += '<strong>Laufzeit:</strong> ' + esc(opp.duration) + '<br>';
    if (opp.url) meta += '<strong>Link:</strong> <a href="' + esc(opp.url) + '" target="_blank" rel="noopener">' + esc(opp.url) + '</a><br>';
    if (opp.scorePercent != null) meta += '<strong>Score:</strong> ' + opp.scorePercent + '%<br>';
    detailMeta.innerHTML = meta;

    // Pre-fill draft form with search data
    var orgType = document.getElementById('orgType').value;
    var budget = document.getElementById('budget').value;
    var dur = document.getElementById('durationMonths').value;
    if (budget) document.getElementById('draftProjectTitle').value = '';
    if (!document.getElementById('draftOrgName').value && orgType) {
      document.getElementById('draftOrgName').value = '';
    }

    hide(draftSection);
    show(detailPanel);
    hide(resultsSection);
    detailPanel.scrollIntoView({ behavior: 'smooth' });
  }

  backToResults.addEventListener('click', function () {
    hide(detailPanel);
    show(resultsSection);
  });

  // --- Draft generation ---
  generateDraftBtn.addEventListener('click', async function () {
    if (!selectedOpportunity) return;

    var body = {
      opportunityId: selectedOpportunity.id,
      userProjectData: {
        projectTitle: document.getElementById('draftProjectTitle').value || 'Mein Förderprojekt',
        projectDescription: document.getElementById('draftDescription').value || '',
        orgName: document.getElementById('draftOrgName').value || 'Meine Organisation',
        orgType: document.getElementById('orgType').value || 'KMU',
        budget: document.getElementById('budget').value || 100000,
        durationMonths: document.getElementById('durationMonths').value || 12,
        teamSize: parseInt(document.getElementById('draftTeamSize').value, 10) || 3,
        goals: []
      }
    };

    generateDraftBtn.disabled = true;
    generateDraftBtn.innerHTML = '<span class="spinner"></span> Generiere...';

    try {
      var res = await fetch('/api/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);

      var data = await res.json();
      lastDraftMarkdown = data.markdownDraft || '';
      draftOutput.textContent = lastDraftMarkdown;
      show(draftSection);
      draftSection.scrollIntoView({ behavior: 'smooth' });
    } catch (err) {
      draftOutput.textContent = 'Fehler: ' + err.message;
      show(draftSection);
    } finally {
      generateDraftBtn.disabled = false;
      generateDraftBtn.textContent = 'Skizze generieren';
    }
  });

  // Copy draft
  copyDraft.addEventListener('click', function () {
    if (!lastDraftMarkdown) return;
    navigator.clipboard.writeText(lastDraftMarkdown).then(function () {
      copyDraft.textContent = 'Kopiert!';
      setTimeout(function () { copyDraft.textContent = 'In Zwischenablage kopieren'; }, 2000);
    });
  });

  // Download draft as .md
  downloadDraft.addEventListener('click', function () {
    if (!lastDraftMarkdown) return;
    var blob = new Blob([lastDraftMarkdown], { type: 'text/markdown' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'antragsskizze.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

})();
