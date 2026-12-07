# GB HotDog POS — Hệ thống Quản lý Bán hàng & Kho Nguyên liệu

Ứng dụng web quản lý bán hàng POS, tồn kho nguyên liệu, điểm bán (quầy hàng), phân ca nhân viên, tạo mã **VietQR** động cho từng hoá đơn và báo cáo doanh thu chuỗi **GB HotDog**.

## Tính năng chính
- **Menu & Định giá**: Thêm/sửa/xoá món, tải ảnh, cấu hình giá bán và định lượng nguyên liệu tự trừ kho.
- **Điểm bán (Quầy hàng)**: Quản lý địa chỉ, trạng thái hoạt động/nghỉ, danh sách nhân viên & quản lý quầy, doanh thu theo ngày.
- **Nhập / Xuất kho & Tồn kho 16+ nguyên liệu**: Nhập kho tổng, chuyển từ kho tổng sang quầy, nhập/xuất tại quầy (ghi nhận thời điểm và người thực hiện), tồn kho tổng hợp & biểu đồ ngày/tháng/năm.
- **POS & Hoá đơn bán lẻ + VietQR**: Chỉnh sửa bill nháp trước khi xuất; hoá đơn đã xuất không thể xoá (chỉ đổi trạng thái: Chưa thanh toán / Đã thanh toán / Đã huỷ); tự động sinh mã **VietQR** chứa tài khoản ngân hàng + số tiền + mã hoá đơn.
- **Báo cáo Doanh thu**: Tổng hợp toàn chuỗi, theo quầy, theo ca, theo nhân viên; biểu đồ ngày/tháng/năm.
- **Phân quyền 3 cấp**: `Admin`, `Quản lý quầy`, `Nhân viên` (hỗ trợ Admin reset mật khẩu về `"1"` và nhân viên tự đổi mật khẩu).

## Cài đặt & Chạy nội bộ (Server + Tailscale)
Xem hướng dẫn chi tiết trong [DEPLOY.md](./DEPLOY.md).

```bash
cp .env.example .env   # điền thông tin MySQL của bạn
npm run install:all
npm run build
npm start
```

## Triển khai trên Vercel
Dự án đã cấu hình sẵn `vercel.json` (Vercel Services: `client` + `server`). Khi triển khai trên Vercel, cấu hình các biến môi trường MySQL Cloud (TiDB Cloud, Aiven, Railway, v.v.):
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`
- `JWT_SECRET`
