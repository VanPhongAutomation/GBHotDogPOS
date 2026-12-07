# Hướng dẫn triển khai GB HotDog trên máy chủ (kết nối Tailscale)

Ứng dụng được thiết kế theo mô hình **Single Server (1 tiến trình Node.js duy nhất)**:
- Express API + giao diện React đã build (`client/dist`) + ảnh sản phẩm (`server/uploads`) đều phục vụ chung trên **1 cổng duy nhất (`PORT=3005`)**.
- Lắng nghe mặc định trên `0.0.0.0:3005` để các máy bán hàng (PC, iPad, điện thoại, máy POS) trong mạng **Tailscale** truy cập trực tiếp.
- Khi khởi động, server tự động tạo database `gb_hotdog`, khởi tạo toàn bộ bảng MySQL và nạp dữ liệu mẫu ban đầu nếu CSDL còn trống.

---

## 1. Yêu cầu trên máy tính Server
- **Node.js** phiên bản `>= 18` (khuyên dùng v20 hoặc v22 LTS).
- **MySQL 8.0** đang chạy trên máy server.
- (Khuyên dùng) **PM2** (`npm install -g pm2`) để ứng dụng tự chạy ngầm và tự khởi động lại khi reboot server.

---

## 2. Cấu hình biến môi trường (`.env`)
Sao chép file `.env.example` thành `.env` (hoặc chỉnh sửa `.env` sẵn có):

```env
PORT=3005
HOST=0.0.0.0
NODE_ENV=production
JWT_SECRET=thay_doi_chuoi_bi_mat_dai_tai_day

DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=gb_hotdog
DB_USER=root
DB_PASSWORD='your_mysql_password'
```

> **Lưu ý quan trọng:** Mật khẩu MySQL có chứa ký tự `#` nên **bắt buộc đặt trong dấu nháy đơn `'...'`** trong file `.env`.

---

## 3. Cài đặt & Build (chỉ chạy 1 lần khi cài trên server mới)
Mở Terminal / Command Prompt tại thư mục dự án `GBHotDog`:

```bash
npm run install:all
npm run build
```

---

## 4. Chạy Server

### Cách A: Chạy nhanh trên Windows
Nhấp đúp vào file `start-server.bat` hoặc chạy lệnh:
```bash
npm start
```

### Cách B: Chạy ngầm 24/7 với PM2 (Khuyên dùng cho Server)
```bash
npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
```
*(Trên Windows có thể dùng `pm2-windows-startup`, trên Linux chạy `pm2 startup` để tự bật cùng hệ điều hành.)*

---

## 5. Kết nối máy bán hàng qua Tailscale
1. Cài đặt và đăng nhập **Tailscale** trên máy Server và các máy bán hàng tại quầy.
2. Lấy địa chỉ IP Tailscale của máy Server (ví dụ `100.x.y.z`, xem bằng lệnh `tailscale ip -4`).
3. Mở cổng `3005` (TCP Inbound) trên Windows Firewall nếu cần (cho phép interface Tailscale hoặc Private network).
4. Trên máy bán hàng tại quầy, mở trình duyệt (Chrome/Edge/Safari) truy cập:
   ```
   http://100.x.y.z:3005
   ```
5. Có thể bấm **"Add to Home Screen" / "Install App"** trên trình duyệt máy POS/tablet để mở toàn màn hình như app riêng.

---

## 6. Tài khoản mặc định ban đầu
| Vai trò | Tên đăng nhập | Mật khẩu | Ghi chú |
|---|---|---|---|
| **Admin** | `admin` | `admin123` | Toàn quyền quản trị chuỗi, menu, quầy, kho tổng, người dùng |
| **Quản lý Quầy 1** | `quanly1` | `123456` | Bán hàng, báo cáo & kho Quầy 1, assign ca nhân viên Quầy 1 |
| **Nhân viên Quầy 1** | `nhanvien1` | `123456` | Bán hàng POS, sửa bill nháp, đổi trạng thái/huỷ hoá đơn |
| **Quản lý Quầy 2** | `quanly2` | `123456` | Quản lý Quầy 2 |
| **Nhân viên Quầy 2** | `nhanvien2` | `123456` | Nhân viên Quầy 2 |

> **Khuyến nghị:** Sau khi triển khai thực tế, hãy đăng nhập `admin` để đổi mật khẩu mạnh và chỉnh sửa/tạo lại danh sách quầy & nhân sự thực tế. Khi Admin bấm **Reset MK về "1"**, nhân viên đăng nhập bằng mật khẩu `1` sẽ được hệ thống yêu cầu tự đặt lại mật khẩu mới.
