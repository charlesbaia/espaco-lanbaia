const SITE_ORIGIN = "https://charlesbaia.github.io";
const DATA_KEY = "dashboard:data";
const MAX_DATA_BYTES = 1_000_000;
const SESSION_SECONDS = 30 * 60;
const LOGIN_ATTEMPTS = 5;
const LOGIN_WINDOW_SECONDS = 15 * 60;
const encoder = new TextEncoder();

function jsonResponse(request, body, status = 200) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Vary": "Origin"
  };
  if (request.headers.get("Origin") === SITE_ORIGIN) {
    headers["Access-Control-Allow-Origin"] = SITE_ORIGIN;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Max-Age"] = "86400";
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

function encodeBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function decodeBase64Url(value) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64 + "=".repeat((4 - base64.length % 4) % 4));
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  return encodeBase64Url(new Uint8Array(
    await crypto.subtle.sign("HMAC", key, encoder.encode(value))
  ));
}

function constantTimeEqual(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) {
    difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return difference === 0;
}

async function createSession(password) {
  const payload = encodeBase64Url(encoder.encode(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS
  })));
  return payload + "." + await sign(payload, password);
}

async function validSession(request, password) {
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  if (!match) return false;

  const [payload, signature, extra] = match[1].split(".");
  if (!payload || !signature || extra !== undefined) return false;

  const expected = await sign(payload, password);
  if (!constantTimeEqual(signature, expected)) return false;

  try {
    const data = JSON.parse(new TextDecoder().decode(decodeBase64Url(payload)));
    return Number.isInteger(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

async function login(request, env) {
  if (!env.PANEL_PASSWORD || env.PANEL_PASSWORD.length < 24) {
    return jsonResponse(request, { error: "Painel ainda não configurado." }, 503);
  }
  if (!env.DADOS) {
    return jsonResponse(request, { error: "Armazenamento ainda não configurado." }, 503);
  }

  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const ipHash = encodeBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(ip))));
  const failKey = "login-fail:" + ipHash;
  const failures = Number(await env.DADOS.get(failKey) || 0);
  if (failures >= LOGIN_ATTEMPTS) {
    return jsonResponse(request, { error: "Muitas tentativas. Aguarde 15 minutos." }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse(request, { error: "Requisição inválida." }, 400);
  }

  if (typeof body.password !== "string" || !constantTimeEqual(body.password, env.PANEL_PASSWORD)) {
    await env.DADOS.put(failKey, String(failures + 1), { expirationTtl: LOGIN_WINDOW_SECONDS });
    return jsonResponse(request, { error: "Senha incorreta." }, 401);
  }

  await env.DADOS.delete(failKey);
  return jsonResponse(request, { token: await createSession(env.PANEL_PASSWORD) });
}

async function syncData(request, env) {
  if (!env.INGEST_TOKEN || !env.DADOS) {
    return jsonResponse(request, { error: "Sincronização ainda não configurada." }, 503);
  }
  const authorization = request.headers.get("Authorization") || "";
  const match = authorization.match(/^Bearer (.+)$/);
  if (!match || !constantTimeEqual(match[1], env.INGEST_TOKEN)) {
    return jsonResponse(request, { error: "Não autorizado." }, 401);
  }

  const body = await request.text();
  if (encoder.encode(body).byteLength > MAX_DATA_BYTES) {
    return jsonResponse(request, { error: "O arquivo de dados excede 1 MB." }, 413);
  }

  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return jsonResponse(request, { error: "JSON inválido." }, 400);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return jsonResponse(request, { error: "O conteúdo deve ser um objeto JSON." }, 400);
  }

  await env.DADOS.put(DATA_KEY, JSON.stringify(data));
  return jsonResponse(request, { ok: true, atualizado_em: new Date().toISOString() });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return new Response("Not found", { status: 404 });
    }

    const origin = request.headers.get("Origin");
    if (origin && origin !== SITE_ORIGIN) {
      return jsonResponse(request, { error: "Origem não autorizada." }, 403);
    }
    if (request.method === "OPTIONS") {
      return origin === SITE_ORIGIN
        ? jsonResponse(request, {}, 204)
        : jsonResponse(request, { error: "Origem não autorizada." }, 403);
    }

    if (request.method === "POST" && url.pathname === "/api/login") {
      return login(request, env);
    }
    if (request.method === "POST" && url.pathname === "/api/sync") {
      return syncData(request, env);
    }
    if (request.method === "GET" && url.pathname === "/api/data") {
      if (!env.PANEL_PASSWORD || env.PANEL_PASSWORD.length < 24 || !env.DADOS) {
        return jsonResponse(request, { error: "Painel ainda não configurado." }, 503);
      }
      if (!await validSession(request, env.PANEL_PASSWORD)) {
        return jsonResponse(request, { error: "Sessão inválida ou expirada." }, 401);
      }
      const data = await env.DADOS.get(DATA_KEY);
      if (!data) return jsonResponse(request, { error: "Ainda não há dados sincronizados." }, 404);
      return new Response(data, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": SITE_ORIGIN,
          "Vary": "Origin"
        }
      });
    }

    return jsonResponse(request, { error: "Endpoint não encontrado." }, 404);
  }
};
