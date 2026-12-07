# Quản Lý Quỹ Cầu Lông (React + Vite + Google Sheets)

Web app **Quản lý Quỹ Cầu Lông** kết nối trực tiếp **2 chiều** với **Google Sheet** thông qua **Google Apps Script Web App (`/exec`)** — không cần server/backend riêng, tránh lỗi CORS preflight bằng `Content-Type: text/plain;charset=utf-8`, bảo mật bằng `VITE_API_TOKEN`, và có sẵn **chế độ DEMO lưu trên `localStorage`** để chạy thử ngay lập tức.

---

## Tính năng chính

- **Tổng quan (`#overview`)**:
  - 5 thẻ thống kê lớn: **Số dư quỹ hiện tại**, **Tổng đóng quỹ 2026**, **Tổng thu vãng lai**, **Tổng chi**, **Tồn năm 2025 chuyển sang**.
  - Biểu đồ & bảng chi tiết so sánh **Thu (Quỹ + Pass sân + Trợ cấp + Vãng lai) vs Chi (Tiền sân + Tiền mua cầu + Chi khác)** theo từng tháng `T01` → `T12`.
  - Danh sách **Ai chưa đóng quỹ tháng hiện tại** kèm nút tạo **mã VietQR thu quỹ** tự động (`Quy cau long Txx - [Ten]`), copy STK / nội dung chuyển khoản và tải ảnh QR.
- **Tiền Quỹ (`#fund`)**:
  - Bảng ma trận `T01`–`T12` cố định (sticky) cột `Tên` bên trái và cột `Tổng` bên phải, tách rõ **Thành viên** và **Pass sân / Trợ cấp**.
  - Bấm vào bất kỳ ô nào để cập nhật nhanh (`100k`, `250k`, `300k`, `0 - Nghỉ`, `Xoá trống`) với cập nhật lạc quan (optimistic) và tự tô màu xanh/trắng trên Google Sheet.
  - Bộ lọc **Tất cả / Chưa đóng tháng [chọn tháng]**, tìm theo tên, và **+ Thêm thành viên** (tự chèn ngay trên dòng `Pass sân` và giữ nguyên công thức `SUM`).
- **Tiền Thu (`#income`)**:
  - Thống kê theo bộ lọc (Tổng lượt thu, Tổng lượt người vãng lai, Tổng tiền thu), lọc theo tháng / số lượng / từ khoá, sắp xếp mới nhất / cũ nhất.
  - Thêm / sửa / xoá khoản thu; chọn nhanh `Số lượng` tự tính `số người × 45.000đ` (vẫn sửa tay được).
- **Tiền Chi (`#expense`)**:
  - Thống kê theo bộ lọc (Tổng chi, Tổng tiền sân, Tổng tiền mua cầu, Chi khác), lọc theo tháng / nội dung chi / từ khoá.
  - Thêm / sửa / xoá khoản chi; tự gợi ý số tiền gần nhất theo từng loại chi (`Tiền sân`, `Tiền mua cầu`...).
  - Xoá dòng an toàn bằng `deleteCells(Dimension.ROWS)` giới hạn đúng phạm vi cột của bảng — **tuyệt đối không làm lệch/xoá ô `Tổng chi` và ảnh QR bên phải**.

---

## Cấu trúc dự án

```text
badminton-manager/
├── apps-script/
│   └── Code.gs                 # Mã nguồn Google Apps Script dán vào Google Sheet
├── src/
│   ├── api/
│   │   ├── demoData.js         # Dữ liệu DEMO mẫu sát thực tế 3 tab (localStorage)
│   │   └── sheetsApi.js        # Giao tiếp 2 chiều Apps Script & chế độ DEMO
│   ├── components/
│   │   ├── ConfirmModal.jsx
│   │   ├── ExpenseTab.jsx      # Tab Tiền Chi
│   │   ├── FundMatrixTab.jsx   # Tab Tiền Quỹ (Ma trận T01-T12)
│   │   ├── IncomeTab.jsx       # Tab Tiền Thu (Vãng lai & Khác)
│   │   ├── OverviewTab.jsx     # Tab Tổng quan
│   │   ├── QrModal.jsx         # Modal tạo & tải mã VietQR
│   │   ├── Toast.jsx
│   │   └── Topbar.jsx
│   ├── hooks/
│   │   └── useBadmintonFund.js # State, optimistic update, đồng bộ dữ liệu
│   ├── utils/
│   │   └── formatters.js       # Định dạng VNĐ, ngày dd/MM/yyyy, VietQR URL
│   ├── App.jsx
│   ├── config.js
│   ├── index.css
│   └── main.jsx
├── .env.example
├── package.json
└── README.md
```

---

## Hướng dẫn cài đặt & kết nối Google Sheet

### Bước 1: Dán `Code.gs` vào Google Sheet và chạy `testConnection`

1. Mở file Google Sheet Quản lý Quỹ Cầu Lông (gồm 3 tab: `Tiền Qũy` hoặc `Tiền Quỹ`, `Tiền Thu`, `Tiền chi`).
2. Trên thanh menu chọn **Tiện ích mở rộng (Extensions)** → **Apps Script**.
3. Xoá mã mẫu trong file `Code.gs`, copy toàn bộ nội dung từ [`apps-script/Code.gs`](apps-script/Code.gs) dán vào và bấm **Lưu (Ctrl + S)**.
4. Cấu hình mã bảo mật `API_TOKEN` (chọn 1 trong 2 cách):
   - **Cách khuyên dùng (Script Properties)**: Vào biểu tượng **Cài đặt dự án (Project Settings)** bên trái → mục **Thuộc tính tập lệnh (Script Properties)** → bấm **Thêm thuộc tính tập lệnh**:
     - Property: `API_TOKEN`
     - Value: chuỗi bí mật của bạn (VD: `quy-cau-long-2026-abc123`)
   - **Hoặc sửa trực tiếp**: đổi biến `DEFAULT_API_TOKEN` ở đầu file `Code.gs`.
5. Kiểm tra nhận diện 3 tab trước khi deploy:
   - Trên thanh công cụ Apps Script, chọn hàm **`testConnection`** ở ô dropdown cạnh nút **Chạy (Run)**.
   - Bấm **Run**. Lần đầu Google sẽ hỏi cấp quyền: chọn **Review Permissions** → chọn tài khoản Google của bạn → **Advanced** → **Go to ... (unsafe)** → **Allow**.
   - Xem kết quả ở **Nhật ký thực thi (Execution log)**: nếu thấy đủ cả 3 tab `OK` và dòng `KIỂM TRA HOÀN TẤT - TẤT CẢ ĐỀU HỢP LỆ` là thành công.

---

### Bước 2: Deploy Google Apps Script Web App (`/exec`)

1. Ở góc trên bên phải Apps Script, bấm **Triển khai (Deploy)** → **Tạo bản triển khai mới (New deployment)**.
2. Bấm biểu tượng bánh răng cạnh mục *Chọn loại (Select type)* → chọn **Ứng dụng web (Web app)**.
3. Thiết lập:
   - **Mô tả (Description)**: `Quỹ Cầu Lông API v1`
   - **Thực thi dưới tên (Execute as)**: `Tôi (Me)`
   - **Người có quyền truy cập (Who has access)**: `Bất kỳ ai (Anyone)` *(bắt buộc để trình duyệt web gọi được API; bảo mật được kiểm soát bằng `API_TOKEN`)*.
4. Bấm **Triển khai (Deploy)** → copy **URL ứng dụng web** (có dạng `https://script.google.com/macros/s/AKfycb.../exec`).

#### Cách cập nhật `Code.gs` sau này mà KHÔNG đổi URL `/exec`:
1. Sau khi chỉnh sửa và lưu `Code.gs`, bấm **Triển khai (Deploy)** → **Quản lý bản triển khai (Manage deployments)**.
2. Bấm biểu tượng **cây bút (Edit)** ở bản triển khai đang dùng.
3. Ở mục **Phiên bản (Version)**, chọn **Phiên bản mới (New version)** rồi bấm **Triển khai (Deploy)**.
4. URL `/exec` cũ được giữ nguyên, không cần đổi `.env` hay deploy lại frontend.

---

### Bước 3: Cấu hình file `.env`

Tạo file `.env` từ file mẫu `.env.example`:

```bash
cp .env.example .env
```

Mở `.env` và điền thông tin:

```env
# Dán URL /exec vừa deploy ở Bước 2 (để trống nếu muốn chạy chế độ DEMO)
VITE_APPS_SCRIPT_URL=https://script.google.com/macros/s/YOUR_DEPLOY_ID/exec

# Phải trùng khớp với API_TOKEN trong Apps Script
VITE_API_TOKEN=quy-cau-long-2026-abc123

# Cấu hình VietQR thu quỹ (tuỳ chọn — có thể chỉnh trực tiếp trong modal QR)
VITE_VIETQR_BANK_ID=MB
VITE_VIETQR_ACCOUNT_NO=0123456789
VITE_VIETQR_ACCOUNT_NAME=TRAN HUNG ANH
VITE_VIETQR_TEMPLATE=compact2

# Mức đóng quỹ mặc định & đơn giá vãng lai mặc định
VITE_DEFAULT_FUND_AMOUNT=250000
VITE_DROPIN_UNIT_PRICE=45000
```

> **Lưu ý về chế độ DEMO:** Khi `VITE_APPS_SCRIPT_URL` để trống (hoặc chưa tạo file `.env`), ứng dụng tự động khởi chạy ở **Chế độ DEMO** với dữ liệu mẫu sát thực tế của 3 tab và lưu toàn bộ thao tác vào `localStorage`.

---

### Bước 4: Chạy local & Deploy lên Vercel / Netlify

#### Chạy trên máy (Local)
```bash
npm install
npm run dev
```
Mở trình duyệt tại `http://localhost:5173`.

#### Build bản production
```bash
npm run build
```
Thư mục đầu ra là `dist/`.

#### Deploy lên Vercel
1. Đẩy mã nguồn lên GitHub (file `.env` đã có trong `.gitignore` nên không bị lộ token).
2. Vào [vercel.com](https://vercel.com) → **Add New Project** → chọn repo `badminton-manager`.
3. Vercel tự nhận diện **Vite** (`Build Command: npm run build`, `Output Directory: dist`).
4. Vào mục **Environment Variables**, thêm các biến:
   - `VITE_APPS_SCRIPT_URL`
   - `VITE_API_TOKEN`
   - *(tuỳ chọn)* `VITE_VIETQR_BANK_ID`, `VITE_VIETQR_ACCOUNT_NO`, `VITE_VIETQR_ACCOUNT_NAME`
5. Bấm **Deploy**.

#### Deploy lên Netlify
1. Vào [netlify.com](https://app.netlify.com) → **Add new site** → **Import an existing project**.
2. Cấu hình:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
3. Trong **Site configuration → Environment variables**, thêm các biến `VITE_*` tương tự như trên.
4. Bấm **Deploy site**.

---

## Chế độ PWA (Cài lên điện thoại & máy tính)

Ứng dụng đã được tích hợp **Progressive Web App (PWA)** bằng `vite-plugin-pwa` (Workbox):
- **Manifest & Icon đầy đủ**: hỗ trợ icon chuẩn + maskable trên Android/Desktop và `apple-touch-icon` trên iPhone/iPad, kèm **Shortcuts** mở nhanh `Tiền Quỹ`, `Tiền Thu`, `Tiền Chi`.
- **Service Worker thông minh**: precache toàn bộ giao diện để mở tức thì; riêng API Google Apps Script (`script.google.com`) dùng chiến lược **`NetworkOnly`** để luôn đảm bảo dữ liệu Google Sheet là mới nhất, không bị cache cũ.
- **Nút "Cài app" ngay trên Topbar**:
  - **Android / Chrome / Edge**: bấm nút **Cài app** để cài ra màn hình chính chỉ với 1 chạm.
  - **iPhone / iPad (Safari)**: bấm **Cài app** để xem hướng dẫn nhanh (*Chia sẻ → Thêm vào MH chính*).
- **Cảnh báo ngoại tuyến & tự báo bản cập nhật mới**: hiện banner khi mất mạng và hiện nút **Cập nhật ngay** mỗi khi bạn deploy phiên bản mới.
- **Kiểm thử PWA dưới local**:
  ```bash
  npm run build
  npm run preview
  ```
  Mở `http://localhost:4173` (lưu ý PWA đầy đủ hoạt động trên `localhost` hoặc tên miền `HTTPS` như Vercel/Netlify).

---

## Firebase Backend & Push Notification (Miễn phí 100% gói Spark)

Dự án hoạt động theo kiến trúc **Song song (Hybrid)** hoàn toàn miễn phí trên **Firebase Spark (0đ, không cần thẻ tín dụng)**:
- **Google Sheet + Google Drive (Apps Script)**: lưu sổ sách 3 tab chính & ảnh bill chuyển khoản.
- **Firebase Firestore + FCM**: lưu danh sách thiết bị bật chuông (`fcmTokens`), lịch sử nộp (`paymentReceipts`) và gửi **Push Notification** không giới hạn.
- **API `/api/push` ([api/push.js](api/push.js))**: chạy miễn phí trên **Vercel Serverless Functions** (và chạy trực tiếp dưới local khi `npm run dev`) để ký xác thực Service Account & gọi FCM HTTP v1 API. *(Dự án vẫn có sẵn thư mục `functions/` nếu sau này bạn muốn chuyển sang Firebase Blaze Cloud Functions).*

### Các bước kích hoạt trên gói Firebase Spark (0đ)

1. **Bật Firestore Database** trên [Firebase Console](https://console.firebase.google.com/) (region `asia-southeast1` - Singapore).
2. **Dán Firestore Rules**:
   - Trong **Firestore → tab Rules**, copy toàn bộ nội dung file [`firestore.rules`](firestore.rules) dán vào và bấm **Publish**.
3. **Lấy Service Account Key (miễn phí)**:
   - Vào **Project Settings → tab Service accounts → bấm Generate new private key** → tải file `.json`.
   - Mở file `.json` đó, copy 2 dòng dán vào `.env` (và khai báo tương tự trên Vercel Environment Variables):
     - `client_email` → `FIREBASE_CLIENT_EMAIL=...`
     - `private_key` → `FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"`
4. **Kiểm tra ngay trên máy & Deploy lên Vercel**:
   - Khởi động lại `npm run dev` → bấm biểu tượng **🔔** trên góc phải web → **Bật thông báo đẩy** → bấm **Gửi thông báo thử về máy này** để nhận Push Notification ngay trên localhost!
   - Khi deploy lên **Vercel**, nhớ thêm đủ biến `VITE_*` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` trong *Settings → Environment Variables*.
   - *Lưu ý trên iPhone/iPad:* cần cài PWA ra Màn hình chính trước (*Safari → Chia sẻ → Thêm vào MH chính*), sau đó mở app từ màn hình chính rồi mới bật chuông.


#   b a d m i n t o n - c o n t r o l 
 
 