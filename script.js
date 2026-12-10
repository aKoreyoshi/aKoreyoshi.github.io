// =========================================================================
// QUICK PROFILE CONFIG — Update these 4 lines before pushing to GitHub Pages
// =========================================================================
const STUDIO_CONFIG = {
  brandName: "Koreyoshi",
  fiverrUrl: "https://www.fiverr.com/",          // Replace with your Fiverr profile URL once created
  githubUrl: "https://github.com/aKoreyoshi/",
  contactEmail: "koreyoshiccm@163.com",
};

// Apply profile config
document.getElementById("brand-name").textContent = STUDIO_CONFIG.brandName;
document.getElementById("link-fiverr").href = STUDIO_CONFIG.fiverrUrl;
document.getElementById("link-github").href = STUDIO_CONFIG.githubUrl;
document.getElementById("link-email").href = `mailto:${STUDIO_CONFIG.contactEmail}`;
document.getElementById("footer-copy").innerHTML =
  `&copy; ${new Date().getFullYear()} ${STUDIO_CONFIG.brandName} &middot; Built with clean HTML/CSS/JS`;

// =========================================================================
// LIVE CLIENT-SIDE MINI-TOOL: Lead CSV Cleaner & n8n Webhook Payload Builder
// =========================================================================
const SAMPLE_CSV = `name,email,company,notes
  jane doe , JANE@ACME-LOGISTICS.IO , acme logistics , Need n8n workflow to sync Shopify + HubSpot ASAP
Mike Chen,mike.chen@gmail.com,Solo Agency,Looking for quick script to merge weekly CSVs
Jane Doe,jane@acme-logistics.io,Acme Logistics,Duplicate submission from second landing page
Sarah Connor,not-an-email,Skynet Labs,Broken email format
  alex rivera , alex@brightscale.co , BrightScale Media , Budget $500 - need AI lead scoring + Slack alert
Tom Wu,tom@yahoo.com,,Just exploring options
  EMILY PARK, emily@northstarhealth.com, Northstar Clinic, Urgent: Cursor MVP webhook failing in production`;

const FREE_DOMAINS = new Set([
  "gmail.com", "yahoo.com", "hotmail.com", "outlook.com", "icloud.com", "qq.com", "163.com"
]);
const URGENT_KEYWORDS = ["asap", "urgent", "budget", "n8n", "hubspot", "shopify", "production", "api", "webhook"];

const csvInput = document.getElementById("csv-input");
const tbody = document.querySelector("#result-table tbody");
const jsonOutput = document.getElementById("json-output");
const btnDownloadCsv = document.getElementById("btn-download-csv");
const btnCopyJson = document.getElementById("btn-copy-json");

let latestCleanRows = [];
let latestPayloadJson = "";

function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && line[i + 1] === '"') {
      current += '"';
      i++;
    } else if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function toTitleCase(str) {
  return str
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function scoreLead(email, company, notes) {
  let score = 40;
  const domain = email.split("@")[1] || "";
  if (domain && !FREE_DOMAINS.has(domain)) score += 25;
  if (company && company.length >= 2) score += 10;
  const lowerNotes = (notes || "").toLowerCase();
  let hits = 0;
  for (const kw of URGENT_KEYWORDS) {
    if (lowerNotes.includes(kw)) hits++;
  }
  score += Math.min(hits * 10, 25);
  return Math.min(score, 100);
}

function cleanAndScoreCsv() {
  const raw = csvInput.value.trim();
  if (!raw) return;

  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return;

  // Detect optional header row
  const firstCols = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCols.includes("email") || firstCols.includes("name");
  const dataLines = hasHeader ? lines.slice(1) : lines;

  const seenEmails = new Set();
  let duplicates = 0;
  let invalid = 0;
  const cleaned = [];

  for (const line of dataLines) {
    const cols = parseCsvLine(line);
    const name = toTitleCase(cols[0] || "Unknown");
    const email = (cols[1] || "").trim().toLowerCase();
    const company = cols[2] ? toTitleCase(cols[2]) : "—";
    const notes = cols.slice(3).join(", ").trim();

    if (!isValidEmail(email)) {
      invalid++;
      continue;
    }
    if (seenEmails.has(email)) {
      duplicates++;
      continue;
    }
    seenEmails.add(email);

    const score = scoreLead(email, company === "—" ? "" : company, notes);
    const priority = score >= 75 ? "HIGH" : score >= 55 ? "MEDIUM" : "LOW";
    const domain = email.split("@")[1];

    cleaned.push({
      name,
      email,
      domain,
      is_business_email: !FREE_DOMAINS.has(domain),
      company,
      priority,
      score,
      notes,
    });
  }

  cleaned.sort((a, b) => b.score - a.score);
  latestCleanRows = cleaned;

  // Update stats
  document.getElementById("stat-total").textContent = dataLines.length;
  document.getElementById("stat-valid").textContent = cleaned.length;
  document.getElementById("stat-dupes").textContent = duplicates;
  document.getElementById("stat-invalid").textContent = invalid;

  // Render table
  tbody.innerHTML = "";
  if (cleaned.length === 0) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">No valid leads found. Check email column format.</td></tr>`;
  } else {
    for (const row of cleaned) {
      const tr = document.createElement("tr");
      const pillClass = row.priority === "HIGH" ? "pill-high" : row.priority === "MEDIUM" ? "pill-med" : "pill-low";
      tr.innerHTML = `
        <td>${escapeHtml(row.name)}</td>
        <td><code>${escapeHtml(row.email)}</code></td>
        <td>${escapeHtml(row.company)}</td>
        <td><span class="${pillClass}">${row.priority}</span></td>
        <td><strong>${row.score}</strong></td>
      `;
      tbody.appendChild(tr);
    }
  }

  // Build n8n Webhook JSON Payload
  const payload = {
    source: "autoflow_csv_cleaner",
    processed_at: new Date().toISOString(),
    summary: {
      raw_rows: dataLines.length,
      valid_unique: cleaned.length,
      duplicates_removed: duplicates,
      invalid_skipped: invalid,
    },
    leads: cleaned,
  };
  latestPayloadJson = JSON.stringify(payload, null, 2);
  jsonOutput.textContent = latestPayloadJson;

  btnDownloadCsv.disabled = cleaned.length === 0;
  btnCopyJson.disabled = cleaned.length === 0;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function downloadCsv() {
  if (!latestCleanRows.length) return;
  const header = ["name", "email", "company", "domain", "is_business_email", "priority", "score", "notes"];
  const csvLines = [header.join(",")];
  for (const r of latestCleanRows) {
    const vals = header.map((k) => `"${String(r[k] ?? "").replaceAll('"', '""')}"`);
    csvLines.push(vals.join(","));
  }
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "cleaned_scored_leads.csv";
  a.click();
  URL.revokeObjectURL(url);
}

// Button & tab listeners
document.getElementById("btn-load-sample").addEventListener("click", () => {
  csvInput.value = SAMPLE_CSV;
  cleanAndScoreCsv();
});

document.getElementById("btn-clear").addEventListener("click", () => {
  csvInput.value = "";
  latestCleanRows = [];
  latestPayloadJson = "";
  ["stat-total", "stat-valid", "stat-dupes", "stat-invalid"].forEach((id) => {
    document.getElementById(id).textContent = "0";
  });
  tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">Cleared. Paste CSV data or load sample data to begin.</td></tr>`;
  jsonOutput.textContent = "// Clean leads first to generate an n8n-ready webhook JSON payload.";
  btnDownloadCsv.disabled = true;
  btnCopyJson.disabled = true;
});

document.getElementById("btn-run-clean").addEventListener("click", cleanAndScoreCsv);
btnDownloadCsv.addEventListener("click", downloadCsv);

btnCopyJson.addEventListener("click", async () => {
  if (!latestPayloadJson) return;
  try {
    await navigator.clipboard.writeText(latestPayloadJson);
    const orig = btnCopyJson.textContent;
    btnCopyJson.textContent = "Copied!";
    setTimeout(() => (btnCopyJson.textContent = orig), 1500);
  } catch {
    alert("Copy failed — switch to the n8n JSON tab and copy manually.");
  }
});

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const target = btn.dataset.tab;
    document.getElementById("tab-table").classList.toggle("hidden", target !== "table");
    document.getElementById("tab-json").classList.toggle("hidden", target !== "json");
  });
});
