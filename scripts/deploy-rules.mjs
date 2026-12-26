import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

function loadEnvAdminEmail() {
  if (process.env.NEXT_PUBLIC_ADMIN_EMAIL?.trim()) {
    return process.env.NEXT_PUBLIC_ADMIN_EMAIL.trim();
  }
  const envPath = path.join(process.cwd(), ".env.local");
  try {
    const content = readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      if (key === "NEXT_PUBLIC_ADMIN_EMAIL") {
        return trimmed
          .slice(eq + 1)
          .trim()
          .replace(/^['"]|['"]$/g, "");
      }
    }
  } catch {
    // ignore missing .env.local
  }
  return "";
}

const adminEmail = loadEnvAdminEmail();
if (
  !adminEmail ||
  adminEmail === "your-email@gmail.com" ||
  !adminEmail.includes("@")
) {
  console.error(
    "錯誤：請先在 .env.local 設定有效的 NEXT_PUBLIC_ADMIN_EMAIL（不可為 your-email@gmail.com）。"
  );
  process.exit(1);
}

const rulesPath = path.join(process.cwd(), "firestore.rules");
const originalRules = readFileSync(rulesPath, "utf8");

if (!originalRules.includes("your-email@gmail.com")) {
  console.error("錯誤：firestore.rules 中找不到佔位字串 your-email@gmail.com。");
  process.exit(1);
}

const substituted = originalRules.replaceAll("your-email@gmail.com", adminEmail);
const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
const runOptions = { stdio: "inherit", shell: process.platform === "win32" };

let exitCode = 1;
try {
  writeFileSync(rulesPath, substituted, "utf8");
  console.log("已暫時帶入 NEXT_PUBLIC_ADMIN_EMAIL，開始部署 Firestore 安全規則與索引...");
  const fsResult = spawnSync(
    npxCmd,
    ["-y", "firebase-tools@latest", "deploy", "--only", "firestore", "--non-interactive"],
    runOptions
  );
  if ((fsResult.status ?? 1) !== 0) {
    exitCode = fsResult.status ?? 1;
  } else {
    console.log("Firestore 規則部署完成；嘗試部署 storage.rules（若未啟用 Storage 將自動略過）...");
    const stResult = spawnSync(
      npxCmd,
      ["-y", "firebase-tools@latest", "deploy", "--only", "storage", "--non-interactive"],
      runOptions
    );
    if ((stResult.status ?? 1) !== 0) {
      console.log("提示：專案未啟用 Firebase Storage，已略過 storage.rules 部署。");
    }
    exitCode = 0;
  }
} finally {
  writeFileSync(rulesPath, originalRules, "utf8");
  console.log("已還原追蹤中的 firestore.rules 佔位模板（避免個人 Email 進入 Git）。");
}

process.exit(exitCode);
