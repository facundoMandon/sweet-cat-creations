#!/usr/bin/env node
/**
 * Panel local de deploys (Render + Netlify + Neon).
 *
 * Sin dependencias: Node 18+ (usa fetch nativo).
 *   cp tools/deploy-panel/.env.example tools/deploy-panel/.env   # completar tokens
 *   node tools/deploy-panel/server.mjs
 *   → http://localhost:4545
 *
 * Los tokens viven sólo en tu compu (en .env, ignorado por git). El servidor
 * escucha únicamente en 127.0.0.1 y las acciones exigen un header propio, así
 * que ninguna otra página web puede disparar deploys desde tu navegador.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));

// ---------------------------------------------------------------------------
// Configuración (.env junto a este archivo)
// ---------------------------------------------------------------------------
function loadEnv(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || line.trim().startsWith("#")) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
loadEnv(path.join(DIR, ".env"));

const env = (k) => (process.env[k] ?? "").trim();
const CFG = {
  port: Number(env("PORT") || 4545),
  render: {
    key: env("RENDER_API_KEY"),
    services: env("RENDER_SERVICE_IDS").split(",").map((s) => s.trim()).filter(Boolean),
  },
  netlify: { token: env("NETLIFY_TOKEN"), siteId: env("NETLIFY_SITE_ID") },
  neon: { key: env("NEON_API_KEY"), projectId: env("NEON_PROJECT_ID") },
  health: {
    api: env("API_HEALTH_URL") || "https://api-blackcats.onrender.com/api/health",
    front: env("FRONT_URL") || "https://blackcats-fixi.netlify.app",
  },
};

// ---------------------------------------------------------------------------
// HTTP helpers
// ---------------------------------------------------------------------------
async function call(url, { method = "GET", token, body, timeout = 20000 } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method,
      signal: ctrl.signal,
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const text = await res.text();
    let data;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    if (!res.ok) {
      const msg = (data && (data.message || data.error)) || `${res.status} ${res.statusText}`;
      throw new Error(`${new URL(url).host}: ${msg}`);
    }
    return data;
  } finally {
    clearTimeout(t);
  }
}

const secs = (a, b) => (a && b ? Math.max(0, Math.round((new Date(b) - new Date(a)) / 1000)) : null);

function median(nums) {
  const v = nums.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

// Etapas tipo Jenkins comunes a todos los proveedores.
const STAGES = ["En cola", "Build", "Deploy", "Publicado"];

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
const RENDER = "https://api.render.com/v1";

const RENDER_STATUS = {
  created: { phase: "queued", stage: 0, label: "Creado" },
  queued: { phase: "queued", stage: 0, label: "En cola" },
  build_in_progress: { phase: "running", stage: 1, label: "Compilando" },
  pre_deploy_in_progress: { phase: "running", stage: 2, label: "Pre-deploy" },
  update_in_progress: { phase: "running", stage: 2, label: "Desplegando" },
  live: { phase: "success", stage: 3, label: "Live" },
  deactivated: { phase: "inactive", stage: 3, label: "Reemplazado" },
  build_failed: { phase: "failed", stage: 1, label: "Falló el build" },
  pre_deploy_failed: { phase: "failed", stage: 2, label: "Falló pre-deploy" },
  update_failed: { phase: "failed", stage: 2, label: "Falló el deploy" },
  canceled: { phase: "canceled", stage: 0, label: "Cancelado" },
};

function normRender(d, serviceId) {
  const s = RENDER_STATUS[d.status] ?? { phase: "unknown", stage: 0, label: d.status };
  return {
    id: d.id,
    status: d.status,
    ...s,
    trigger: d.trigger ?? null,
    createdAt: d.createdAt,
    startedAt: d.startedAt ?? d.createdAt,
    finishedAt: d.finishedAt ?? null,
    duration: secs(d.startedAt ?? d.createdAt, d.finishedAt),
    commit: d.commit ? { sha: d.commit.id?.slice(0, 7), message: d.commit.message?.split("\n")[0] } : null,
    url: `https://dashboard.render.com/web/${serviceId}/deploys/${d.id}`,
  };
}

async function renderStatus() {
  if (!CFG.render.key) return { configured: false };
  let ids = CFG.render.services;
  let services;
  if (!ids.length) {
    const list = await call(`${RENDER}/services?limit=20`, { token: CFG.render.key });
    services = list.map((x) => x.service);
  } else {
    services = await Promise.all(ids.map((id) => call(`${RENDER}/services/${id}`, { token: CFG.render.key })));
  }
  const out = await Promise.all(
    services.map(async (svc) => {
      const deploys = (await call(`${RENDER}/services/${svc.id}/deploys?limit=10`, { token: CFG.render.key }))
        .map((x) => normRender(x.deploy, svc.id));
      return {
        id: svc.id,
        name: svc.name,
        type: svc.type,
        suspended: svc.suspended === "suspended",
        url: svc.serviceDetails?.url ?? null,
        branch: svc.branch ?? null,
        dashboard: svc.dashboardUrl ?? `https://dashboard.render.com/web/${svc.id}`,
        estimate: median(deploys.filter((d) => d.phase === "success" || d.phase === "inactive").map((d) => d.duration)),
        deploys,
      };
    }),
  );
  return { configured: true, services: out };
}

// ---------------------------------------------------------------------------
// Netlify
// ---------------------------------------------------------------------------
const NETLIFY = "https://api.netlify.com/api/v1";

const NETLIFY_STATUS = {
  new: { phase: "queued", stage: 0, label: "Nuevo" },
  pending_review: { phase: "queued", stage: 0, label: "Esperando revisión" },
  accepted: { phase: "queued", stage: 0, label: "Aceptado" },
  enqueued: { phase: "queued", stage: 0, label: "En cola" },
  retrying: { phase: "queued", stage: 0, label: "Reintentando" },
  building: { phase: "running", stage: 1, label: "Compilando" },
  uploading: { phase: "running", stage: 2, label: "Subiendo" },
  uploaded: { phase: "running", stage: 2, label: "Subido" },
  preparing: { phase: "running", stage: 2, label: "Preparando" },
  prepared: { phase: "running", stage: 2, label: "Preparado" },
  processing: { phase: "running", stage: 2, label: "Procesando" },
  processed: { phase: "running", stage: 2, label: "Procesado" },
  ready: { phase: "success", stage: 3, label: "Publicado" },
  error: { phase: "failed", stage: 1, label: "Error" },
  rejected: { phase: "canceled", stage: 0, label: "Rechazado" },
};

function normNetlify(d) {
  const s = NETLIFY_STATUS[d.state] ?? { phase: "unknown", stage: 0, label: d.state };
  const canceled = d.state === "error" && /cancel/i.test(d.error_message ?? "");
  return {
    id: d.id,
    status: d.state,
    ...s,
    ...(canceled ? { phase: "canceled", label: "Cancelado" } : {}),
    trigger: d.context ?? null,
    branch: d.branch ?? null,
    createdAt: d.created_at,
    startedAt: d.created_at,
    finishedAt: d.published_at ?? (s.phase === "failed" ? d.updated_at : null),
    duration: d.deploy_time ?? secs(d.created_at, d.published_at),
    error: d.error_message || null,
    commit: d.commit_ref ? { sha: d.commit_ref.slice(0, 7), message: (d.title ?? "").split("\n")[0] } : null,
    url: d.admin_url ? `${d.admin_url}/deploys/${d.id}` : null,
    previewUrl: d.deploy_ssl_url ?? d.deploy_url ?? null,
  };
}

async function netlifyStatus() {
  if (!CFG.netlify.token || !CFG.netlify.siteId) return { configured: false };
  const [site, deploys] = await Promise.all([
    call(`${NETLIFY}/sites/${CFG.netlify.siteId}`, { token: CFG.netlify.token }),
    call(`${NETLIFY}/sites/${CFG.netlify.siteId}/deploys?per_page=10`, { token: CFG.netlify.token }),
  ]);
  const norm = deploys.map(normNetlify);
  return {
    configured: true,
    site: {
      id: site.id,
      name: site.name,
      url: site.ssl_url ?? site.url,
      dashboard: site.admin_url,
      branch: site.build_settings?.repo_branch ?? null,
      repo: site.build_settings?.repo_path ?? null,
    },
    estimate: median(norm.filter((d) => d.phase === "success").map((d) => d.duration)),
    deploys: norm,
  };
}

// ---------------------------------------------------------------------------
// Neon (no tiene "deploys": mostramos estado, branches, operaciones y backup)
// ---------------------------------------------------------------------------
const NEON = "https://console.neon.tech/api/v2";

async function neonStatus() {
  if (!CFG.neon.key || !CFG.neon.projectId) return { configured: false };
  const p = CFG.neon.projectId;
  const [project, branches, endpoints, operations] = await Promise.all([
    call(`${NEON}/projects/${p}`, { token: CFG.neon.key }),
    call(`${NEON}/projects/${p}/branches`, { token: CFG.neon.key }),
    call(`${NEON}/projects/${p}/endpoints`, { token: CFG.neon.key }),
    call(`${NEON}/projects/${p}/operations?limit=8`, { token: CFG.neon.key }),
  ]);
  return {
    configured: true,
    project: {
      id: project.project.id,
      name: project.project.name,
      region: project.project.region_id,
      pgVersion: project.project.pg_version,
      dashboard: `https://console.neon.tech/app/projects/${p}`,
    },
    branches: branches.branches.map((b) => ({
      id: b.id,
      name: b.name,
      primary: !!(b.default ?? b.primary),
      parentId: b.parent_id ?? null,
      createdAt: b.created_at,
      sizeBytes: b.logical_size ?? null,
    })),
    endpoints: endpoints.endpoints.map((e) => ({
      id: e.id,
      branchId: e.branch_id,
      state: e.current_state,
      pending: e.pending_state ?? null,
      lastActive: e.last_active ?? null,
      host: e.host,
    })),
    operations: (operations.operations ?? []).map((o) => ({
      id: o.id,
      action: o.action,
      status: o.status,
      createdAt: o.created_at,
      branchId: o.branch_id ?? null,
    })),
  };
}

// ---------------------------------------------------------------------------
// Salud (API y front)
// ---------------------------------------------------------------------------
async function ping(url) {
  const t0 = Date.now();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 60000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    return { url, ok: res.ok, status: res.status, ms: Date.now() - t0 };
  } catch (e) {
    return { url, ok: false, status: null, ms: Date.now() - t0, error: e.name === "AbortError" ? "timeout" : e.message };
  }
}

async function settle(fn) {
  try {
    return await fn();
  } catch (e) {
    return { configured: true, error: e.message };
  }
}

// ---------------------------------------------------------------------------
// Acciones
// ---------------------------------------------------------------------------
const actions = {
  async "render-deploy"({ serviceId, clearCache }) {
    if (!serviceId) throw new Error("Falta serviceId");
    return call(`${RENDER}/services/${serviceId}/deploys`, {
      method: "POST",
      token: CFG.render.key,
      body: { clearCache: clearCache ? "clear" : "do_not_clear" },
    });
  },
  async "render-cancel"({ serviceId, deployId }) {
    return call(`${RENDER}/services/${serviceId}/deploys/${deployId}/cancel`, {
      method: "POST",
      token: CFG.render.key,
    });
  },
  async "netlify-deploy"({ clearCache }) {
    return call(`${NETLIFY}/sites/${CFG.netlify.siteId}/builds`, {
      method: "POST",
      token: CFG.netlify.token,
      body: clearCache ? { clear_cache: true } : {},
    });
  },
  async "netlify-cancel"({ deployId }) {
    return call(`${NETLIFY}/deploys/${deployId}/cancel`, { method: "POST", token: CFG.netlify.token });
  },
  async "neon-backup"() {
    const p = CFG.neon.projectId;
    const { branches } = await call(`${NEON}/projects/${p}/branches`, { token: CFG.neon.key });
    const main = branches.find((b) => b.default ?? b.primary) ?? branches[0];
    const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, "").replace(/^(\d{8})(\d{4})$/, "$1-$2");
    return call(`${NEON}/projects/${p}/branches`, {
      method: "POST",
      token: CFG.neon.key,
      body: { branch: { name: `backup-${stamp}`, parent_id: main.id } },
    });
  },
  async "neon-wake"({ endpointId }) {
    return call(`${NEON}/projects/${CFG.neon.projectId}/endpoints/${endpointId}/start`, {
      method: "POST",
      token: CFG.neon.key,
    });
  },
};

// ---------------------------------------------------------------------------
// Servidor
// ---------------------------------------------------------------------------
function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(type.startsWith("application/json") ? JSON.stringify(body) : body);
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 10_000) throw new Error("Body demasiado grande");
  }
  return raw ? JSON.parse(raw) : {};
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      return send(res, 200, fs.readFileSync(path.join(DIR, "public", "index.html"), "utf8"), "text/html; charset=utf-8");
    }

    if (req.method === "GET" && url.pathname === "/api/status") {
      const [render, netlify, neon, api, front] = await Promise.all([
        settle(renderStatus),
        settle(netlifyStatus),
        settle(neonStatus),
        url.searchParams.get("health") === "0" ? null : ping(CFG.health.api),
        url.searchParams.get("health") === "0" ? null : ping(CFG.health.front),
      ]);
      return send(res, 200, { at: new Date().toISOString(), stages: STAGES, render, netlify, neon, health: { api, front } });
    }

    const m = /^\/api\/action\/([a-z-]+)$/.exec(url.pathname);
    if (req.method === "POST" && m) {
      // Protección CSRF: sólo la página del panel manda este header.
      if (req.headers["x-deploy-panel"] !== "1") return send(res, 403, { error: "Falta el header del panel" });
      const fn = actions[m[1]];
      if (!fn) return send(res, 404, { error: "Acción desconocida" });
      const result = await fn(await readJson(req));
      return send(res, 200, { ok: true, result });
    }

    send(res, 404, { error: "No encontrado" });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(CFG.port, "127.0.0.1", () => {
  const ok = (b) => (b ? "✔" : "✘ (sin configurar)");
  console.log(`\n  Panel de deploys → http://localhost:${CFG.port}\n`);
  console.log(`  Render  ${ok(CFG.render.key)}`);
  console.log(`  Netlify ${ok(CFG.netlify.token && CFG.netlify.siteId)}`);
  console.log(`  Neon    ${ok(CFG.neon.key && CFG.neon.projectId)}\n`);
});
