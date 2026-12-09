# Production deploy — Góc Hợp Âm

Workflow: [Deploy Production](.github/workflows/deploy-production.yml)

## GitHub secrets

Trong GitHub: **Settings → Secrets and variables → Actions → New repository secret**

- `CLOUDFLARE_API_TOKEN`: API token giới hạn trong Cloudflare account sở hữu zone/project. Cần quyền **Account / D1 / Edit**, **Account / Workers Scripts / Edit**, **Account / Cloudflare Pages / Edit** (tùy chính sách giao diện Cloudflare hiện hành).
- `CLOUDFLARE_ACCOUNT_ID`: Account ID của tài khoản Cloudflare chứa D1 và Pages.

Không đưa token vào file, commit, artifact hoặc chat.

## GitHub Actions variables

Mở **Settings → Secrets and variables → Actions → Variables** và khai báo:

- `D1_DATABASE_ID`: ID của database D1 Production hiện đang được Pages binding `DB` sử dụng. Không nhập ID của D1 Local hay placeholder.
- `D1_DATABASE_NAME`: tên đúng của database đó.
- `CLOUDFLARE_PAGES_PROJECT`: tên Pages project đã tồn tại (không tự tạo project mới).

Workflow cố ý không tạo D1 mới. Một database rỗng mới không chứa 3.886 sheet hiện hữu và không phải phương án migration an toàn.

## Điều kiện chạy

Push lên `main` sẽ kích hoạt workflow. Chạy thủ công cần nhập đúng chuỗi `DEPLOY`. Job dùng GitHub Environment `production`; nên bật Required reviewers cho environment này.

Job sẽ kiểm tra baseline trước. Nó dừng nếu không thấy đúng 3.886 hàng trong `sheets`, lưu snapshot trước migration, rồi chạy migration và import idempotent. Nếu repository chưa có file JSON canonical với đúng 3.886 bản ghi, workflow dừng và không bịa dữ liệu. Workflow không xóa hoặc thay thế bảng cũ.

**Lưu ý:** PR hiện có metadata Thánh ca tham chiếu (title/author/source URL), không chứa lời/hợp âm/PDF/video. 1.683 không đồng nghĩa 1.683 sheet có lời/hợp âm.
