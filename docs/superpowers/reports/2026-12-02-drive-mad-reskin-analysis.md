# Drive Mad: khả năng reskin bản đang host — 2026-12-02

**Có thể reskin giao diện và có cơ sở kỹ thuật để reskin cả xe/địa hình mà không build lại WASM.** Repo thiếu source engine, nhưng vẫn chứa dữ liệu nội dung game riêng. Việc sửa màu/voxel khác với việc thay renderer, shader architecture hoặc physics engine.

Phân tích này chỉ đọc và trích xuất dữ liệu. Chưa tạo theme mới, repack bản đã sửa, merge hoặc publish R2; chưa xác nhận một bản reskin chạy đúng trên iPhone.

## Những gì đã xác minh trên artifact hiện tại

Nguồn là `michael-nguyen79/drive-mad`, commit Balanced `94c0759f79ba2d7396e215483ed6db1d7de7bff8`. `game.data` dài **717.057 byte**, SHA256 `a47bc6d455d2d1997dd1093a73a046f1353a965eba3e2436baa4e338644d8c63`. Bảng file được đọc từ `index.html`; đã xác minh các vùng byte liên tục, không chồng lấn, phủ hết gói.

Có **249 file**: 218 block stock, 11 resource giao diện, một atlas PNG, một database mặc định, hai payload game, một danh sách game và 15 WAV. Trong số đó:

- `/assets/atlas.png`: PNG RGBA **2048×2048**, 251.547 byte. Đã mở ảnh và thấy các biểu tượng pause/play/help, chữ số và thành phần UI. Đây không phải bộ ảnh rời của xe/đường.
- `/assets/views/select_level.html`, `common.css`, `common.js`, `baloo2.woff`: giao diện web thực, có thể xử lý tại build hoặc lúc tạo iframe menu. Hàm `webViewOpen()` đọc HTML từ virtual filesystem; adapter hiện đã chuyển các URL/font/menu sang release local.
- `/assets/games/5F084A0BCE06B710`: **50.618 byte zlib**, giải nén thành **969.173 byte**, header version 30, tên Drive Mad, tác giả Martin Magni.
- Inspector chỉ đọc đã duyệt **169 raw prefab**, gồm **100 bản ghi level**, **69 bản ghi có voxel**, 121 block grid và tổng 1.211 connection. Parser tiêu thụ đúng toàn bộ 969.173 byte, không còn byte thừa. Số raw record không có nghĩa là có 69 asset hình độc lập: prefab có thể dùng group hoặc tham chiếu chung.
- Có các nhãn `Car Middle` (raw ID 697), `Car Front` (709), `Car Back` (723), nhiều `Wheel`/`Tire`; các bản ghi đó chứa dữ liệu voxel. Ba phần thân xe dùng nhiều màu index 20, phù hợp Yellow trong bảng enum đối chiếu. Tên asset là manh mối; chưa trace toàn bộ tham chiếu xe qua mọi level.

Đối chiếu cấu trúc bằng source thư viện cộng đồng tại tree `28e0ab01099a49c68a6070f9621c2666c9defebb`: [RawGame](https://github.com/BitcoderCZ/Fancade_Loader_Lib/blob/28e0ab01099a49c68a6070f9621c2666c9defebb/src/BitcoderCZ.Fancade/Raw/RawGame.cs), [RawPrefab](https://github.com/BitcoderCZ/Fancade_Loader_Lib/blob/28e0ab01099a49c68a6070f9621c2666c9defebb/src/BitcoderCZ.Fancade/Raw/RawPrefab.cs), [PrefabType](https://github.com/BitcoderCZ/Fancade_Loader_Lib/blob/28e0ab01099a49c68a6070f9621c2666c9defebb/src/BitcoderCZ.Fancade/PrefabType.cs). Đây là source công cụ format bên thứ ba, không phải source engine chính chủ. Không chạy thư viện tải về, không decompile WASM, không thay các flag editability. Các số liệu trên đến từ inspector local, không phải REA Evidence.

## Mức độ reskin

| Nội dung | Khả năng với artifact hiện có | Phần cần xử lý |
| --- | --- | --- |
| Cover, loading, tên hiển thị, màu/font/menu HTML | Khả thi, ít ảnh hưởng gameplay | Adapter HTML/CSS/font/ảnh, giữ nguyên các callback/ID mà game dùng |
| Nút HUD pause/play/help, số và icon trong canvas | Khả thi về asset | Sửa atlas giữ kích thước, vùng UV, alpha và vị trí sprite; thay CSS không đổi các icon này |
| Âm thanh động cơ, nút, va chạm | Có resource WAV riêng | Thay đúng resource, kiểm tra format/mức âm/dung lượng và repack |
| Màu xe, bánh, địa hình | Có cơ sở rõ từ dữ liệu voxel đã đọc | Chỉ sửa index màu trong vùng voxel của prefab đã xác định; không replace byte toàn file |
| Hình dáng xe hoặc vật trang trí | Có dữ liệu voxel, cần công cụ/editor và kiểm tra sâu hơn | Hình học, nhóm block, tham chiếu, collider, glue có thể liên quan gameplay |
| Xe kiểu mesh/FBX/GLB tùy ý, PBR hoặc renderer khác | Chưa có đường hỗ trợ trong bundle này | Không thể coi như thay một PNG hoặc import mesh vào project Unity/Three.js |

Palette nội dung chuẩn có **33 màu**. Vì vậy chọn lại các màu có sẵn là hướng đã có căn cứ; RGB tùy ý cho từng vật liệu trong bản standalone chưa được xác minh. CSS của menu vẫn có thể dùng RGB tùy ý. [Palette chính thức](https://www.fancade.com/wiki/Color_palette)

## Hướng ít tác động gameplay nhất

Ưu tiên **reskin ở build time**: đổi UI/atlas và đổi màu trên những prefab cần thiết. Giữ WASM, voxel occupancy, collider, group/ID, block grid, connection, script setting, timing và save schema. Ví dụ có thể lập mapping sắc vàng của thân xe sang các sắc xanh có sẵn, thay vì đổi toàn bộ palette chung và vô tình đổi cả cảnh.

Byte voxel chứa cả color và attribute: source đối chiếu dùng mask `0x7f` cho color và `0x80` cho attribute. Recolor phải giữ attribute và các vùng trống; không sửa byte logic hoặc màu zero thành đặc. Hướng này giảm nguy cơ đổi hình khối/glue, nhưng vẫn cần kiểm tra bằng game thật trước khi tuyên bố giữ nguyên gameplay. [PrefabSegment](https://github.com/BitcoderCZ/Fancade_Loader_Lib/blob/28e0ab01099a49c68a6070f9621c2666c9defebb/src/BitcoderCZ.Fancade/PrefabSegment.cs)

Adapter hiện xác minh SHA256 của gói gốc và trích resource bằng offset. Khi asset thay đổi kích thước, pipeline phải tạo lại bảng `start/end` của **mọi file phía sau**, `remote_package_size` và artifact checksum. Cần giữ nguyên kiểm tra nguồn gốc gói đầu vào, rồi tạo artifact đầu ra có digest riêng. Không ghi đè một release đã publish hoặc tắt các checksum để thay asset.

Không cần thêm recolor mỗi frame hoặc CSS filter cho toàn canvas. Nếu chỉ thay dữ liệu asset trước khi chạy và giữ nguyên hình khối/texture size, dự kiến chi phí render gần như giữ nguyên; đây là kỳ vọng kiến trúc, **chưa có benchmark bản reskin**. Reskin không tự giải quyết vấn đề FPS trước đó.

## Editor chính chủ và phạm vi chưa xác minh

[Drive Mad Kit](https://play.fancade.com/5D12154239F9DCE1) là project nội dung editable riêng. Editor hỗ trợ repaint, sửa voxel và logic; export/import trao đổi project, không trao đổi source engine. Chưa xác minh Kit chứa đủ campaign 100 level của payload local hoặc có thể thay thẳng vào bundle này. Xem [nghiên cứu editor](2026-12-02-drive-mad-reskin-editor-research.md) và [Fancade Web](https://www.fancade.com/wiki/Fancade_Web).

Phân tích hiện tại chứng minh resource đọc được và xác định đường reskin khả thi. Những bước chưa làm là roundtrip serializer giữ version/unknown fields, repack một theme cụ thể, xác nhận các prefab dùng chung, kiểm tra visual/main/shadow qua nhiều level, gameplay/save/fullscreen và iPhone. Không cam kết thay đổi hình dáng vẫn giữ nguyên physics khi chưa có các kiểm tra đó.

Evidence nằm trong [thư mục phân tích](2026-12-02-drive-mad-reskin/): `inventory.json`, `content-summary.json`, `ui-atlas.png`, `inspect-content.py`. Inspector nhận hai đối số: file game zlib đã trích và thư mục output mới; chỉ ghi JSON phân tích, không ghi lại game hoặc sửa pack.
