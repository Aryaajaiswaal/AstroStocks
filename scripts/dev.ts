import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const projectRoot = process.cwd();
const enginePort = process.env.ASTRO_ENGINE_PORT || "8001";
const defaultEngineUrl = `http://127.0.0.1:${enginePort}`;
const engineUrl = (process.env.ASTRO_ENGINE_URL || defaultEngineUrl).replace(/\/$/, "");
const children: ChildProcess[] = [];

function start(command: string, args: string[], env = process.env) {
  const child = spawn(command, args, { cwd: projectRoot, env, stdio: "inherit", windowsHide: true });
  child.on("error", (error) => console.error(`[AstroStocks] Could not start ${command}: ${error.message}`));
  children.push(child);
  return child;
}

async function engineIsHealthy() {
  try {
    const response = await fetch(`${engineUrl}/health`, { signal: AbortSignal.timeout(900) });
    return response.ok;
  } catch {
    return false;
  }
}

async function startResearchEngine() {
  if (await engineIsHealthy()) {
    console.log(`[AstroStocks] Research engine already available at ${engineUrl}.`);
    return;
  }

  if (engineUrl !== defaultEngineUrl) {
    console.warn(`[AstroStocks] Configured research engine did not respond at ${engineUrl}; not starting a local copy.`);
    return;
  }

  const windowsPython = path.join(projectRoot, ".venv", "Scripts", "python.exe");
  const unixPython = path.join(projectRoot, ".venv", "bin", "python");
  const python = process.env.ASTRO_PYTHON || (existsSync(windowsPython) ? windowsPython : existsSync(unixPython) ? unixPython : process.platform === "win32" ? "python" : "python3");
  console.log(`[AstroStocks] Starting the Python research engine on port ${enginePort}…`);
  start(python, ["-m", "uvicorn", "research_engine.app:app", "--host", "127.0.0.1", "--port", enginePort], {
    ...process.env,
    PYTHONPATH: [projectRoot, process.env.PYTHONPATH].filter(Boolean).join(path.delimiter),
  });

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await engineIsHealthy()) {
      console.log("[AstroStocks] Research engine is ready.");
      return;
    }
    await delay(500);
  }
  console.warn("[AstroStocks] Research engine did not become ready. The web app will still start; check Python dependencies and retry.");
}

function stopChildren() {
  for (const child of children) if (!child.killed) child.kill();
}

process.once("SIGINT", stopChildren);
process.once("SIGTERM", stopChildren);

if (process.env.ASTRO_ENGINE_AUTOSTART === "false") {
  console.log("[AstroStocks] Research engine auto-start is disabled.");
} else {
  await startResearchEngine();
}
const tsxCli = path.join(projectRoot, "node_modules", "tsx", "dist", "cli.mjs");
start(process.execPath, [tsxCli, "server/_core/index.ts"], { ...process.env, NODE_ENV: process.env.NODE_ENV || "development" });
