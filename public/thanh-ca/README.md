# Thư viện Thánh ca Công giáo — Góc Hợp Âm

## Mục tiêu

Đây là kho metadata riêng của Góc Hợp Âm dành cho thánh ca Việt Nam và thánh ca Công giáo. Kho này được thiết kế để không phụ thuộc vào catalog hoặc HTML của Hợp Âm Việt. Việc bổ sung kho không thay thế, ghi đè hoặc đổi định danh các bài hiện hữu.

## Phạm vi phân loại

- Năm Phụng vụ: Mùa Vọng, Giáng Sinh, Thường Niên, Chay, Tuần Thánh, Phục Sinh và các lễ trọng.
- Vị trí trong Thánh lễ: nhập lễ, đáp ca, tung hô Tin Mừng, dâng lễ, hiệp lễ, tạ lễ và kết lễ.
- Chủ đề: Đức Mẹ, Thánh Giuse, các Thánh, Chúa Giêsu, Chúa Thánh Thần, Thánh Thể, cầu nguyện, tạ ơn, sám hối, ơn gọi, gia đình, thiếu nhi, truyền giáo, an táng và sinh hoạt cộng đoàn.
- Tín dụng: nhạc sĩ, tác giả lời, dịch giả, người chuyển soạn và nguồn bản văn/bản nhạc.

## Cấu trúc dữ liệu

- `taxonomy.mjs`: mã và nhãn phân loại; không chứa tác phẩm có bản quyền.
- `catalog.json`: catalog độc lập, hiện bắt đầu rỗng.
- Mỗi bản ghi cần có `id` ổn định, `title`, thông tin người sáng tác, phân loại, trạng thái kiểm duyệt, nguồn và quyền sử dụng.
- Hợp âm/lời, video và tệp đính kèm là dữ liệu riêng; chỉ lưu khi có quyền hoặc giấy phép phù hợp. Metadata và URL video không đồng nghĩa với quyền sao chép bản ghi âm.

## Mẫu bản ghi

```json
{
  "id": "tc-vi-du-ma-bai",
  "title": "Tên thánh ca",
  "subtitle": "",
  "composers": ["Tên nhạc sĩ"],
  "lyricists": ["Tác giả lời"],
  "translators": [],
  "seasons": ["mua-vong"],
  "massPositions": ["nhap-le"],
  "topics": ["loi-chua", "cau-nguyen"],
  "tags": [],
  "language": "vi",
  "key": null,
  "tempo": null,
  "timeSignature": null,
  "lyrics": null,
  "chords": null,
  "youtube": [],
  "sources": [
    {"name": "Nguồn đã đối chiếu", "url": "https://example.org/song-reference"}
  ],
  "rights": {
    "lyrics": "permission-required",
    "music": "permission-required",
    "arrangement": "permission-required",
    "recording": "link-only",
    "evidence": "",
    "verifiedAt": null
  },
  "reviewState": "draft",
  "reviewNotes": ""
}
```

Ví dụ chỉ minh họa cấu trúc, không phải một tác phẩm thật và không được xuất bản nguyên trạng.

## Quy trình đưa bài vào thư viện

1. Kiểm tra tên bài, tác giả nhạc, tác giả lời, bản dịch và các phiên bản trùng tên.
2. Kiểm tra mùa Phụng vụ/vị trí Thánh lễ theo nguồn phụng vụ đáng tin cậy; không tự suy luận chỉ từ tiêu đề.
3. Lưu URL nguồn chính xác và bằng chứng quyền sử dụng cho từng thành phần: lời, nhạc, bản phối, bản thu và ảnh.
4. Nhập metadata ở trạng thái `draft`; kiểm tra dấu tiếng Việt, tìm kiếm có/không dấu và trùng lặp.
5. Đối chiếu bản nhạc/hợp âm độc lập. Không tự tạo hợp âm và gắn nhãn là bản chuẩn.
6. Chỉ xuất bản khi quyền sử dụng đã được rà soát và nội dung âm nhạc đã được kiểm tra.

## Nguyên tắc an toàn dữ liệu

- Không sửa `public/catalog-seed.json`, D1, R2, `songs`, `community_songs` hoặc registry hiện tại trong giai đoạn này.
- Không đổi ID, slug hay URL của bất kỳ bài hát hiện có nào.
- Không thay đổi component, API hoặc logic nhúng/phát YouTube.
- Không dùng nội dung cache từ nhà cung cấp bên ngoài làm bằng chứng quyền sở hữu hoặc giấy phép.
- Khi đồng bộ, chỉ thêm/cập nhật các bản ghi trong namespace Thánh ca theo ID riêng; không xóa bài khi nguồn tạm thời mất kết nối.
- Giữ lại lịch sử thay đổi và bản sao catalog trước mỗi lần nhập hàng loạt.

## Trạng thái

Giai đoạn đầu chỉ thêm taxonomy và catalog rỗng độc lập. Đây chưa phải thư viện đã có đầy đủ lời, hợp âm hoặc video. Cần nguồn được cấp phép/cho phép và quy trình kiểm duyệt để nạp dữ liệu thật.
