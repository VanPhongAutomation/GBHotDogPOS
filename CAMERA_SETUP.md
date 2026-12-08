# Hướng dẫn tích hợp Camera IP với MediaMTX + Tailscale cho GB HotDog

Mô hình chuẩn cho hệ thống của bạn:
- **Lưu trữ video**: Thẻ nhớ microSD gắn trực tiếp trên từng camera IP (`record: no` trên MediaMTX → không tốn ổ cứng máy chủ).
- **Máy chủ ở nhà (Windows/Linux)**: Chạy **GB HotDog (`:3005`)** + **MediaMTX (`:8889` WebRTC / `:8888` HLS / `127.0.0.1:9997` API)** + **Tailscale**.
- **Mỗi điểm bán (Quầy)**: Camera IP nối mạng LAN của quầy; máy bán hàng (hoặc Mini PC / Router Tailscale) tại quầy bật **Tailscale Subnet Router** (`--advertise-routes=192.168.x.0/24`) để máy chủ ở nhà đọc được luồng RTSP của camera qua đường hầm Tailscale mã hoá.
- **On-Demand Streaming (`sourceOnDemand: yes`)**: MediaMTX chỉ kéo băng thông từ camera khi có Admin hoặc Quản lý mở màn hình **Giám sát Camera**, tắt tab sau 20 giây sẽ tự ngắt để tiết kiệm 4G/Wi-Fi của quầy!

---

## Bước 1: Cài đặt MediaMTX trên máy chủ ở nhà
1. Tải bản mới nhất từ: https://github.com/bluenviron/mediamtx/releases (Windows chọn file `mediamtx_v..._windows_amd64.zip`).
2. Giải nén vào thư mục, ví dụ `C:\mediamtx\`.
3. Copy file mẫu [mediamtx/mediamtx.example.yml](./mediamtx/mediamtx.example.yml) vào `C:\mediamtx\mediamtx.yml` (hoặc xuất trực tiếp từ web app GB HotDog ở Bước 3).

---

## Bước 2: Thiết lập Camera IP & Tailscale Subnet Router tại mỗi quầy
1. Trong cài đặt camera IP (TP-Link Tapo, Hikvision, Dahua, Imou, Ezviz...):
   - Bật **RTSP / ONVIF**, chọn chuẩn nén **H.264** (khuyên dùng **Sub-stream** 480p–720p cho luồng xem lưới).
   - Đặt IP nội bộ cố định (DHCP Reservation) trên router của quầy (VD: Quầy 1 dùng dải `192.168.10.x`, Quầy 2 dùng `192.168.20.x` để không bị trùng IP giữa các quầy!).
2. Trên máy bán hàng (hoặc thiết bị chạy Tailscale) tại Quầy 1, bật Subnet Router:
   ```bash
   tailscale up --advertise-routes=192.168.10.0/24
   ```
   Sau đó vào **Tailscale Admin Console** → **Machines** → **Edit route settings** → bật chấp nhận subnet route đó.
3. Trên máy chủ ở nhà, kiểm tra đã ping được IP camera của quầy (VD: `ping 192.168.10.51`).

---

## Bước 3: Khai báo Camera trong web app GB HotDog
1. Đăng nhập tài khoản **Admin** → vào mục **Giám sát Camera** → bấm **+ Thêm Camera**.
2. Chọn **Điểm bán**, đặt **Stream Path** (VD: `quay1-cam1`), nhập **Link RTSP** của camera, chọn chế độ phát **WebRTC WHEP** (khuyên dùng).
3. Chọn 1 trong 2 cách cập nhật sang MediaMTX:
   - **Cách nhanh (không cần khởi động lại MediaMTX)**: Chạy sẵn `mediamtx.exe` với `api: yes` (`127.0.0.1:9997`), rồi bấm nút **Đồng bộ MediaMTX** ngay trên giao diện GB HotDog!
   - **Cách dùng file cấu hình**: Bấm nút **Tải mediamtx.yml**, chép đè vào `C:\mediamtx\mediamtx.yml` rồi chạy `mediamtx.exe`.

---

## Bước 4: Mở cổng Firewall nội bộ trên máy chủ (cho mạng Tailscale)
Đảm bảo Windows Firewall trên máy chủ cho phép các cổng sau trên mạng **Tailscale / Private**:
- `3005/TCP`: Web app & API GB HotDog (bao gồm proxy WebRTC WHEP `/api/cameras/:id/whep`).
- `8189/UDP`: Luồng video WebRTC từ MediaMTX tới trình duyệt.
- `8889/TCP` *(tuỳ chọn nếu dùng chế độ Iframe)* và `8888/TCP` *(tuỳ chọn nếu dùng HLS)*.

> **Phân quyền bảo mật tự động:**
> - **Admin**: Thêm/sửa/xoá camera, tải `mediamtx.yml`, đồng bộ MediaMTX, xem tất cả quầy.
> - **Quản lý quầy**: Chỉ xem được camera của **đúng quầy mình quản lý** (không thấy link RTSP & mật khẩu camera).
> - **Nhân viên**: Không có quyền truy cập mục Camera.
