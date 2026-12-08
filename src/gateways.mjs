import fs from "node:fs";
import path from "node:path";
import { ROUTE_LETTERS } from "./routes.mjs";

function emptySlot() {
  return { publicKey: "", secretKey: "" };
}

function empty() {
  return Object.fromEntries(ROUTE_LETTERS.map((letter) => [letter, emptySlot()]));
}

function slot(which) {
  const letter = String(which || "").toLowerCase();
  return ROUTE_LETTERS.includes(letter) ? letter : "a";
}

function webhookState(value) {
  return {
    enabled: value?.enabled !== false,
    since: String(value?.since || ""),
  };
}

function envPair(which) {
  const letter = slot(which);
  if (letter === "c") {
    return {
      publicKey: process.env.NEXUS_PUBLIC_KEY || "",
      secretKey: process.env.NEXUS_SECRET_KEY || "",
    };
  }
  if (letter === "a") {
    return {
      publicKey: process.env.VIZZION_PUBLIC_KEY || "",
      secretKey: process.env.VIZZION_SECRET_KEY || "",
    };
  }
  const suffix = letter.toUpperCase();
  return {
    publicKey: process.env[`VIZZION_${suffix}_PUBLIC_KEY`] || "",
    secretKey: process.env[`VIZZION_${suffix}_SECRET_KEY`] || "",
  };
}

export function createGateways(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "gateways.json");
  let saved = empty();
  const webhooks = Object.fromEntries(ROUTE_LETTERS.map((letter) => [letter, webhookState()]));
  let quota = { enabled: false, since: "" };
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      for (const which of ROUTE_LETTERS) {
        saved[which] = {
          publicKey: String(parsed?.[which]?.publicKey || ""),
          secretKey: String(parsed?.[which]?.secretKey || ""),
        };
        webhooks[which] = webhookState(parsed?.[`${which}Webhook`]);
      }
      if (parsed?.lulaQuota && typeof parsed.lulaQuota === "object") {
        const since = String(parsed.lulaQuota.since || "");
        const explicitlyOn = parsed.lulaQuota.enabled !== false && since !== "";
        quota = { enabled: explicitlyOn, since: explicitlyOn ? since : "" };
      }
    } catch {
      fs.renameSync(file, `${file}.broken-${Date.now()}`);
    }
  }

  function persist() {
    const body = { lulaQuota: quota };
    for (const which of ROUTE_LETTERS) {
      body[which] = saved[which];
      body[`${which}Webhook`] = webhooks[which];
    }
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(body));
    fs.renameSync(tmp, file);
  }

  function keys(which) {
    const name = slot(which);
    const row = saved[name];
    const env = envPair(name);
    return {
      publicKey: row.publicKey || env.publicKey || "",
      secretKey: row.secretKey || env.secretKey || "",
    };
  }

  function savePair(which, publicKey, secretKey) {
    const name = slot(which);
    if (typeof publicKey === "string") saved[name].publicKey = publicKey.trim();
    if (typeof secretKey === "string" && secretKey.trim()) saved[name].secretKey = secretKey.trim();
    persist();
  }

  function publicInfo(which) {
    const got = keys(which);
    return { publicKey: got.publicKey, secretSet: Boolean(got.secretKey) };
  }

  function webhookPolicy(which) {
    const name = slot(which);
    const value = webhooks[name];
    return { enabled: value.enabled !== false, since: value.since || "" };
  }

  function setWebhook(which, enabled) {
    const name = slot(which);
    const on = Boolean(enabled);
    const wasOn = webhooks[name].enabled !== false;
    if (on === wasOn) return false;
    webhooks[name].enabled = on;
    if (on) webhooks[name].since = new Date().toISOString();
    persist();
    return on;
  }

  function quotaPolicy() {
    return { enabled: quota.enabled === true, since: quota.since || "" };
  }

  function setQuota(enabled) {
    const on = Boolean(enabled);
    const wasOn = quota.enabled === true;
    if (on === wasOn) return false;
    quota.enabled = on;
    if (on) quota.since = new Date().toISOString();
    persist();
    return on;
  }

  return { keys, savePair, publicInfo, webhookPolicy, setWebhook, quotaPolicy, setQuota };
}
