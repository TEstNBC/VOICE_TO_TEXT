// Chốt chặn tự động: Claude định dừng thì chạy lint, test, build. Lỗi thì bắt sửa tiếp.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
process.chdir(root);
if (!existsSync('package.json')) process.exit(0); // chưa có project

let input = {};
try { input = JSON.parse(readFileSync(0, 'utf8')); } catch {}

const BO_QUA = new Set(['node_modules', '.next', '.git', '.claude', '.agents', '.codex', 'docs', 'assets', 'data', 'tmp', 'downloads', 'drizzle']);
// Lấy thời điểm sửa file mới nhất, để không build lại khi code không đổi
function moiNhat(dir) {
  let max = statSync(dir).mtimeMs;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (BO_QUA.has(e.name) || e.name === 'next-env.d.ts') continue;
    const p = join(dir, e.name);
    max = Math.max(max, e.isDirectory() ? moiNhat(p) : statSync(p).mtimeMs);
  }
  return max;
}
const STATE = '.claude/.kiem-tra.json';
let st = { pass: 0, lan: 0 };
try { st = JSON.parse(readFileSync(STATE, 'utf8')); } catch {}
if (!input.stop_hook_active) st.lan = 0;
const luu = () => writeFileSync(STATE, JSON.stringify(st));

if (moiNhat('.') <= st.pass) process.exit(0);

const scripts = JSON.parse(readFileSync('package.json', 'utf8')).scripts || {};
for (const ten of ['lint', 'test', 'build']) {
  if (!scripts[ten]) continue;
  try {
    execSync(`npm run ${ten}`, { stdio: 'pipe' });
  } catch (e) {
    const log = `${e.stdout || ''}\n${e.stderr || ''}`.slice(-4000);
    st.lan += 1; luu();
    if (st.lan > 3) { // tránh lặp vô hạn
      console.log(JSON.stringify({ systemMessage: `"npm run ${ten}" vẫn lỗi sau 3 lần sửa. Cần bạn xem.` }));
      process.exit(0);
    }
    console.error(`"npm run ${ten}" bị lỗi, hãy sửa nguyên nhân:\n${log}`);
    process.exit(2); // mã 2 = không cho Claude dừng
  }
}
st = { pass: Date.now(), lan: 0 };
luu();
