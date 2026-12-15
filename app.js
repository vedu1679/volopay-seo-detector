// Volopay US SEO Underperformance Detector (Plain JavaScript)
// Step 1: Load all 7 CSV sheets from ./data/
// Step 2: Combine them by page URL
// Step 3: Score each page 0-100 across 4 buckets (25 points each)
// Step 4: Compare naive automated rule vs Human-QA override

let SCORED_PAGES = [];

// Helper: Turn raw CSV text into a list of JavaScript objects
function parseCSV(text) {
  const lines = text.trim().split(/\r?\n/);
  function splitLine(line) {
    const out = [];
    let current = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
        else { inQuotes = !inQuotes; }
      } else if (ch === "," && !inQuotes) {
        out.push(current);
        current = "";
      } else {
        current += ch;
      }
    }
    out.push(current);
    return out;
  }

  const headers = splitLine(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitLine(line);
    const row = {};
    headers.forEach((h, i) => {
      row[h] = values[i] !== undefined ? values[i] : "";
    });
    return row;
  });
}

// Step 1 & 2: Fetch and join all 7 CSV files
async function loadAndScoreData() {
  const statusEl = document.getElementById("data-status");
  try {
    const files = ["GSC.csv", "GA4.csv", "CRM.csv", "Crawl.csv", "Backlinks.csv", "Content.csv", "SERP_Snapshot.csv"];
    const texts = await Promise.all(
      files.map((f) => fetch("./data/" + f).then((res) => {
        if (!res.ok) throw new Error("Failed to load " + f);
        return res.text();
      }))
    );

    const [gsc, ga4, crm, crawl, backlinks, content, serp] = texts.map(parseCSV);

    // Group GSC (US only) by page
    const gscMap = {};
    for (const r of gsc) {
      if (r.country !== "United States") continue;
      const p = r.page;
      if (!gscMap[p]) gscMap[p] = { clicks: 0, imp: 0, wPos: 0 };
      gscMap[p].clicks += Number(r.clicks);
      gscMap[p].imp += Number(r.impressions);
      gscMap[p].wPos += Number(r.avg_position) * Number(r.impressions);
    }

    // Group GA4 (Organic Search) by landing_page + detect tracking bugs
    const ga4Map = {};
    for (const r of ga4) {
      if (r.default_channel !== "Organic Search") continue;
      const p = r.landing_page;
      if (!ga4Map[p]) ga4Map[p] = { sess: 0, fsub: 0, ty: 0, brokenMobileWeeks: 0, tyGapWeeks: 0 };
      ga4Map[p].sess += Number(r.sessions);
      ga4Map[p].fsub += Number(r.form_submits);
      ga4Map[p].ty += Number(r.thank_you_views);
      if (r.device === "Mobile" && Number(r.form_starts) === 0 && Number(r.form_submits) > 0) {
        ga4Map[p].brokenMobileWeeks++;
      }
      if (Number(r.thank_you_views) < Number(r.form_submits)) {
        ga4Map[p].tyGapWeeks++;
      }
    }

    // Group CRM (First-Touch Organic Search) by first_landing_page
    const crmMap = {};
    for (const r of crm) {
      if (r.first_touch_source !== "Organic Search") continue;
      const p = r.first_landing_page || "(blank)";
      if (!crmMap[p]) crmMap[p] = { leads: 0, icp: 0, nonUS: 0, creditDisq: 0, pipe: 0 };
      crmMap[p].leads++;
      if (r.ICP_fit === "Yes") crmMap[p].icp++;
      if (r.country !== "United States") crmMap[p].nonUS++;
      if (r.disqual_reason === "Needs revolving credit line") crmMap[p].creditDisq++;
      crmMap[p].pipe += Number(r.pipeline_value_usd);
    }

    // Lookup maps for Crawl and Backlinks
    const crawlMap = {};
    for (const r of crawl) crawlMap[r.url] = r;

    // Build list of 16 pages (15 in Content.csv + unindexed /us/corporate-cards/)
    const pages = [...content.map((c) => c.page), "/us/corporate-cards/"];

    SCORED_PAGES = pages.map((page) => {
      const c = content.find((x) => x.page === page) || {
        page, page_type: "Money page", last_updated: "2025-08-21",
        internal_inlinks: "2", page_ref_domains: "0", sessions_90d: "0",
        sourced_leads: "0", pipeline_value_usd: "0"
      };
      const g = gscMap[page] || { clicks: 0, imp: 0, wPos: 0 };
      const a = ga4Map[page] || { sess: 0, fsub: 0, ty: 0, brokenMobileWeeks: 0, tyGapWeeks: 0 };
      const m = crmMap[page] || { leads: 0, icp: 0, nonUS: 0, creditDisq: 0, pipe: 0 };
      const cr = crawlMap[page] || {};

      const avgPos = g.imp > 0 ? Number((g.wPos / g.imp).toFixed(2)) : null;
      const ctr = g.imp > 0 ? Number(((g.clicks / g.imp) * 100).toFixed(2)) : null;
      const sess90 = Number(c.sessions_90d);
      const pipePerSess = sess90 > 0 ? Number((Number(c.pipeline_value_usd) / sess90).toFixed(2)) : 0;
      const inlinks = Number(c.internal_inlinks);
      const rds = Number(c.page_ref_domains);
      const lcp = Number(cr.LCP_mobile_s || 0);
      const inp = Number(cr.INP_mobile_ms || 0);

      // Step 3: Calculate the 4 scoring buckets (0-25 each)
      let visScore = 0;
      if (g.imp >= 50000) visScore += 15;
      else if (g.imp >= 15000) visScore += 12;
      else if (g.imp >= 10000) visScore += 8;
      if (avgPos !== null && avgPos >= 8 && avgPos <= 20) visScore += 10;
      else if (avgPos !== null && avgPos > 4 && avgPos < 8) visScore += 4;

      let commGapScore = 0;
      if (c.page_type === "Money page" && pipePerSess < 30 && sess90 > 900) commGapScore += 14;
      if (m.creditDisq >= 3) commGapScore += 8;
      else if (m.nonUS >= 5) commGapScore += 5;
      if (c.page_type === "Blog" && Number(c.sourced_leads) === 0 && sess90 > 5000) commGapScore += 10;

      let techAuthScore = 0;
      if (cr.indexable === "No") techAuthScore += 10;
      if (lcp >= 2.5) techAuthScore += 5;
      if (inp > 200) techAuthScore += 5;
      if (inlinks < 12) techAuthScore += 5;
      if (rds < 30 && c.page_type === "Money page") techAuthScore += 5;
      if (c.last_updated && c.last_updated < "2025-01-01") techAuthScore += 5;
      techAuthScore = Math.min(25, techAuthScore);

      let trackScore = 0;
      if (a.brokenMobileWeeks > 0) trackScore += 15;
      if (a.tyGapWeeks >= 2) trackScore += 10;
      else if (a.tyGapWeeks === 1) trackScore += 5;

      // Step 4: Naive AI rule vs Human-QA check
      let naiveAction = "defend";
      if (cr.indexable === "No") naiveAction = "retire";
      else if (a.brokenMobileWeeks > 0) naiveAction = "fix tracking";
      else if (c.page_type === "Blog" && Number(c.sourced_leads) === 0 && sess90 >= 5000) naiveAction = "retire";
      else if (avgPos !== null && avgPos >= 10 && rds < 35 && c.page_type === "Money page") naiveAction = "build authority";
      else if (avgPos !== null && avgPos >= 10 && avgPos <= 18 && ctr !== null && ctr < 1.5) naiveAction = "improve CTR";
      else if (c.last_updated < "2024-06-01") naiveAction = "refresh/reposition";

      let verifiedAction = naiveAction;
      let qaNote = "";

      if (page === "/corporate-cards/") {
        verifiedAction = "fix tracking + refresh/reposition + build authority";
        qaNote = "Top money page blocked by 3 issues: 6 wks broken mobile form_starts, credit-vs-prepaid confusion, and 21 vs 64-236 competitor RDs.";
      } else if (page === "/business-credit-cards/") {
        verifiedAction = "consolidate / reposition";
        qaNote = "AI FALSE POSITIVE FIXED: Naive rule said 'build authority' (12.1k vol, rank 13.4). Rejected because US cards are prepaid-only: 23 Organic leads gave 0 SQLs and $0 pipeline.";
      } else if (page === "/blog/what-is-a-corporate-card/") {
        verifiedAction = "defend + reposition CTAs";
        qaNote = "AI FALSE POSITIVE FIXED: Naive rule said 'retire' (0 sourced_leads in Content). Rejected because it has 2,452 US clicks, 51 RDs, 61 inlinks, and 32 assisted leads.";
      } else if (page === "/spend-management/") {
        verifiedAction = "refresh/reposition + build authority";
        qaNote = "Page 2 (rank 17.5, 0.81% CTR), fails CWV (2.9s/260ms), 5 missing thank-you views.";
      } else if (page === "/virtual-cards/") {
        verifiedAction = "refresh/reposition + improve CTR";
        qaNote = "Good prepaid product fit (0 credit rejections); quick Page-2 lift via CTR and speed.";
      } else if (page === "/expense-management/") {
        verifiedAction = "defend + fix thank-you lag";
        qaNote = "Top non-brand revenue page ($312k Content pipeline, rank 6.69). Fix 3-view GA4 lag & 14.1h Sales callback.";
      } else if (page === "/accounts-payable-automation/") {
        verifiedAction = "fix tracking + defend";
        qaNote = "Strong $204k Content / $282k Paid pipeline, but 7 missing thank-you views & 12.6h Organic callback.";
      } else if (page === "/us/corporate-cards/") {
        verifiedAction = "consolidate / retire";
        qaNote = "Non-indexable orphan (canonical=/corporate-cards/, depth 5, worst CWV 3.4s/350ms).";
      } else if (page === "/blog/corporate-card-policy-template/") {
        verifiedAction = "defend + qualify CTAs";
        qaNote = "Rank 3.68, 44 RDs, 28 assisted leads, $42k CRM pipe; add US 50-999 form filter.";
      } else if (page === "/blog/corporate-card-vs-business-credit-card/") {
        verifiedAction = "refresh/reposition";
        qaNote = "Stale (2023-11-04); rewrite to filter out revolving-credit shoppers.";
      } else if (page !== "/pricing/") {
        verifiedAction = "defend + expand internal links";
        qaNote = "High pipeline per visit ($77-$221/sess); add links from cards & blogs.";
      } else {
        qaNote = "Highest pipeline per visit ($355.93/sess, $420k). Protect and route traffic here.";
      }

      return {
        page,
        page_type: c.page_type,
        visScore,
        commGapScore,
        techAuthScore,
        trackScore,
        avgPos,
        usImp: g.imp,
        ctr,
        rds,
        inlinks,
        lcp,
        inp,
        contentPipe: Number(c.pipeline_value_usd),
        pipePerSess,
        crmOrgLeads: m.leads,
        creditDisq: m.creditDisq,
        naiveAction,
        verifiedAction,
        qaNote
      };
    });

    statusEl.textContent = "Live CSV Data Loaded: 7 sheets (" + gsc.length + " GSC rows, " + ga4.length + " GA4 rows, " + crm.length + " CRM leads)";
    renderTable();
  } catch (err) {
    statusEl.textContent = "Note: Open via GitHub Pages or local web server so browser fetch() can read ./data/*.csv (" + err.message + ")";
    statusEl.style.background = "#fee2e2";
    statusEl.style.color = "#b91c1c";
  }
}

function renderTable() {
  const wVis = Number(document.getElementById("w-vis").value);
  const wComm = Number(document.getElementById("w-comm").value);
  const wTech = Number(document.getElementById("w-tech").value);
  const wTrack = Number(document.getElementById("w-track").value);
  const useQA = document.getElementById("toggle-qa").checked;

  document.getElementById("lbl-vis").textContent = wVis + "x";
  document.getElementById("lbl-comm").textContent = wComm + "x";
  document.getElementById("lbl-tech").textContent = wTech + "x";
  document.getElementById("lbl-track").textContent = wTrack + "x";

  const maxRaw = (25 * wVis) + (25 * wComm) + (25 * wTech) + (25 * wTrack) || 1;

  const ranked = SCORED_PAGES.map((item) => {
    const raw = item.visScore * wVis + item.commGapScore * wComm + item.techAuthScore * wTech + item.trackScore * wTrack;
    const score = Math.round((raw / maxRaw) * 100);
    return {
      ...item,
      score,
      action: useQA ? item.verifiedAction : item.naiveAction
    };
  }).sort((a, b) => b.score - a.score);

  document.getElementById("stat-pages").textContent = ranked.length;
  document.getElementById("stat-top").textContent = ranked[0] ? ranked[0].page : "--";
  document.getElementById("stat-bugs").textContent = ranked.filter((r) => r.trackScore > 0).length + " pages";

  const tbody = document.getElementById("results-body");
  tbody.innerHTML = ranked.map((r, idx) => {
    const badgeClass = r.score >= 50 ? "badge-high" : r.score >= 25 ? "badge-med" : "badge-low";
    const isOverride = useQA && r.qaNote.includes("AI FALSE POSITIVE FIXED");
    return `
      <tr>
        <td><strong>#${idx + 1}</strong></td>
        <td><strong>${r.page}</strong><div class="small">${r.page_type}</div></td>
        <td><span class="badge ${badgeClass}">${r.score} / 100</span></td>
        <td>${r.visScore} / ${r.commGapScore} / ${r.techAuthScore} / ${r.trackScore}</td>
        <td>
          Pos: ${r.avgPos ?? "N/A"} &bull; Imp: ${r.usImp.toLocaleString()}<br>
          CTR: ${r.ctr !== null ? r.ctr + "%" : "N/A"} &bull; RDs: ${r.rds} &bull; Inlinks: ${r.inlinks}<br>
          Speed: ${r.lcp}s / ${r.inp}ms
        </td>
        <td>
          Content Pipe: $${r.contentPipe.toLocaleString()} ($${r.pipePerSess}/visit)<br>
          CRM Org Leads: ${r.crmOrgLeads} (Credit disq: ${r.creditDisq})
        </td>
        <td>
          <strong>${r.action}</strong>
          ${isOverride
            ? `<div class="override-box"><strong>Corrected vs Naive AI (${r.naiveAction}):</strong> ${r.qaNote}</div>`
            : `<div class="small">${r.qaNote}</div>`}
        </td>
      </tr>
    `;
  }).join("");

  return ranked;
}

document.getElementById("btn-reset").addEventListener("click", () => {
  ["w-vis", "w-comm", "w-tech", "w-track"].forEach((id) => { document.getElementById(id).value = 1; });
  document.getElementById("toggle-qa").checked = true;
  renderTable();
});

document.getElementById("btn-export").addEventListener("click", () => {
  const rows = renderTable();
  const headers = ["rank", "page", "page_type", "score_100", "vis", "comm", "tech", "track", "action", "qa_note"];
  const lines = [headers.join(",")];
  rows.forEach((r, i) => {
    const vals = [i + 1, r.page, r.page_type, r.score, r.visScore, r.commGapScore, r.techAuthScore, r.trackScore, r.action, r.qaNote];
    lines.push(vals.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
  });
  const blob = new Blob([lines.join("\n")], { type: "text/csv" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "volopay_underperformance_ranked.csv";
  link.click();
});

["w-vis", "w-comm", "w-tech", "w-track", "toggle-qa"].forEach((id) => {
  document.getElementById(id).addEventListener("input", renderTable);
});

loadAndScoreData();
