# Góc Hợp Âm – kiểm kê nguồn sheet và độ độc lập

**Phạm vi:** mã nguồn `main` tại commit `c3887f170aeb66065f5ff564bc5c6b8bb26e939c` và các endpoint production đã được kiểm tra ngày 03/12/2026. Đây là kiểm kê mã nguồn/metadata và đường đi của tệp, không phải kết quả sao lưu hoặc xác nhận quyền sở hữu bản quyền.

## 1. Danh mục PDF & MusicXML đang có trong repository

Đọc trực tiếp `public/ban-pho/catalog.json` trên `main` cho thấy 3.886 bản ghi:

| Nguồn | Số bản ghi | Cách mở tệp hiện tại | Tình trạng độc lập |
|---|---:|---|---|
| Wikimedia Commons | 11 | `asset` tương đối trong `public/ban-pho/files/` | Đã có tệp nội bộ trong repository |
| Mutopia Project | 2.124 | Chỉ có metadata/ID; `/api/open-sheet` gọi `mutopiaEdition()` để tìm PDF/ZIP tại nguồn | Chưa có bản sao tệp nội bộ cho phần lớn mục |
| OpenScore Lieder | 1.462 | Trường `file` là URL `raw.githubusercontent.com/OpenScore/Lieder`; API fetch khi mở | Phụ thuộc nguồn ngoài |
| OpenScore StringQuartets | 196 | PDF và các bè là URL `raw.githubusercontent.com/OpenScore/StringQuartets`; API fetch khi mở | Phụ thuộc nguồn ngoài |
| OpenScore Orchestra | 93 | MusicXML và bè giai điệu là URL `raw.githubusercontent.com/MarkGotham/Hauptstimme`; API fetch khi mở | Phụ thuộc nguồn ngoài |
| **Tổng** | **3.886** |  |  |

Như vậy, 3.886 là số mục trong catalog, **không phải 3.886 bộ tệp đã lưu trên máy chủ của chủ dự án**. Trong catalog được đọc từ `main`, chỉ 11 mục Commons có trường `asset` trỏ đến đường dẫn tệp nội bộ. 1.751 mục OpenScore có URL tệp ngoài; 2.124 mục Mutopia cần truy vấn nguồn và tải tệp khi mở. Không được báo cáo toàn bộ kho 3.886 sheet là đã độc lập.

## 2. Các luồng vẫn phụ thuộc Hợp Âm Việt

| Luồng | Mã nguồn | Phụ thuộc hiện tại |
|---|---|---|
| Danh mục bài hát / trang chủ / mới nhất | `lib/music-catalog.mjs`, `app/api/catalog/route.ts` | Lấy HTML danh mục từ `https://hopamviet.vn`; các record trả URL bài hát về nguồn đó |
| Đọc lời và hợp âm | `lib/song-reader.mjs`, `app/api/reader/route.ts` | Lấy từng trang bài hát từ `hopamviet.vn`; có snapshot D1 khi đã được truy cập, không phải kho đầy đủ |
| Tra sheet và phân trang | `lib/music-discovery.mjs`, `public/discovery-options.js`, `lib/source-sheets.mjs` | Dùng `hopamviet.vn/sheet`, danh mục thể loại, trang bài hát và ảnh |
| PDF/ảnh sheet Việt | `lib/source-sheets.mjs`, `app/api/chord-chart/route.ts` và các route liên quan | Một số tệp PDF/JPG/PNG được tải trực tiếp từ `hopamviet.vn/assets/images/sheets/`; cache trong tiến trình là tạm thời, không chứng minh đã có bản sao R2 |

`lib/music-cache.mjs` dùng D1 làm read-through snapshot: khi có bản cache, nó có thể trả bản cũ nếu lần lấy mới thất bại; nếu chưa từng có snapshot thì không thể tự tạo bản sao. Cache không tự thu thập hết danh mục, không biến URL nguồn thành file nội bộ và không phải backup toàn bộ.

## 3. Các nguồn sheet khác đang được khai báo

`public/sheet/sources.mjs` mô tả chế độ **metadata-only federation**. Các nguồn được liệt kê gồm:

- hopam.net
- Hợp Âm Việt (hopamviet.vn)
- Trường Ca
- VN Guitar
- Việt Thương Music Art Academy
- Sheet Nhạc Bách Khoa TPHCM
- Harp Sheet
- Khuyến Nhạc
- Cùng Tập Nhạc
- TOPiano
- Piano Ngọc Diệp
- Mutopia Project
- Musopen
- IMSLP
- OpenScore
- MuseScore
- Wikimedia Commons

Danh sách này là danh bạ nguồn và liên kết trang bản phổ; nó **không có nghĩa** hệ thống đã thu thập/ lưu tệp của tất cả nguồn đó. Ghi chú đầu file nêu rõ trang sheet không phải URL PDF trực tiếp, liên kết tìm kiếm không chứng minh tệp có tồn tại và không có PDF nào được sao chép bởi registry này.

## 4. Quy tắc nhập dữ liệu và bảo toàn phiên bản

Trước khi đưa một tệp vào D1/R2:

1. Xác nhận URL tệp thật, loại MIME, dung lượng và checksum; không chỉ lưu URL trang giới thiệu.
2. Đối chiếu giấy phép và quyền lưu trữ/tái phân phối của **chính tệp đó**. Không suy ra từ việc trang có thể xem công khai.
3. Lưu metadata nguồn, tác giả/người chuyển soạn, giấy phép, URL nguồn, ngày lấy, checksum, ID nội bộ và phiên bản.
4. Dùng khóa object bất biến theo ID + SHA-256 hoặc version ID; bản mới tạo object/phiên bản mới, không ghi đè bản đang phục vụ.
5. Kiểm thử mở tệp qua hostname Góc Hợp Âm trước khi cập nhật liên kết trong catalog.
6. Chỉ xuất bản khi có kiểm định nguồn/giấy phép và kiểm tra nội dung; lỗi nguồn hoặc file rỗng không được thay bản tốt.

Nguồn có HTTP 401/403/429, access challenge, robots disallow hoặc điều khoản không cho phép lưu/tái phân phối phải dừng lại và chuyển sang giấy phép, API, export hoặc sự cho phép chính thức; không vượt chặn truy cập.

## 5. Kế hoạch chuyển sang kho riêng

Ưu tiên theo thứ tự:

1. Bảo toàn database và object thực sự đang có trong backend Sites.
2. Xác định chính xác những bản PDF/ảnh/MusicXML đã có quyền lưu trữ và tệp thật đã được tải.
3. Nhập các bản ghi có license rõ ràng từ Commons/Mutopia/OpenScore theo điều khoản tương ứng; lưu byte vào R2 riêng, không chỉ lưu metadata.
4. Lập một batch có kiểm tra cho các sheet Việt được người dùng sở hữu, được tác giả cấp phép hoặc đã có quyền lưu trữ.
5. Chuyển `/api/open-sheet` và reader sang ưu tiên object nội bộ; fallback nguồn ngoài chỉ dùng cho tài liệu chưa có bản sao hợp lệ và phải hiển thị trạng thái phụ thuộc.
6. Khi nội bộ đầy đủ, chạy bài kiểm thử chặn host ngoài để xác nhận sheet nội bộ vẫn mở.

## 6. Điều chưa được xác nhận

- Cloudflare Dashboard của project Pages `gochopam` hiển thị không có runtime bindings D1/R2. Repository lại khai báo `DB` và `BUCKET` cho backend Sites riêng. Vì vậy Cloudflare Account ID/Pages project ID không xác định được D1 UUID hoặc R2 bucket của backend Sites.
- Bản sao D1/R2 thực tế chưa được tạo trong công việc này; cần xác minh đúng cơ chế export của backend Sites trước.
- Không có kết quả kiểm thử ngắt toàn bộ nguồn ngoài nào được thực hiện trong công việc này.
- Quyền tái phân phối chưa được xác minh cho toàn bộ 3.886 mục; không được coi mọi nguồn OpenScore/Mutopia/website sheet là cùng một giấy phép.

**Nguyên tắc:** giữ giao diện, ID và lịch sử dữ liệu hiện tại; chỉ chuyển tệp khi có bản sao đã xác minh và quyền lưu trữ phù hợp. Không biến một catalog có URL ngoài thành tuyên bố sai rằng kho sheet đã được sao lưu độc lập.
