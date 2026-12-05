#!/usr/bin/env node
/**
 * dev-all.mjs - jalankan seluruh stack dev (PostgreSQL lokal, backend Go, frontend Next.js)
 * di Windows, macOS, dan Linux tanpa mengganti OS.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BACKEND = path.join(ROOT, "backend");
const isWin = process.platform === "win32";
const isMac = process.platform === "darwin";

const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const SKIP_DB = has("--skip-db");
const EXTERNAL_DB = has("--external-db");
const SKIP_MIGRATE = has("--skip-migrate");
const SKIP_SEED = has("--skip-seed");
const SKIP_FRONTEND = has("--skip-frontend");
const SKIP_BACKEND = has("--skip-backend");
const RESET_DB = has("--reset-db");
const STOP_DB_ON_EXIT = has("--stop-db-on-exit");

if (has("--help") || has("-h")) {
  console.log("dev-all.mjs\n\nJalankan PostgreSQL lokal + backend Go (api & worker) + frontend Next.js.\n\nOpsi: --skip-db --external-db --skip-migrate --skip-seed --skip-frontend --skip-backend --reset-db --stop-db-on-exit --help");
  process.exit(0);
}

function log(...a) { console.log("[dev-all]", ...a); }
function warn(...a) { console.warn("[dev-all][WARN]", ...a); }
function err(...a) { console.error("[dev-all][ERROR]", ...a); }
function safeReaddir(d) { try { return fs.readdirSync(d); } catch { return []; } }
function exists(p) { try { return !!p && fs.existsSync(p); } catch { return false; } }
function binName(name) { return isWin ? `${name}.exe` : name; }
function toolPath(pgBin, name) { return path.join(pgBin, binName(name)); }

function loadEnvFile(file) {
  const out = {};
  if (!exists(file)) return out;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim();
    let val = line.slice(idx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (!(key in process.env)) out[key] = val;
  }
  return out;
}

function findGo() {
  if (process.env.GO_BIN && exists(process.env.GO_BIN)) return process.env.GO_BIN;
  const candidates = [];
  if (isWin) {
    candidates.push("C:\\Program Files\\Go\\bin\\go.exe", "C:\\Go\\bin\\go.exe",
      path.join(process.env.LOCALAPPDATA || "", "Programs", "Go", "bin", "go.exe"),
      path.join(process.env.LOCALAPPDATA || "", "TentangKopiTools", "go", "bin", "go.exe"),
      path.join(os.homedir(), "go", "bin", "go.exe"));
  } else if (isMac) {
    candidates.push("/opt/homebrew/bin/go", "/usr/local/go/bin/go", "/usr/local/bin/go", path.join(os.homedir(), "go", "bin", "go"));
  } else {
    candidates.push("/usr/local/go/bin/go", "/usr/lib/go/bin/go", "/usr/bin/go", path.join(os.homedir(), "go", "bin", "go"));
  }
  for (const d of (process.env.PATH || "").split(path.delimiter)) candidates.push(path.join(d, binName("go")));
  if (process.env.GOROOT) candidates.push(path.join(process.env.GOROOT, "bin", binName("go")));
  for (const c of candidates) {
    if (exists(c)) {
      try { const r = spawnSync(c, ["version"], { stdio: "ignore", timeout: 10000 }); if (r.status === 0) return c; } catch {}
    }
  }
  return null;
}

function collectPgDirs() {
  const dirs = new Set();
  if (process.env.PGBIN) dirs.add(process.env.PGBIN);
  for (const d of (process.env.PATH || "").split(path.delimiter)) {
    if (exists(path.join(d, binName("pg_ctl")))) dirs.add(d);
  }
  if (isWin) {
    const base = "C:\\Program Files\\PostgreSQL";
    if (exists(base)) for (const e of safeReaddir(base)) {
      const b = path.join(base, e, "bin");
      if (exists(path.join(b, binName("pg_ctl")))) dirs.add(b);
    }
    const userPg = path.join(process.env.LOCALAPPDATA || "", "TentangKopiTools", "pgsql", "pgsql", "bin");
    if (exists(path.join(userPg, binName("pg_ctl")))) dirs.add(userPg);
  } else if (isMac) {
    for (const base of ["/opt/homebrew/opt", "/usr/local/opt"]) {
      if (exists(base)) for (const e of safeReaddir(base)) {
        if (e.startsWith("postgresql")) {
          const b = path.join(base, e, "bin");
          if (exists(path.join(b, "pg_ctl"))) dirs.add(b);
        }
      }
    }
    const appBase = "/Applications/Postgres.app/Contents/Versions";
    if (exists(appBase)) for (const e of safeReaddir(appBase)) {
      const b = path.join(appBase, e, "bin");
      if (exists(path.join(b, "pg_ctl"))) dirs.add(b);
    }
  } else {
    const base = "/usr/lib/postgresql";
    if (exists(base)) for (const e of safeReaddir(base)) {
      const b = path.join(base, e, "bin");
      if (exists(path.join(b, "pg_ctl"))) dirs.add(b);
    }
    for (const b of ["/usr/pgsql/bin", "/usr/local/pgsql/bin", "/opt/pgsql/bin"]) {
      if (exists(path.join(b, "pg_ctl"))) dirs.add(b);
    }
  }
  return [...dirs];
}

function pickPgDir(dirs) {
  if (!dirs.length) return null;
  const scored = dirs.map((d) => {
    const m = d.match(/(\d+(?:\.\d+)?)/g);
    const ver = m ? m.map(Number).reduce((a, b) => (b > a ? b : a), 0) : 0;
    return { d, ver };
  });
  scored.sort((a, b) => b.ver - a.ver);
  return scored[0].d;
}

const PG_DIRS = collectPgDirs();
const PG_BIN = (process.env.PGBIN && exists(process.env.PGBIN)) ? process.env.PGBIN : pickPgDir(PG_DIRS);
const GO_BIN = findGo();

const WIN_BASE = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
const DEFAULT_PG_DATA = isWin ? path.join(WIN_BASE, "kopi-pg") : path.join(os.homedir(), ".local", "share", "kopi-pg");
const LEGACY_PG_DATA = isWin ? path.join(WIN_BASE, "TentangKopiData", "postgres") : null;
const DATA_DIR = process.env.KOPI_PGDATA || (LEGACY_PG_DATA && fs.existsSync(path.join(LEGACY_PG_DATA, "PG_VERSION")) ? LEGACY_PG_DATA : DEFAULT_PG_DATA);
const SOCK_DIR = isWin ? null : (process.env.KOPI_PGSOCKET || "/tmp/kopi-pg");
const PG_PORT = process.env.KOPI_PGPORT || "55432";
const DB_USER = "kopi";
const DB_NAME = process.env.KOPI_DBNAME || "kopi";
const TEST_DB_NAME = process.env.KOPI_TEST_DBNAME || "kopi_test";
const DB_URL = process.env.DATABASE_URL || `postgres://${DB_USER}@127.0.0.1:${PG_PORT}/${DB_NAME}?sslmode=disable`;

function pgTool(name) { return toolPath(PG_BIN, name); }
function runPgSync(name, args, opts = {}) {
  const bin = pgTool(name);
  const r = spawnSync(bin, args, { stdio: opts.stdio ?? "inherit", env: { ...process.env, ...(opts.env || {}) }, cwd: opts.cwd });
  return r;
}
function isDbRunning() {
  if (!PG_BIN) return false;
  const r = spawnSync(pgTool("pg_ctl"), ["-D", DATA_DIR, "status"], { stdio: "ignore" });
  return r.status === 0;
}
async function ensureCluster() {
  if (!PG_BIN) throw new Error("PostgreSQL (pg_ctl/initdb) tidak ditemukan. Set PGBIN atau install PostgreSQL.");
  const pgVersionFile = path.join(DATA_DIR, "PG_VERSION");
  if (!fs.existsSync(pgVersionFile)) {
    log("Inisialisasi kluster PostgreSQL baru di", DATA_DIR);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!isWin && SOCK_DIR) fs.mkdirSync(SOCK_DIR, { recursive: true });
    const initArgs = ["-D", DATA_DIR, "-U", DB_USER, "--auth=trust", "--encoding=UTF8", "--locale=C"];
    const r = runPgSync("initdb", initArgs, { stdio: "inherit" });
    if (r.status !== 0) throw new Error("initdb gagal");
    const conf = path.join(DATA_DIR, "postgresql.conf");
    let add = `\nlisten_addresses = '127.0.0.1'\nport = ${PG_PORT}\n`;
    if (!isWin && SOCK_DIR) add += `unix_socket_directories = '${SOCK_DIR}'\n`;
    fs.appendFileSync(conf, add);
  }
}
async function startDb() {
  if (SKIP_DB || EXTERNAL_DB) { log("Lewati start PostgreSQL lokal."); return; }
  if (!PG_BIN) { warn("PostgreSQL tidak ditemukan. Lewati start DB; pastikan DATABASE_URL valid."); return; }
  await ensureCluster();
  if (!isDbRunning()) {
    log("Menyalakan PostgreSQL lokal...");
    if (!isWin && SOCK_DIR) fs.mkdirSync(SOCK_DIR, { recursive: true });
    const r = runPgSync("pg_ctl", ["-D", DATA_DIR, "-l", path.join(DATA_DIR, "server.log"), "-w", "start"], { stdio: "inherit" });
    if (r.status !== 0) throw new Error("Gagal menyalakan PostgreSQL");
  } else {
    log("PostgreSQL lokal sudah jalan.");
  }
  for (const dbn of [DB_NAME, TEST_DB_NAME]) {
    runPgSync("createdb", ["-h", "127.0.0.1", "-p", PG_PORT, "-U", DB_USER, dbn], { stdio: "ignore" });
  }
  log("PostgreSQL siap:", `postgres://${DB_USER}@127.0.0.1:${PG_PORT}/${DB_NAME}?sslmode=disable`);
}
function stopDb() {
  if (!PG_BIN || SKIP_DB || EXTERNAL_DB) return;
  if (isDbRunning()) {
    log("Mematikan PostgreSQL lokal...");
    runPgSync("pg_ctl", ["-D", DATA_DIR, "-m", "fast", "-w", "stop"], { stdio: "ignore" });
  }
}

function ensureEnvFiles() {
  const feEnv = path.join(ROOT, ".env.local");
  if (!exists(feEnv) && exists(path.join(ROOT, ".env.example"))) {
    fs.copyFileSync(path.join(ROOT, ".env.example"), feEnv);
    log("Membuat .env.local dari .env.example");
  }
  const beEnv = path.join(BACKEND, ".env");
  if (!exists(beEnv) && exists(path.join(BACKEND, ".env.example"))) {
    let content = fs.readFileSync(path.join(BACKEND, ".env.example"), "utf8");
    const repl = (key, val) => {
      const re = new RegExp(`^${key}=.*$`, "m");
      if (re.test(content)) content = content.replace(re, `${key}=${val}`);
      else content += `\n${key}=${val}\n`;
    };
    repl("DATABASE_URL", DB_URL);
    repl("APP_ENV", "development");
    repl("PAYMENT_MODE", "mock");
    repl("EMAIL_PROVIDER", "capture");
    repl("RESERVATIONS_ENABLED", "true");
    repl("EMAIL_CAPTURE_DIR", "./.email-capture");
    fs.writeFileSync(beEnv, content);
    log("Membuat backend/.env dari .env.example (nilai development)");
  }
}

function backendEnv() {
  const fromFile = loadEnvFile(path.join(BACKEND, ".env"));
  const env = { ...process.env, ...fromFile };
  env.DATABASE_URL = process.env.DATABASE_URL || fromFile.DATABASE_URL || DB_URL;
  env.GOTOOLCHAIN = process.env.GOTOOLCHAIN || "go1.25.7";
  if (!env.APP_ENV) env.APP_ENV = "development";
  if (!env.PAYMENT_MODE) env.PAYMENT_MODE = "mock";
  if (!env.EMAIL_PROVIDER) env.EMAIL_PROVIDER = "capture";
  if (!env.RESERVATIONS_ENABLED) env.RESERVATIONS_ENABLED = "true";
  return env;
}

function runGoSync(args, opts = {}) {
  if (!GO_BIN) throw new Error("Go tidak ditemukan. Install Go 1.25.7 atau set GO_BIN.");
  const env = opts.env || backendEnv();
  const r = spawnSync(GO_BIN, args, { cwd: opts.cwd || BACKEND, env, stdio: "inherit" });
  if (r.status !== 0) throw new Error(`go ${args.join(" ")} gagal (exit ${r.status})`);
  return r;
}

const children = [];
let shuttingDown = false;

function prefixStream(stream, name, target) {
  let buf = "";
  stream.on("data", (chunk) => {
    buf += chunk.toString();
    let idx;
    while ((idx = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, idx);
      buf = buf.slice(idx + 1);
      target.write(`[${name}] ${line}\n`);
    }
  });
  stream.on("end", () => { if (buf.length) target.write(`[${name}] ${buf}\n`); });
}

function startProc(name, cmd, args, opts = {}) {
  // Di Windows, Node tidak dapat mengeksekusi launcher npm berbentuk .cmd
  // secara langsung. Binary (mis. go.exe) tetap tidak memakai shell.
  const needsWindowsShell = isWin && /\.(?:cmd|bat)$/i.test(cmd);
  const command = needsWindowsShell ? [cmd, ...args].join(" ") : cmd;
  const commandArgs = needsWindowsShell ? [] : args;
  const child = spawn(command, commandArgs, {
    cwd: opts.cwd || ROOT,
    env: opts.env || process.env,
    stdio: ["ignore", "pipe", "pipe"],
    detached: !isWin,
    shell: needsWindowsShell,
  });
  prefixStream(child.stdout, name, process.stdout);
  prefixStream(child.stderr, name, process.stderr);
  child.on("exit", (code, signal) => {
    if (shuttingDown) return;
    log(`${name} berhenti (code=${code}, signal=${signal})`);
    shutdown(code ?? 1);
  });
  child.on("error", (e) => { err(`${name} gagal start:`, e.message); shutdown(1); });
  children.push({ name, child });
  log(`Menjalankan ${name}: ${cmd} ${args.join(" ")}`);
  return child;
}

function killChild(c) {
  try {
    if (isWin) spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore" });
    else { try { process.kill(-c.pid, "SIGTERM"); } catch { c.kill("SIGTERM"); } }
  } catch {}
}

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  log("Menghentikan proses...");
  for (const { child } of children) killChild(child);
  if (STOP_DB_ON_EXIT) stopDb();
  setTimeout(() => process.exit(code), 500);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
process.on("uncaughtException", (e) => { err(e); shutdown(1); });

async function main() {
  log("Platform:", process.platform, "| Node:", process.version);
  if (GO_BIN) log("Go:", GO_BIN); else if (!SKIP_BACKEND) warn("Go tidak ditemukan. Set GO_BIN atau install Go 1.25.7.");
  if (PG_BIN) log("PostgreSQL bin:", PG_BIN); else if (!SKIP_DB && !EXTERNAL_DB) warn("PostgreSQL bin tidak ditemukan (PGBIN).");

  ensureEnvFiles();
  const useLocalDb = !(SKIP_DB || EXTERNAL_DB);
  if (useLocalDb) await startDb(); else log("Menggunakan DATABASE_URL:", DB_URL);

  const bEnv = backendEnv();

  if (!SKIP_BACKEND && !SKIP_MIGRATE) {
    if (RESET_DB && PG_BIN && useLocalDb) {
      log("Reset database utama...");
      runPgSync("dropdb", ["-h", "127.0.0.1", "-p", PG_PORT, "-U", DB_USER, "--if-exists", DB_NAME], { stdio: "ignore" });
      runPgSync("createdb", ["-h", "127.0.0.1", "-p", PG_PORT, "-U", DB_USER, DB_NAME], { stdio: "inherit" });
    }
    log("Menjalankan migrasi...");
    runGoSync(["run", "./cmd/migrate", "up"], { cwd: BACKEND, env: bEnv });
  }
  if (!SKIP_BACKEND && !SKIP_SEED) {
    log("Menjalankan seed...");
    try { runGoSync(["run", "./cmd/seed"], { cwd: BACKEND, env: bEnv }); }
    catch (e) { warn("Seed gagal (mungkin sudah pernah di-seed):", e.message); }
  }
  if (!SKIP_BACKEND && process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    log("Membuat/reset akun admin...");
    try {
      runGoSync(["run", "./cmd/admin", "create", "--email", process.env.ADMIN_EMAIL], {
        cwd: BACKEND, env: { ...bEnv, ADMIN_PASSWORD: process.env.ADMIN_PASSWORD },
      });
    } catch (e) { warn("Pembuatan admin gagal:", e.message); }
  }

  if (!SKIP_BACKEND) {
    if (!GO_BIN) throw new Error("Go tidak ditemukan; tidak bisa menjalankan backend.");
    startProc("api", GO_BIN, ["run", "./cmd/api"], { cwd: BACKEND, env: bEnv });
    startProc("worker", GO_BIN, ["run", "./cmd/worker"], { cwd: BACKEND, env: bEnv });
  }
  if (!SKIP_FRONTEND) {
    const npmCmd = isWin ? "npm.cmd" : "npm";
    const feEnv = { ...process.env, BACKEND_URL: process.env.BACKEND_URL || "http://127.0.0.1:8080" };
    startProc("web", npmCmd, ["run", "dev"], { cwd: ROOT, env: feEnv });
  }

  if (SKIP_BACKEND && SKIP_FRONTEND) {
    log("Tidak ada service yang dijalankan. Selesai.");
    if (STOP_DB_ON_EXIT) stopDb();
    process.exit(0);
  }

  log("Stack berjalan. Tekan Ctrl+C untuk menghentikan.");
  await new Promise(() => {});
}

main().catch((e) => {
  err(e && e.stack ? e.stack : e);
  try { shutdown(1); } catch {}
  setTimeout(() => process.exit(1), 600);
});
