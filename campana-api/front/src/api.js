const API_BASE = "http://localhost:3000";

async function parseJson(res) {
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = { raw: text }; }
  if (!res.ok) {
    const err = new Error(data?.error || "Request failed");
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function createCampaign({ name, rate_limit_per_minute }) {
  const res = await fetch(`${API_BASE}/campaigns`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, rate_limit_per_minute }),
  });
  return parseJson(res);
}

export async function listCampaigns() {
  const res = await fetch(`${API_BASE}/campaigns`);
  return parseJson(res);
}

export async function addContacts(campaignId, contacts) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/contacts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contacts }),
  });
  return parseJson(res);
}

export async function startCampaign(campaignId) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/start`, { method: "POST" });
  return parseJson(res);
}

export async function pauseCampaign(campaignId) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/pause`, { method: "POST" });
  return parseJson(res);
}

export async function resumeCampaign(campaignId) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/resume`, { method: "POST" });
  return parseJson(res);
}

export async function getProgress(campaignId) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/progress`);
  return parseJson(res);
}

export async function getCampaignContacts(campaignId) {
  const res = await fetch(`${API_BASE}/campaigns/${campaignId}/contacts`);
  return parseJson(res);
}