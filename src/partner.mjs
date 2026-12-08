import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { EXTRA_VIZZION_ROUTES, routeLetter } from "./routes.mjs";

const FILE = "partner.json";
const RETIRED_CLIENT_ID = "ci_e4e626ce6b68908ecb3be4d8";

export function partnerWebhookUrl() {
  const raw = String(process.env.PARTNER_WEBHOOK_URL || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function token(bytes) {
  return crypto.randomBytes(bytes).toString("hex");
}

function sameSecret(left, right) {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  if (!a.length || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function freshKeys() {
  return { clientId: `ci_${token(12)}`, clientSecret: `cs_${token(24)}` };
}

export function createPartner(dir, store = null, gateways = null) {
  const file = path.join(dir, FILE);
  fs.mkdirSync(dir, { recursive: true });
  let account = {
    name: "Conta Principal",
    email: (process.env.PARTNER_EMAIL || "parceiro@hotluna.com").trim().toLowerCase(),
    password: process.env.PARTNER_PASSWORD || `luna-${token(6)}`,
    webhookUrl: partnerWebhookUrl(),
    createdAt: new Date().toISOString(),
    clientId: "",
    clientSecret: "",
  };
  if (fs.existsSync(file)) {
    try {
      account = { ...account, ...JSON.parse(fs.readFileSync(file, "utf8")) };
    } catch {
      fs.renameSync(file, `${file}.broken-${Date.now()}`);
    }
  }

  const envId = process.env.LUNA_CLIENT_ID || "";
  const envSecret = process.env.LUNA_CLIENT_SECRET || "";
  account.webhookUrl = partnerWebhookUrl();
  if (envId && envSecret && envId !== RETIRED_CLIENT_ID) {
    account.clientId = envId;
    account.clientSecret = envSecret;
  } else if (!account.clientId || !account.clientSecret || account.clientId === RETIRED_CLIENT_ID) {
    Object.assign(account, freshKeys());
  }

  function save() {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(account, null, 2));
    fs.renameSync(tmp, file);
  }
  save();

  function markSkipped(which, since) {
    if (!store) return;
    const stamp = new Date().toISOString();
    let changed = false;
    for (const row of store.all()) {
      const rowGateway = routeLetter(row.gateway);
      if (rowGateway !== which || row.partnerNotifiedAt || row.partnerSkippedAt) continue;
      if (!since || String(row.createdAt || "") < since) {
        row.partnerSkippedAt = stamp;
        row.updatedAt = stamp;
        changed = true;
      }
    }
    if (changed) store.save();
  }

  function applyLulaSwitch(value, which) {
    if (!gateways || (value !== "on" && value !== "off")) return;
    const turnedOn = gateways.setWebhook(which, value === "on");
    if (turnedOn) markSkipped(which, gateways.webhookPolicy(which).since);
  }

  function matches(email, password) {
    return account.email === String(email || "").trim().toLowerCase()
      && account.password === String(password || "");
  }

  function view() {
    const gatewayA = gateways?.publicInfo("a") || { publicKey: "", secretSet: false };
    const gatewayB = gateways?.publicInfo("b") || { publicKey: "", secretSet: false };
    return {
      id: "acc-luna",
      name: account.name,
      email: account.email,
      password: account.password,
      clientId: account.clientId,
      clientSecret: account.clientSecret,
      webhookUrl: account.webhookUrl || "",
      discordWebhookUrl: "",
      telegramBotToken: "",
      telegramChatId: "",
      active: true,
      status: "approved",
      feePercent: 0,
      feeFixed: 0,
      gatewayConfig: {
        provider: "vizzionpay",
        pixExpirationMinutes: 30,
        payerConfig: {
          mode: "custom",
          nameMode: "dynamic",
          cpfMode: "dynamic",
          emailMode: "dynamic",
          phoneMode: "dynamic",
        },
        vizzionAPublicKey: gatewayA.publicKey,
        vizzionASecretSet: gatewayA.secretSet,
        vizzionBPublicKey: gatewayB.publicKey,
        vizzionBSecretSet: gatewayB.secretSet,
        vizzionALulaWebhook: gateways?.webhookPolicy("a")?.enabled === false ? "off" : "on",
        vizzionBLulaWebhook: gateways?.webhookPolicy("b")?.enabled === false ? "off" : "on",
        ...Object.assign({}, ...EXTRA_VIZZION_ROUTES.map((letter) => {
          const up = letter.toUpperCase();
          const info = gateways?.publicInfo(letter) || { publicKey: "", secretSet: false };
          return {
            [`vizzion${up}PublicKey`]: info.publicKey,
            [`vizzion${up}SecretSet`]: info.secretSet,
            [`vizzion${up}LulaWebhook`]: gateways?.webhookPolicy(letter)?.enabled === false ? "off" : "on",
          };
        })),
        nexusPublicKey: gateways?.publicInfo("c")?.publicKey || "",
        nexusSecretSet: gateways?.publicInfo("c")?.secretSet || false,
        nexusLulaWebhook: gateways?.webhookPolicy("c")?.enabled === false ? "off" : "on",
      },
      vitrine: { enabled: true, slug: "lunaharts" },
      lulaHeldAmount: lulaHeldAmount(),
      lulaQuotaSkip: gateways?.quotaPolicy?.().enabled ? "on" : "off",
    };
  }

  function session(email, password) {
    if (!matches(email, password)) return null;
    return { ok: true, account: view(), payments: panelPayments() };
  }

  function login(input) {
    const mode = String(input.mode || "login");
    if (mode !== "login") {
      return {
        ok: false,
        pendingApproval: true,
        message: "O cadastro novo fica fechado. Entre com o usuário que já está aprovado.",
      };
    }
    const found = session(input.email, input.password);
    if (!found) return { ok: false, message: "E-mail ou senha incorretos." };
    return found;
  }

  function update(input) {
    if (!matches(input.email, input.password)) return { ok: false, message: "E-mail ou senha incorretos." };
    if (input.regenerateKeys) Object.assign(account, freshKeys());
    account.webhookUrl = partnerWebhookUrl();
    if (gateways && typeof input.vizzionAPublicKey === "string") {
      gateways.savePair("a", input.vizzionAPublicKey, input.vizzionASecretKey);
    }
    if (gateways && typeof input.vizzionBPublicKey === "string") {
      gateways.savePair("b", input.vizzionBPublicKey, input.vizzionBSecretKey);
    }
    if (gateways) {
      for (const letter of EXTRA_VIZZION_ROUTES) {
        const up = letter.toUpperCase();
        const pub = input[`vizzion${up}PublicKey`];
        if (typeof pub === "string") gateways.savePair(letter, pub, input[`vizzion${up}SecretKey`]);
        applyLulaSwitch(input[`vizzion${up}LulaWebhook`], letter);
      }
    }
    if (gateways && typeof input.nexusPublicKey === "string") {
      gateways.savePair("c", input.nexusPublicKey, input.nexusSecretKey);
    }
    if (gateways && (input.lulaQuotaSkip === "on" || input.lulaQuotaSkip === "off")) {
      gateways.setQuota(input.lulaQuotaSkip === "on");
    }
    applyLulaSwitch(input.vizzionALulaWebhook, "a");
    applyLulaSwitch(input.vizzionBLulaWebhook, "b");
    applyLulaSwitch(input.nexusLulaWebhook, "c");
    const nextPassword = String(input.newPassword || "").trim();
    if (nextPassword) account.password = nextPassword;
    save();
    return { ok: true, account: view() };
  }

  function matchesPair(clientId, clientSecret, expectedId, expectedSecret) {
    return sameSecret(clientId, expectedId) && sameSecret(clientSecret, expectedSecret);
  }

  function credentialsMatch(clientId, clientSecret) {
    return matchesPair(clientId, clientSecret, account.clientId, account.clientSecret)
      || matchesPair(clientId, clientSecret, process.env.VIZZION_PUBLIC_KEY || "", process.env.VIZZION_SECRET_KEY || "");
  }

  function secretMatches(value) {
    return sameSecret(value, account.clientSecret);
  }

  function lulaHeldAmount() {
    const cents = (store?.all() || []).reduce((sum, row) => {
      if (row.status !== "COMPLETED" || !row.partnerQuotaSkipAt || row.partnerNotifiedAt) return sum;
      return sum + Number(row.amountCents || 0);
    }, 0);
    return cents / 100;
  }

  function panelPayments() {
    return (store?.all() || []).slice(0, 200).map((row) => ({
      transaction_id: row.id,
      created_at: row.createdAt,
      payer_name: row.payerName || "",
      description: row.description || "",
      amount: (row.amountCents || 0) / 100,
      status: row.status === "COMPLETED" ? "paid" : row.status === "CANCELED" ? "cancelled" : String(row.status || "pending").toLowerCase(),
      lulaHeld: Boolean(row.partnerQuotaSkipAt),
    }));
  }

  return {
    login,
    session,
    update,
    credentialsMatch,
    secretMatches,
    webhookUrl: partnerWebhookUrl,
    clientId: () => account.clientId,
  };
}
