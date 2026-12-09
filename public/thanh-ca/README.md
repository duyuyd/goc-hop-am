# Thư viện Thánh ca Công giáo — Góc Hợp Âm

## Bộ dữ liệu metadata thực đã nhập

Nguồn: https://cms.vulehuan.com/vi/tai-nguyen/thanh-ca

Snapshot `data/thanh-ca/real-hymns.json` được trích xuất từ 94 trang danh mục và 9 trang chi tiết cuối. Snapshot có 1.683 bản ghi metadata, mỗi bản ghi chứa title, author, source ID và canonical URL. Các mục cùng tên nhưng khác tác giả/ID/URL được giữ riêng.

**Đây là metadata tham chiếu, không phải 1.683 file lời/hợp âm.** Nguồn ghi quyền tác phẩm thuộc tác giả/chủ sở hữu và không chuyển nhượng. Bộ import không sao chép lời bài hát, hợp âm, PDF, bản phối, video hoặc bản ghi âm. Trường lyrics, chords, pdf_url, youtube_url để trống; rights_status=metadata-reference-only; review_state=metadata-only. Mỗi mục liên kết về trang gốc.

## Fetch và import

- `scripts/fetch-real-hymns.ts`: crawler kiểm tra đủ trang, unique URL và tổng nguồn, dùng khi môi trường chạy truy cập trực tiếp host nguồn.
- `data/thanh-ca/real-hymns.json`: snapshot metadata thực đã xác minh và versioned cùng mã nguồn. GitHub runner bị nguồn chặn fetch trực tiếp ở lần thử trước nên workflow kiểm tra snapshot thay vì bỏ qua nguồn.
- `scripts/bulk-import-thanh-ca.ts`: nhập theo lô vào D1 Local, upsert theo slug với `ON CONFLICT(slug) DO UPDATE`, bảo toàn lời/hợp âm/PDF/YouTube đã biên tập trước đó.
- `drizzle/0006_thanh_ca_library.sql`: D1 schema cho hymns, authors, topics, versions và FTS5.
- `app/api/hymns/route.ts`: tìm kiếm không dấu và phân trang.

Chạy local:

```sh
npx tsx scripts/bulk-import-thanh-ca.ts --input data/thanh-ca/real-hymns.json --db thanh-ca-test --config wrangler.bulk-import.toml
```

GitHub Actions dùng D1 Local cô lập, không chạm database production. Workflow xác thực 1.683 mục, chạy migration, import, truy vấn SQL COUNT độc lập và upload artifact `thanh-ca-real-source-data` gồm JSON snapshot và SQL proof.

## Phân loại Phụng vụ

Taxonomy có mùa Vọng, Giáng Sinh, Thường Niên, Chay, Tuần Thánh, Phục Sinh; vị trí trong Thánh lễ; chủ đề Đức Mẹ, Thánh Giuse, các Thánh, Thánh Thể, cầu nguyện và nhiều chủ đề khác. Danh sách nguồn không cung cấp đủ phân loại cho mọi bài, nên không tự gán mùa/vị trí khi chưa đối chiếu. Các phân loại đó cần được bổ sung từ trang chi tiết hoặc nguồn phụng vụ có căn cứ.

## Bảo toàn

- Không đổi ID/slug/URL của bài hát hiện tại.
- Không ghi vào D1/R2 production.
- Không sửa catalog-seed.json, community_songs, songs hay player YouTube.
- Không dùng URL tạm của PDF/audio.
- Không xóa bản ghi chỉ vì nguồn tạm lỗi.
- Số lượng import phải lấy từ SQL COUNT, không lấy từ số nguồn công bố.