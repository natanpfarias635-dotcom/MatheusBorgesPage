import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

const shouldAutoOpen = process.argv.includes("--open");

function runNodeScript(relativeScriptPath, args = []) {
  const fullScript = path.join(rootDir, relativeScriptPath);
  const res = spawnSync(process.execPath, [fullScript, ...args], {
    cwd: rootDir,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

function runNpm(args) {
  const isWin = process.platform === "win32";
  const res = spawnSync(isWin ? "npm.cmd" : "npm", args, {
    cwd: rootDir,
    stdio: "inherit",
    shell: isWin,
    env: process.env,
  });
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
}

// 1. Garante que .env exista
const envPath = path.join(rootDir, ".env");
const envExamplePath = path.join(rootDir, ".env.example");
if (!fs.existsSync(envPath) && fs.existsSync(envExamplePath)) {
  console.log("[Setup] Criando arquivo .env a partir de .env.example...");
  fs.copyFileSync(envExamplePath, envPath);
}

// 2. Garante dependencias principais instaladas (inclusive dist/esm do lucide-react no Windows)
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
const lucideEsm = path.join(rootDir, "node_modules", "lucide-react", "dist", "esm", "lucide-react.mjs");
const lucideDir = path.join(rootDir, "node_modules", "lucide-react");

if (fs.existsSync(lucideDir) && !fs.existsSync(lucideEsm)) {
  console.log("[Setup] Reparando instalacao incompleta do lucide-react...");
  fs.rmSync(lucideDir, { recursive: true, force: true });
}

const requiredPackages = [
  path.join("next", "dist", "bin", "next"),
  path.join("lucide-react", "dist", "esm", "lucide-react.mjs"),
  path.join("recharts", "package.json"),
  path.join("bcryptjs", "package.json"),
  path.join("jose", "package.json"),
  path.join("zod", "package.json"),
  path.join("resend", "package.json"),
  path.join("@prisma", "client", "package.json"),
];
const missingPkg = requiredPackages.some(
  (rel) => !fs.existsSync(path.join(rootDir, "node_modules", rel))
);
if (missingPkg) {
  console.log("[Setup] Instalando/reparando dependencias do projeto (npm install)...");
  runNpm(["install", "--legacy-peer-deps"]);
}

// 3. Garante compilador SWC WebAssembly (evita erro de DLL nativa no Windows)
const wasmDir = path.join(rootDir, "node_modules", "@next", "swc-wasm-nodejs");
const wasmEntry = path.join(wasmDir, "wasm.js");
if (!fs.existsSync(wasmEntry)) {
  console.log("[Setup] Instalando compilador WebAssembly @next/swc-wasm-nodejs...");
  runNpm(["install", "@next/swc-wasm-nodejs@16.5.3", "--no-save", "--legacy-peer-deps"]);
}

// 4. Garante Prisma Client atualizado e banco SQLite sincronizado
const prismaClientIndex = path.join(
  rootDir,
  "node_modules",
  ".prisma",
  "client",
  "index.js"
);
const schemaPath = path.join(rootDir, "prisma", "schema.prisma");
const schemaHashFile = path.join(rootDir, "node_modules", ".prisma", ".schema-hash");
const currentSchemaHash = fs.existsSync(schemaPath)
  ? crypto.createHash("sha256").update(fs.readFileSync(schemaPath)).digest("hex")
  : "";
const savedSchemaHash = fs.existsSync(schemaHashFile)
  ? fs.readFileSync(schemaHashFile, "utf8").trim()
  : "";
const schemaChanged = Boolean(currentSchemaHash && currentSchemaHash !== savedSchemaHash);
const devDbPath = path.join(rootDir, "prisma", "dev.db");

if (!fs.existsSync(prismaClientIndex) || schemaChanged) {
  console.log("[Setup] Gerando Prisma Client...");
  runNodeScript(path.join("node_modules", "prisma", "build", "index.js"), ["generate"]);
}

if (!fs.existsSync(devDbPath) || schemaChanged) {
  console.log("[Setup] Sincronizando banco de dados local (tabela TACO/TBCA + configuracoes)...");
  runNodeScript(path.join("node_modules", "prisma", "build", "index.js"), ["db", "push"]);
  runNodeScript(path.join("node_modules", "tsx", "dist", "cli.mjs"), ["prisma/seed.ts"]);
  if (currentSchemaHash) {
    fs.mkdirSync(path.dirname(schemaHashFile), { recursive: true });
    fs.writeFileSync(schemaHashFile, currentSchemaHash, "utf8");
  }
} else {
  // Sincroniza catalogo ampliado TACO + TBCA se ainda nao estiver completo (idempotente)
  runNodeScript(path.join("node_modules", "tsx", "dist", "cli.mjs"), ["prisma/sync-foods.ts"]);
}

// 5. Inicia servidor Next.js usando WASM + Webpack
console.log("");
console.log("===============================================================");
console.log("  Dr. Matheus Borges Coronado — Consultoria Medica");
console.log("  Iniciando servidor local (mantenha esta janela aberta)");
console.log("===============================================================");
console.log("");

const child = spawn(process.execPath, [nextBin, "dev", "--webpack"], {
  cwd: rootDir,
  stdio: ["inherit", "pipe", "pipe"],
  env: {
    ...process.env,
    NEXT_TEST_WASM: "1",
    NEXT_TEST_WASM_DIR: wasmDir,
  },
});

let browserOpened = false;
let detectedUrl = "http://localhost:3000";

function openUrlInBrowser(url) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

child.stdout.on("data", (chunk) => {
  const text = chunk.toString();
  process.stdout.write(text);

  const clean = text.replace(/\x1b\[[0-9;]*m/g, "");
  const localMatch = clean.match(/Local:\s+(https?:\/\/[^\s]+)/i);
  if (localMatch && localMatch[1]) {
    detectedUrl = localMatch[1];
  }

  if (shouldAutoOpen && !browserOpened && clean.includes("Ready")) {
    browserOpened = true;
    setTimeout(() => openUrlInBrowser(detectedUrl), 1200);
  }
});

child.stderr.on("data", (chunk) => {
  process.stderr.write(chunk.toString());
});

child.on("exit", (code) => {
  process.exit(code ?? 0);
});
