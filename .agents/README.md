# Cấu hình Sinh Tự động cho Antigravity (`.agents/`)

Thư mục này chứa các tệp `rules/` và `skills/` được **sinh tự động** từ nguồn gốc duy nhất `.claude/` bằng lệnh:

```bash
npm run ai:sync
```

- Không sửa tay các tệp có gắn nhãn `AUTO-GENERATED` trong `.agents/rules/` và `.agents/skills/`.
- Khi cần cập nhật luật đặt file hoặc skill, hãy sửa tại `.claude/rules/docs/` hoặc `.claude/skills/` rồi chạy lại `npm run ai:sync`.
