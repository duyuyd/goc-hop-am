# Kế hoạch chẩn đoán SEO và lập chỉ mục — Góc Hợp Âm

> Phạm vi: tài liệu kế hoạch và kiểm chứng. Không thay đổi mã chạy, giao diện, IDs bài hát, D1, R2, catalog hoặc nguồn dữ liệu. Không chạy deploy/migration/import trong giai đoạn này.

## 1. Tổng quan hiện trạng cần xác minh

Báo cáo GSC được cung cấp ghi nhận hai vấn đề riêng:
1. `/sitemap.xml` hiển thị “Không xác định / Không thể đọc sơ đồ trang web”, 0 URL được khám phá.
2. GSC chỉ ghi nhận trang chủ được lập chỉ mục, trong khi giao diện hiển thị kho kết nối khoảng 50.906 bài.

Đây là số liệu do báo cáo người dùng cung cấp, chưa phải phép đo được tái xác minh trong tài liệu này.

### Bằng chứng đọc từ mã nguồn nhánh main

- `lib/search-metadata.mjs` khai báo `publicPages` gồm 8 route công khai: `/`, `/thanh-ca`, `/chord-chart`, `/gioi-thieu`, `/ung-dung/`, `/tai-lieu`, `/huong-dan`, `/chinh-sach`.
- Hàm `sitemap(requestUrl)` hiện tạo XML `urlset` từ `Object.keys(publicPages)`; hàm này không truy vấn catalog bài hát.
- Vì vậy, con số 50.906 bài trong giao diện không đồng nghĩa với 50.906 URL hiện diện trong sitemap. Chưa được phép chia sitemap thành các shard bài hát cho đến khi xác minh route canonical và bản ghi có URL hợp lệ.
- README mô tả `/api/catalog` và `/api/reader` là các API truy xuất catalog và nội dung bài hát. README không chứng minh toàn bộ bài đều có trang URL công khai, indexable riêng biệt.

## 2. Mục tiêu

- Xác minh phản hồi thực tế của sitemap trên production (status, redirect, Content-Type, body XML).
- Đối chiếu robots.txt, sitemap, canonical, robots meta và trạng thái HTTP của các route.
- Xác định chính xác URL bài hát công khai, canonical, ổn định, trả 200 và có nội dung có ích.
- Kiểm tra khả năng Google khám phá bằng liên kết HTML `<a href>`, không chỉ dựa trên tìm kiếm client-side.
- Chỉ đề xuất kiến trúc sitemap phù hợp sau khi có dữ liệu thực.

## 3. Lộ trình theo cổng kiểm soát

### Giai đoạn A — Chỉ đọc production

- [ ] GET `/sitemap.xml`; ghi lại status cuối, toàn bộ redirect và Content-Type.
- [ ] Kiểm tra 20 dòng đầu và xác nhận root element là `urlset` hoặc `sitemapindex`, không phải HTML shell.
- [ ] Parse XML và đếm số `<loc>`; xác nhận UTF-8 và các ký tự URL được escape hợp lệ.
- [ ] GET `/robots.txt`; xác nhận dòng Sitemap trỏ tới đúng URL đang chạy.
- [ ] Đối chiếu sitemap URLs với canonical, robots meta, HTTP status và nội dung thực tế.
- [ ] Kiểm tra GSC Live Test cho sitemap và một số URL trang công khai. Không yêu cầu index sitemap.

**Điều kiện qua cổng:** Có bản ghi request/response thực tế, không suy luận từ giao diện trình duyệt.

### Giai đoạn B — Kiểm kê URL bài hát, không đụng dữ liệu

- [ ] Đọc route handler của trang chi tiết bài hát và xác định quy tắc URL.
- [ ] Đọc API catalog/reader ở chế độ GET, xác định schema ID và slug hiện có.
- [ ] Lập thống kê số bản ghi và số URL canonical duy nhất; không ghi lại database.
- [ ] Kiểm tra mẫu URL đại diện: 200, canonical tự trỏ, indexable, nội dung khác biệt và không redirect về trang chủ.
- [ ] Phân loại bản ghi không có slug, trùng URL, thiếu nội dung hoặc không có quyền công khai.

**Điều kiện qua cổng:** Có quy tắc URL được xác nhận từ code và số đếm lấy từ dữ liệu read-only. Không tự tạo slug hoặc đổi ID.

### Giai đoạn C — Chọn cấu trúc sitemap

Chỉ chọn sau khi Giai đoạn B hoàn tất.

- Nếu chỉ có các trang tĩnh công khai, duy trì sitemap trang công khai tương ứng.
- Nếu có các trang bài hát riêng, công khai và indexable thực sự, tạo sitemap index và shard dưới giới hạn Google.
- Mỗi URL phải là HTTPS canonical, trả 200, không noindex, không bị robots.txt chặn.
- Không đưa API, trang đăng nhập, tài khoản, quản trị, URL tìm kiếm query hoặc URL trùng lặp vào sitemap.
- Dùng ngày `lastmod` chỉ khi có timestamp cập nhật thật; không gán ngày hiện tại giả cho toàn bộ URL.
- Kiểm tra XML trước triển khai và xác thực Content-Type trên production sau triển khai.

### Giai đoạn D — Khả năng khám phá và nội dung

- Kiểm tra HTML ban đầu có liên kết crawlable `<a href>` tới các trang ưu tiên hay không.
- Ưu tiên đường dẫn danh mục/phân trang có liên kết HTML thực; không chỉ dùng ô tìm kiếm chạy JavaScript.
- Kiểm tra title, description, canonical và nội dung chính của từng route.
- Không tạo 50.906 trang mỏng hoặc trùng nội dung chỉ để tăng số URL.
- Ưu tiên bài có dữ liệu hoàn chỉnh, hợp âm và nội dung hữu ích, nếu các trang này thực sự tồn tại.

### Giai đoạn E — Triển khai có kiểm soát

Chỉ thực hiện sau khi có kế hoạch được duyệt và bản sao lưu/khôi phục phù hợp:
- Thay đổi giới hạn trong lớp SEO/router/static assets.
- Không thay đổi schema hoặc ghi dữ liệu D1/R2.
- Không đổi IDs, không nhập lại catalog, không di chuyển dữ liệu.
- Không sửa giao diện hiện tại ngoài phạm vi được phê duyệt rõ ràng.
- Deploy bằng workflow phù hợp; không chạy workflow có migration/import trong khi đóng băng dữ liệu.
- Xác minh status, headers, XML, canonical, API bài hát và YouTube sau deploy.

## 4. Sơ đồ phụ thuộc kiểm chứng

```text
GSC báo lỗi sitemap / thiếu trang index
             |
             v
A. Kiểm tra HTTP + XML + robots.txt
             |
             v
B. Xác minh route bài hát + URL canonical + dữ liệu read-only
             |
             v
C. Chốt sitemap phù hợp với URL thật
             |
             v
D. Kiểm tra liên kết HTML + metadata + nội dung
             |
             v
E. Triển khai có kiểm soát + kiểm tra production
```

## 5. Các kết luận chưa được phép đưa ra

- Chưa thể kết luận Google bị kẹt `isPending`; cần dữ liệu Search Console API hoặc báo cáo GSC tương ứng.
- Chưa thể kết luận Cloudflare Pages đang trả HTML thay XML; cần kiểm tra raw response và headers.
- Chưa thể kết luận sitemap vượt 50.000 URL; code hiện tại đang dựng từ 8 public pages.
- Không có căn cứ để khẳng định tên miền `pages.dev` tự nó làm giảm ưu tiên index.
- Không có căn cứ để cam kết Google sẽ index toàn bộ URL sau khi gửi sitemap.

## 6. Checklist nghiệm thu

- [ ] Sitemap trả 200 trực tiếp, không redirect ngoài dự kiến.
- [ ] Content-Type XML đúng; body parse được.
- [ ] Số URL trong sitemap khớp danh sách URL canonical hợp lệ.
- [ ] Mọi URL trong sitemap trả 200 và indexable.
- [ ] Không xuất hiện URL quản trị, tài khoản, API hoặc URL trùng.
- [ ] Trang bài hát có liên kết HTML crawlable và nội dung hữu ích.
- [ ] API catalog/reader, phát YouTube và dữ liệu hiện hữu không bị ảnh hưởng.
- [ ] Không có thay đổi dữ liệu D1/R2 hoặc ID bài hát.
- [ ] Lưu bằng chứng production trước/sau triển khai.

## 7. Tài liệu tham chiếu

- Google Search Central — Build and submit a sitemap: https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap
- Google Search Central — Large sitemaps and sitemap index: https://developers.google.com/search/docs/crawling-indexing/sitemaps/large-sitemaps
- Google Search Central — Crawlable links: https://developers.google.com/search/docs/crawling-indexing/links-crawlable
- Cloudflare Pages — Serving pages: https://developers.cloudflare.com/pages/configuration/serving-pages/
- Cloudflare Pages — Limits: https://developers.cloudflare.com/pages/platform/limits/

---
Tài liệu này là kế hoạch chẩn đoán; không phải xác nhận đã sửa lỗi hoặc đã triển khai production.
