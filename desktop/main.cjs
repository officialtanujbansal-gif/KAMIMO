// Windows shell: runs the Express server in-process and shows it in a window.
const { app, BrowserWindow, dialog, shell } = require("electron");
const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// Fixed port: saved data (localStorage / IndexedDB) is tied to the origin.
const PORT = 47821;
const URL_BASE = `http://localhost:${PORT}`;
const AUTH_HOSTS = [/\.firebaseapp\.com$/, /^accounts\.google\.com$/];

// Optional API keys, one KEY=value per line, in %APPDATA%\Kamimo\.env
function loadUserEnv() {
  try {
    const text = fs.readFileSync(path.join(app.getPath("userData"), ".env"), "utf8");
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
    }
  } catch {
    // no .env file: AI features stay unconfigured
  }
}

const portIsFree = () =>
  new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.listen(PORT, "127.0.0.1", () => probe.close(() => resolve(true)));
  });

async function startServer() {
  loadUserEnv();
  Object.assign(process.env, { NODE_ENV: "production", PORT: String(PORT), HOST: "127.0.0.1" });
  process.chdir(__dirname); // server.ts serves ./dist/client
  await import(pathToFileURL(path.join(__dirname, "server-dist", "server.mjs")).href);
  for (let i = 0; i < 100; i += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) return;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("The local server did not start.");
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    backgroundColor: "#121622",
    autoHideMenuBar: true,
    icon: path.join(__dirname, "icon.png"),
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    let target;
    try {
      target = new URL(url);
    } catch {
      return { action: "deny" };
    }
    if (AUTH_HOSTS.some((h) => h.test(target.hostname))) return { action: "allow" };
    if (/^https?:$/.test(target.protocol)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.loadURL(URL_BASE);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [win] = BrowserWindow.getAllWindows();
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.whenReady().then(async () => {
    try {
      if (!(await portIsFree())) throw new Error(`Port ${PORT} is already in use.`);
      await startServer();
      createWindow();
    } catch (err) {
      dialog.showErrorBox("Kamimo could not start", String(err?.message || err));
      app.quit();
    }
  });
  app.on("window-all-closed", () => app.quit());
}
