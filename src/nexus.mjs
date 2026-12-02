const BASE = "https://nexuspag.com";

function envKeys() {
  return {
    publicKey: process.env.NEXUS_PUBLIC_KEY || "",
    secretKey: process.env.NEXUS_SECRET_KEY || "",
  };
}

let resolveKeys = envKeys;

export function useNexusKeys(fn) {
  resolveKeys = typeof fn === "function" ? fn : envKeys;
}

export function nexusApiKey() {
  const keys = resolveKeys() || {};
  return String(keys.secretKey || keys.publicKey || "").trim();
}

export function nexusConfigured() {
  return Boolean(nexusApiKey());
}

async function readJson(response) {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    return {};
  }
}

function nexusMessage(body, status) {
  if (status === 401) return "A Nexus recusou a chave da API.";
  if (status === 404) return "A Nexus não encontrou essa cobrança.";
  const message = body?.message || body?.error?.message || (typeof body?.error === "string" ? body.error : "");
  return String(message || "A Nexus recusou a cobrança.").slice(0, 180);
}

function headers() {
  return {
    accept: "application/json",
    "content-type": "application/json",
    "user-agent": "HotLuna/1.0",
    "x-api-key": nexusApiKey(),
  };
}

export async function createNexusCharge(input) {
  const response = await fetch(`${BASE}/api/pix/create`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || body.success === false) {
    const error = new Error(nexusMessage(body, response.status));
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function findNexusCharge(id) {
  const response = await fetch(`${BASE}/api/pix/${encodeURIComponent(id)}`, {
    method: "GET",
    headers: headers(),
  });
  const body = await readJson(response);
  if (!response.ok) {
    const error = new Error(nexusMessage(body, response.status));
    error.status = response.status;
    throw error;
  }
  return body;
}
