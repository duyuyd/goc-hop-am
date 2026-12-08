# Thư viện Thánh ca Công giáo — Góc Hợp Âm

## Nguồn dữ liệu đầu vào đã xác minh

Nguồn đầu tiên cho ingest metadata là danh mục công khai:
- Tên: Thánh ca Công giáo — Vũ Lê Huân
- URL: https://cms.vulehuan.com/vi/tai-nguyen/thanh-ca
- Trang nguồn công bố tổng quan 1.683 thánh ca tại thời điểm kiểm tra.
- Trang danh sách hiển thị tên bài, tác giả và đường dẫn tới trang chi tiết; trang chi tiết có thể công bố chủ đề, tác giả và liên kết PDF.

Bộ nhập chỉ lưu metadata tham chiếu: tiêu đề, tên tác giả được hiển thị cùng tiêu đề, URL trang nguồn, nguồn và thời điểm thu thập. Không tải hoặc sao chép lời bài hát, giai điệu, PDF, bản phối hay bản ghi âm.

## Điều kiện quyền sử dụng

Trang chi tiết nguồn thông báo tác phẩm do tác giả/chủ sở hữu giữ quyền; trang chia sẻ nội dung phục vụ học tập/luyện tập cá nhân và sử dụng phi lợi nhuận trong phụng vụ; có yêu cầu không sử dụng thương mại và không sửa lời/giai điệu/tiêu đề, đồng thời cho phép chủ sở hữu yêu cầu gỡ. Điều này không phải giấy phép mở hay quyền tái phân phối toàn bộ tác phẩm.

Vì vậy mỗi bản ghi nhập được đánh dấu:
- `rights_status=metadata-reference-only`
- `review_state=metadata-only`
- `lyrics` và `chords` rỗng; `pdf_url` và `youtube_url` null.

Góc Hợp Âm chỉ tạo bản ghi metadata và liên kết về nguồn gốc. Muốn lưu lời, hợp âm, PDF hoặc audio cần giấy phép hoặc sự cho phép riêng đối với đúng thành phần đó. Không được hiểu việc trang nguồn cho tải PDF miễn phí là giấy phép cho website khác sao chép/host lại.

## Phân loại

Taxonomy có mùa Phụng vụ, vị trí trong Thánh lễ và chủ đề. Nguồn danh sách không cung cấp đầy đủ phân loại cho tất cả bài nên bộ nhập KHÔNG tự gán mùa hoặc vị trí dựa trên tên. Các bài chưa được đối chiếu ở mức chi tiết sẽ để topic trống.

## Mô hình dữ liệu D1

- `hymns`: một tác phẩm/nguồn tham chiếu ổn định, slug duy nhất.
- `hymn_authors`, `hymn_topics`: danh mục tác giả/chủ đề.
- `hymn_versions`: các bản chuyển tông/bản soạn khác nhau; chỉ thêm nội dung khi có quyền.
- `hymns_fts`: SQLite FTS5, cập nhật bằng trigger.
- `search_vector`: chuỗi đã chuẩn hóa dấu tiếng Việt do trigger SQLite tạo; không phải kiểu PostgreSQL `tsvector`.

## Nhập và kiểm tra

```sh
npx tsx scripts/fetch-real-hymns.ts --out data/thanh-ca/real-hymns.json
npx tsx scripts/bulk-import-thanh-ca.ts --input data/thanh-ca/real-hymns.json --db thanh-ca-test --config wrangler.bulk-import.toml
```

CI dùng D1 Local (Wrangler) để chạy migration, nhập lô và truy vấn COUNT. Artifact `thanh-ca-real-source-data` chứa JSON metadata thô đã dùng cho lần nhập và file proof. Số lượng được log từ truy vấn D1 thực tế; không hardcode số 1.683.

## Nguyên tắc an toàn

- Không sửa D1 production hoặc R2 production từ workflow CI.
- Không xóa bài khi nguồn tạm thời không phản hồi.
- Không đổi ID/slug/URL của các bài hiện có.
- Không thay đổi player, YouTube, SheetRenderer, catalog hiện tại hoặc API hiện hữu.
- Upsert theo slug chỉ cập nhật metadata nguồn; không xóa lời/hợp âm/PDF/YouTube do biên tập viên hợp lệ đã bổ sung.
- Mỗi bản ghi cần giữ URL nguồn, nguồn tên rõ ràng và trạng thái quyền.
