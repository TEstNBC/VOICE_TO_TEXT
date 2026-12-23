// Giao việc cho chuỗi agent (mặc định chỉ Claude), tự chuyển khi hết hạn mức.
// Cách dùng: node scripts/giao-viec-tu-chuyen.mjs --brief docs/giao-viec/<viec>.md --branch <nhanh>
//            [--vai-tro code|test] [--co-agy] [--uu-tien claude|agy] [--thu] [--tiep-tuc]
// --co-agy: thêm các model agy vào chuỗi (--uu-tien agy bắt buộc phải kèm cờ này).
// --tiep-tuc: bỏ qua kiểm tra thay đổi chưa commit, để chạy tiếp phần sửa dở.
// Không commit, không push, không đọc .env. Chỉ in trạng thái chạy, không in nội dung khám.
import { spawn, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildChain, decideOutcome, loadCooldown, markCooldown, pickRunnable, saveCooldown,
} from "./giao-viec-chuoi.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const COOLDOWN_FILE = path.join(os.tmpdir(), "giao-viec-cooldown.json");
const TIMEOUT_MS = 30 * 60 * 1000;
const IS_WIN = process.platform === "win32";

function parseArgs(argv) {
  const o = { role: "code", prefer: "claude", withAgy: false, thu: false, tiepTuc: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--brief") o.brief = argv[++i];
    else if (a === "--branch") o.branch = argv[++i];
    else if (a === "--vai-tro") o.role = argv[++i];
    else if (a === "--uu-tien") o.prefer = argv[++i];
    else if (a === "--co-agy") o.withAgy = true;
    else if (a === "--thu") o.thu = true;
    else if (a === "--tiep-tuc") o.tiepTuc = true;
  }
  return o;
}

function git(args) {
  const r = spawnSync("git", args, { cwd: ROOT, encoding: "utf8" });
  return { code: r.status, out: (r.stdout || "") + (r.stderr || "") };
}

function die(msg) {
  console.error(msg);
  process.exit(1);
}

// Ảnh trạng thái cây làm việc: băm status + diff để biết lượt chạy có đổi gì không
// Có băm cả nội dung file chưa theo dõi (git diff không thấy), để lượt sau sửa tiếp file mới vẫn được tính là "có đổi"
function snapshot() {
  const h = crypto.createHash("sha1");
  h.update(git(["status", "--short"]).out + git(["diff"]).out);
  const untracked = git(["ls-files", "--others", "--exclude-standard"]).out.split(/\r?\n/).filter(Boolean);
  for (const f of untracked.filter((x) => !x.startsWith(".vscode/")).sort()) {
    try { h.update(f + "\0"); h.update(fs.readFileSync(path.join(ROOT, f))); } catch { /* file vừa bị xóa: bỏ qua */ }
  }
  return h.digest("hex");
}

// Chạy 1 tiến trình, gộp output, giết cả cây tiến trình nếu quá hạn
function run(cmd, args, { input } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd: ROOT, windowsHide: true });
    let output = "";
    const add = (d) => { output += d.toString(); };
    p.stdout.on("data", add);
    p.stderr.on("data", add);
    const timer = setTimeout(() => {
      output += "\n[het gio 30 phut]";
      if (IS_WIN) spawnSync("taskkill", ["/pid", String(p.pid), "/T", "/F"]);
      else p.kill("SIGKILL");
    }, TIMEOUT_MS);
    p.on("error", (e) => { clearTimeout(timer); resolve({ exitCode: 1, output: String(e) }); });
    p.on("close", (code) => { clearTimeout(timer); resolve({ exitCode: code ?? 1, output }); });
    p.stdin.on("error", () => {}); // tiến trình con thoát sớm thì ghi stdin lỗi EPIPE: bỏ qua, đã có mã thoát
    if (input) p.stdin.write(input);
    p.stdin.end();
  });
}

function runAgy(item, brief, branch) {
  const args = ["-NoProfile", "-File", "scripts/agy-giao-viec.ps1",
    "-Brief", brief, "-Branch", branch, "-Model", item.model, "-TiepTuc"];
  return run("powershell", args);
}

async function runClaude(item, brief, branch) {
  const settings = {
    permissions: {
      allow: ["Read", "Edit", "Write", "Glob", "Grep", "Bash(npm run lint)", "Bash(npm test)",
        "Bash(npm run build)", "Bash(git status:*)", "Bash(git diff:*)", "Bash(git log:*)",
        "Bash(git branch --show-current)"],
      deny: ["Read(./.env)", "Read(./.env.local)", "Read(./.env.production)",
        "Read(./.env.development)", "Bash(git commit:*)", "Bash(git push:*)",
        "Bash(git checkout:*)", "Bash(gh:*)", "Bash(rm:*)",
        // Chặn mọi biến thể .env, không cho sửa luật trong .claude, không lách bằng lệnh shell
        "Read(./.env*)", "Read(**/.env*)", "Edit(./.env*)", "Edit(**/.env*)",
        "Write(./.env*)", "Write(**/.env*)", "Grep(./.env*)",
        "Edit(./.claude/**)", "Write(./.claude/**)",
        "Bash(cp:*)", "Bash(mv:*)", "Bash(sed:*)", "Bash(cat:*)"],
    },
  };
  const file = path.join(os.tmpdir(), `claude-settings-${crypto.randomUUID()}.json`);
  fs.writeFileSync(file, JSON.stringify(settings), "utf8");
  // Prompt chỉ ASCII, đưa qua stdin để khỏi lỗi trích dẫn
  const prompt = `Read AGENTS.md and ${brief} in the current directory, then carry out that brief exactly on the current git branch (${branch}). ` +
    "Only edit or create files. Do not commit, do not push. When finished, run npm run lint, npm test and npm run build. " +
    "Reply in Vietnamese with a short final report: files changed, results of lint/test/build, what you could not verify.";
  try {
    const args = ["-p", "--model", item.model, "--permission-mode", "acceptEdits", "--settings", file];
    // Windows: claude là file .cmd nên phải qua cmd.exe. Không dùng shell:true, Node tự bọc ngoặc khi đường dẫn có khoảng trắng.
    const [cmd, cmdArgs] = IS_WIN ? ["cmd.exe", ["/d", "/s", "/c", "claude", ...args]] : ["claude", args];
    return await run(cmd, cmdArgs, { input: prompt });
  } finally {
    fs.rmSync(file, { force: true });
  }
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (!o.brief || !o.branch) die("Thieu --brief hoac --branch.");
  if (!fs.existsSync(path.resolve(ROOT, o.brief))) die(`Khong tim thay brief: ${o.brief}`);
  if (["main", "master"].includes(o.branch)) die("Khong duoc lam viec truc tiep tren nhanh main.");
  let chain;
  try { chain = buildChain({ role: o.role, prefer: o.prefer, withAgy: o.withAgy }); } catch (e) { die(e.message); }

  let state = loadCooldown(COOLDOWN_FILE);
  if (o.thu) {
    // --thu không đụng git: chỉ in chuỗi (cây có thể đang sửa dở nên bỏ qua kiểm tra và chuyển nhánh)
    console.log("Chuoi se chay (sau khi loc cooldown):");
    pickRunnable(chain, state, Date.now()).forEach((c, i) => console.log(`  ${i + 1}. ${c.key}`));
    return;
  }

  // Kiểm tra một lần ở đầu: file đã theo dõi không được sửa dở/đã stage (--tiep-tuc thì bỏ qua)
  if (!o.tiepTuc) {
    const goiY = " Commit/stash truoc, hoac chay lai voi --tiep-tuc.";
    if (git(["diff", "--quiet"]).code !== 0) die("Con thay doi chua commit trong file da theo doi." + goiY);
    if (git(["diff", "--cached", "--quiet"]).code !== 0) die("Con thay doi da stage chua commit." + goiY);
  }

  const f = git(["fetch", "origin", "main"]);
  if (f.code !== 0) die("Khong fetch duoc origin/main (kiem tra mang).");
  const exists = git(["rev-parse", "--verify", "--quiet", `refs/heads/${o.branch}`]).code === 0;
  const co = exists ? git(["checkout", o.branch]) : git(["checkout", "-b", o.branch, "origin/main", "--no-track"]);
  if (co.code !== 0) die(`Khong chuyen/tao duoc nhanh ${o.branch}`);

  const runnable = pickRunnable(chain, state, Date.now());

  let done = false;
  for (const item of runnable) {
    console.log(`>>> Chay ${item.key} ...`);
    const before = snapshot();
    const r = item.engine === "agy"
      ? await runAgy(item, o.brief, o.branch)
      : await runClaude(item, o.brief, o.branch);
    const changed = snapshot() !== before;
    const outcome = decideOutcome({ exitCode: r.exitCode, output: r.output, changed });
    if (outcome === "ok") { console.log(`<<< ${item.key} xong.`); done = true; break; }
    if (outcome === "quota") {
      state = markCooldown(state, item.key, Date.now());
      saveCooldown(COOLDOWN_FILE, state);
      console.log(`${item.key} het han muc, chuyen sang phan tu ke tiep...`);
    } else {
      console.log(`${item.key} that bai (ma ${r.exitCode}, ${changed ? "co" : "khong"} thay doi), thu phan tu ke tiep...`);
    }
  }

  console.log("\n=== Trang thai cay lam viec ===");
  console.log(git(["status", "--short"]).out);
  console.log(git(["diff", "--stat"]).out);
  if (!done) {
    console.error("Het chuoi ma chua xong. Luot truoc co the da de lai sua do trong cay lam viec.");
    console.error("Chay lai voi --tiep-tuc de lam tiep, hoac commit/stash truoc khi chay lai.");
    process.exit(1);
  }
  console.log("Viec tiep theo: nguoi review doc diff, chay lai lint/test/build, roi moi commit/push (agent khong commit).");
}

main();
