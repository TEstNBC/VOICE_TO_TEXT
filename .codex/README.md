# Cấu hình Agent Sinh Tự động cho Codex (`.codex/`)

Các tệp `.codex/agents/*.toml` được **sinh tự động** từ `.claude/agents/*.md` bằng lệnh:

```bash
npm run ai:sync
```

- Không sửa tay các tệp `.toml` trong `.codex/agents/`. Hãy sửa tệp nguồn tại `.claude/agents/` rồi chạy `npm run ai:sync`.
