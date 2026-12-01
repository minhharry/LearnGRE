# BẢN ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)

**HỆ THỐNG LUYỆN THI TỪ VỰNG GRE CẤP TỐC (ZERO-FRICTION DESKTOP-WEB APP)**

---

## 1. Kiến trúc Hệ thống & Triển khai (Architecture & Deployment)

* **Mô hình hoạt động:** 100% Client-side Static Web Application, triển khai trực tiếp trên GitHub Pages (Zero-build pipeline).
* **Công nghệ cốt lõi:**
  * **HTML5:** Semantic HTML, hỗ trợ `aria-*` và điều hướng bàn phím toàn diện (100% Mouseless operation).
  * **CSS3:** Flexbox/CSS Grid, CSS Variables, chuyển cảnh tức thì (`120ms ease-out`) tối ưu phản xạ học tập.
  * **Vanilla JavaScript (ES6+ Modules):** Kiến trúc module hướng sự kiện kết hợp State Machine điều phối phiên học.
* **Môi trường Sinh dữ liệu ngoại tuyến (Offline LLM Data Pipeline):**
  * Script Python được quản lý độc quyền bởi `uv` (`uv run python -m scripts.generate_data`).
  * Kết nối trực tiếp với Local LLM Server (`http://localhost:9931/v1/chat/completions`) áp dụng JSON Schema có streaming checkpoint.

* **Cấu trúc thư mục nguồn:**

```text
├── sw.js                       # Service Worker PWA cache tĩnh (hỗ trợ học offline 100%)
├── index.html                  # Giao diện chính (Top bar, Split containers, Modals)
├── data/
│   ├── vocab.jsonl              # 960 từ vựng (32 Groups, 30 từ/Group) dạng JSON Lines
│   └── question_templates.jsonl # Kho câu hỏi ngữ cảnh Text Completion (TC 4 lựa chọn)
├── scripts/
│   ├── config.json             # File cấu hình tham số LLM, số lượng câu hỏi, SRS, session
│   └── generate_data.py        # Pipeline sinh dữ liệu từ wordbank.csv sang vocab.jsonl và question_templates.jsonl
├── css/
│   ├── base.css                # Biến màu, CSS reset, typography, animation, Theme dark/light
│   ├── layout.css              # Window frame, draggable split-pane, drawer
│   ├── components.css          # Progress bar, option cards, rationales, keycap badges
│   └── responsive.css          # Breakpoints thích ứng đa thiết bị
└── js/
    ├── app.js                  # Entry point, quản lý Group Progression & phím tắt toàn cục
    ├── storage.js              # Quản lý localStorage, Export/Import JSON & Sync Code Base64
    ├── srs.js                  # Cram-Mode SRS 4 cấp độ, Implicit Telemetry
    ├── distractor.js           # Engine lọc distractor cho Flash Recall
    ├── session.js              # Bộ sinh câu hỏi phiên học linh hoạt (Adaptive Session Generator) & Redemption Loop
    └── ui.js                   # Render DOM tức thời, Zero-click evaluation, visual feedback
```

---

## 2. Đặc tả Giao diện & Trải nghiệm Người dùng (Zero-Friction UI/UX)

### 2.1. Thẩm mỹ Thiết kế (Desktop Minimalist Aesthetic & Dark/Light Themes)

* **Hỗ trợ 2 Chế độ Theme (Dual Theme Support):**
  * **Chế độ Tối (Dark Mode - Mặc định theo cảm hứng bảng màu VS Code):**
    * Nền chính: `#1e1e1e`, nền phụ/sidebar: `#252526`, nền card/khung: `#2d2d2d`.
    * Đường viền: `#3e3e42` (`1px solid`).
    * Typography: Tiêu đề `#ffffff`, nội dung câu hỏi `#e2e8f0` (`font-size: 18px`, `line-height: 1.6`), nhãn phụ `#94a3b8`.
  * **Chế độ Sáng (Light Mode):**
    * Nền chính: Trắng sáng `#ffffff`, nền phụ/sidebar: `#f8fafc`.
    * Đường viền: Xám nhạt `#e5e7eb` (`1px solid`).
    * Typography: Tiêu đề `#0f172a`, nội dung câu hỏi `#1e293b` (`font-size: 18px`, `line-height: 1.6`), nhãn phụ `#64748b`.
  * **Phản hồi tức thì (Instant Feedback chung):**
    * **Đúng (Success):** Nền `#ecfdf5`, viền `#10b981`, chữ `#065f46` (hoặc biến thể tối tương ứng).
    * **Sai (Error):** Nền `#fef2f2`, viền `#ef4444`, chữ `#991b1b`.
  * **Accent Color:** Xanh dương đơn sắc (`#3b82f6` ở Dark Mode, `#2563eb` ở Light Mode), duy trì nhất quán tông đơn sắc trên toàn bộ giao diện kể cả khi đạt Streak >= 5.
  * **Theme Toggle & Audio Settings:** Nút chuyển đổi nhanh theme và bật/tắt tự động phát âm có mặt trên cả Top-bar và Header trong phiên học (`session-theme-btn`, `session-audio-btn`), kèm hộp thoại tùy chỉnh âm lượng, tốc độ, cao độ và giọng đọc Web Speech API.
  * **Dashboard Thống kê Tổng hợp (Overview Dashboard):** Cung cấp KPI tổng quan, biểu đồ hoạt động kiểu GitHub Heatmap 52 tuần, phân bổ 5 cấp độ Leitner SRS (L0–L4) và ma trận tiến độ 32 Groups.
  * **Làm quen Từ mới (Pre-Session Flashcard Preview):** Trước mỗi phiên học có từ Level 0, hệ thống hiển thị bộ thẻ Flashcard giới thiệu nghĩa, `mnemonic`, ví dụ ngữ cảnh GRE, đồng nghĩa/trái nghĩa và họ từ trước khi vào bài trắc nghiệm.
* **Thanh tiến độ phiên học:** Cơ chế Thích ứng Linh hoạt (Adaptive Hybrid Progress Bar):
  * Khi $\le 30$ câu: Segmented Bar chia ô từng câu với khoảng cách co giãn động, phản hồi màu xanh/đỏ tức thì.
  * Khi $> 30$ câu (Tổng ôn tới hạn, Review lớn): Continuous Stacked Bar liền mạch hiển thị đa sắc (Xanh lá đúng / Đỏ sai / Active indicator) cùng chip thống kê mini `✓ Đúng • ✗ Sai`, không bao giờ bị co rúm hay biến mất.

### 2.2. Cơ chế Tương tác Tức thời (Auto-Submit & Zero-Click Submit)

Loại bỏ toàn bộ các nút bấm xác nhận rườm rà ("Submit", "Chắc chắn", "Đoán"). Thao tác lựa chọn kích hoạt chấm điểm ngay lập tức:

| Loại câu hỏi | Cơ chế Tương tác & Chấm điểm Tự động | Hành động Chuyển câu |
| --- | --- | --- |
| **1. Speed Match** (Ghép 4 cặp từ - nghĩa) | Nhấp chuột hoặc bấm phím: Cho phép chọn 2 chiều (Từ vựng -> Nghĩa HOẶC Nghĩa -> Từ vựng). Phím `1-4` chọn Từ vựng, `Q, W, E, R` chọn Nghĩa. Đúng: Cặp thẻ mờ đi (`opacity: 0.2`). Sai: Nháy đỏ `200ms` và hủy chọn. | Hoàn tất 4 cặp: Tự động chuyển câu tiếp theo sau `350ms`. |
| **2. Flash Recall** (Trắc nghiệm nghĩa nhanh, 4 lựa chọn) | Hiển thị 1 từ vựng cùng 4 phương án định nghĩa (hiển thị song song cả nghĩa tiếng Việt và định nghĩa tiếng Anh). **Bấm chọn 1 đáp án là chấm điểm ngay lập tức.** | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |
| **3. Reverse Flash Recall** (Trắc nghiệm nhận diện từ vựng ngược, 4 lựa chọn) | Hiển thị nghĩa của từ vựng cùng 4 phương án là các từ tiếng Anh ngẫu nhiên cùng từ loại. **Bấm chọn 1 đáp án là chấm điểm ngay lập tức.** | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |
| **4. Text Completion (TC)** (1 chỗ trống, 4 lựa chọn) | **Single-Action Trigger:** Click chuột hoặc bấm phím `1-4`, hệ thống khóa đáp án, chấm điểm, điền từ vào chỗ trống và hiển thị rationale phân tích ngữ cảnh. | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |

### 2.3. Hệ thống Phím tắt Thống nhất (Unified Mouseless Workflow)

Tất cả các dạng trắc nghiệm đơn đều chuẩn hóa về dãy phím `1-4`:

| Phím tắt | Chức năng trong Phiên học |
| --- | --- |
| **`1` - `4`** | Chọn phương án tương ứng trong câu **Flash Recall**, **Reverse Flash Recall** hoặc **Text Completion (TC)** (chấm điểm tức thì). |
| **`1` - `4`** & **`Q, W, E, R`** | Trong câu **Speed Match**: Phím `1-4` chọn cột Từ vựng bên trái; phím `Q, W, E, R` chọn cột Định nghĩa bên phải (cho phép chọn linh hoạt 2 chiều). |
| **`P`** | Phát âm từ vựng hiện tại (Text-to-Speech qua Web Speech API native của trình duyệt). |
| **`Space`** hoặc **`Enter`** | Chuyển sang câu hỏi tiếp theo sau khi bảng giải thích/kết quả đã hiển thị; ở màn hình **Làm quen từ mới** dùng để lật thẻ kế tiếp; trên **Group Dashboard** phím `Space` khởi chạy phiên học thích ứng. |
| **`←` / `→`** | Di chuyển qua lại giữa các thẻ ở màn hình **Làm quen từ mới**. |
| **`M`** | Khởi chạy nhanh chế độ **Speed Match** khi đang ở **Group Dashboard**. |
| **`S`** | Gắn cờ hoặc bỏ cờ từ vựng vào Sổ tay câu sai (Error Notebook). |
| **`R`** | Khởi chạy ngay phiên **Tổng ôn tới hạn** trên toàn bộ các Group (khi ở Dashboard). |
| **`D`** | Mở **Dashboard Thống kê & Biểu đồ Heatmap** tổng hợp. |
| **`H`** | Quay về **Danh sách Groups (Trang chủ)** khi ở ngoài phiên học. |
| **`O`** | Mở hộp thoại **Cài đặt Chế độ Câu hỏi** (Flash Recall, Reverse Flash, Text Completion, Speed Match). |
| **`Esc`** | Tạm dừng phiên học hoặc đóng hộp thoại Modal. |
| **`?`** | Bật/tắt bảng trợ giúp phím tắt bất kỳ lúc nào. |

### 2.4. Khả năng thích ứng Đa màn hình (Responsive Design)

* **Desktop (>= 1024px):** Giao diện 2 cột dạng Split-Pane có thể kéo giãn chiều rộng. Cột trái hiển thị danh sách 32 Group, Chế độ học tập (Lộ trình Chuẩn / Cram), Bảng phím tắt và nút Quản lý Sao lưu dữ liệu; cột phải là không gian thực hành. Khi vào phiên học (`in-session`), cả thanh top-bar chung lẫn sidebar và split-handle đều được tự động ẩn hoàn toàn để tập trung 100% không gian cho phiên làm bài (giao diện tối giản Mouseless).
* **Tablet (768px - 1023px):** Cột trái thu gọn vào Collapsible Drawer (mở bằng nút menu Hamburger).
* **Mobile (< 768px):** Giao diện 1 cột tối ưu cho cảm ứng, chuyển đổi chế độ học và chức năng Sao lưu/Khôi phục được tích hợp trong Sidebar Drawer (truy cập qua nút Hamburger); nút bảng phím tắt tự động ẩn trên màn hình cảm ứng (`desktop-only`). Chiều cao nút lựa chọn tối thiểu `52px`. Nút "Tiếp tục" dạng full-width cố định sát đáy màn hình khi hiển thị giải thích.

---

## 3. Cấu trúc Dữ liệu & Lưu trữ (Data Specifications)

### 3.1. Lược đồ Từ vựng (`data/vocab.jsonl`)

Mỗi dòng trong `data/vocab.jsonl` là một đối tượng JSON biểu diễn một mục từ vựng hoàn chỉnh:

```json
{"id": "g1_w01", "word": "abound", "group": 1, "pos": "verb", "forms": {"noun": ["abundance"], "verb": ["abound"], "adj": ["abundant"], "adv": ["abundantly"]}, "definitions": ["to exist in large numbers or amounts", "to be plentiful or abundant"], "vi_gloss": "dồi dào, phong phú, tràn ngập", "synonyms": ["overflow", "swarm", "teem"], "antonyms": ["fall short", "lack", "fail"], "mnemonic": "Gốc unda (sóng trào dâng)..."}
```

> [!NOTE]
> **Đồng bộ bộ từ gốc Magoosh (`wordbank.csv`):**
> - Toàn bộ 960 mục từ (32 Groups × 30 từ) giữ nguyên cấu trúc đồng bộ với nguồn Magoosh GRE. Từ `cumbersome` xuất hiện ở cả Group 11 (`g11_w07`) và Group 22 (`g22_w03`) theo đúng danh sách gốc; phía client tra cứu theo `id` / `group` để không ghi đè dữ liệu giữa 2 nhóm.
> - Kho Magoosh chỉ có 1 trạng từ (`adv`) là `utterly` (`g5_w28`); các câu hỏi thuộc từ loại này sử dụng danh sách `academic_fallback_words.adv` làm distractor bổ sung và được tra cứu đầy đủ nghĩa trên giao diện.

### 3.2. Lược đồ Kho Câu hỏi Text Completion (`data/question_templates.jsonl`)

Mỗi dòng là một câu hỏi học thuật Text Completion hoàn chỉnh (1 chỗ trống `[BLANK]`, đúng 4 lựa chọn gồm 1 đáp án đúng và 3 distractors sinh sẵn kèm rationale; mặc định `tc_questions_per_word = 9`, tổng cộng `8.640` câu cho 960 mục từ):

```json
{"id": "q_abound_tc01", "target_id": "g1_w01", "type": "TC", "domain": "Natural Sciences", "sentence": "Although early expeditions reported the island to be barren, subsequent ecological surveys revealed that wildlife and rare flora [BLANK] in its secluded interior valleys.", "pos_required": "verb", "form_required": "base", "clue": "wildlife and rare flora ... secluded interior valleys", "correct_answer": "abound", "distractors": ["belie", "flout", "placate"], "rationale": "Liên từ tương phản 'Although' đối lập tính chất cằn cỗi ('barren') với thực tế hệ sinh thái trù phú. 'Abound' (có rất nhiều) là động từ phù hợp duy nhất miêu tả sự phong phú của hệ động thực vật."}
{"id": "q_amorphous_tc01", "target_id": "g1_w02", "type": "TC", "domain": "Social Sciences", "sentence": "Because the nascent organization operated without formal bylaws, its leadership structure remained entirely [BLANK], resulting in overlapping responsibilities.", "pos_required": "adj", "form_required": "base", "clue": "operated without formal bylaws ... overlapping responsibilities", "correct_answer": "amorphous", "distractors": ["austere", "didactic", "homogeneous"], "rationale": "Cụm 'without formal bylaws' chỉ việc thiếu cấu trúc quy chuẩn, dẫn tới bộ máy lãnh đạo 'amorphous' (vô định hình, không rõ ràng)."}
```

### 3.3. Lược đồ Lưu trữ Trình duyệt (`localStorage` – Key: `GRE_PROGRESS_DATA`)

Đơn giản hóa lược đồ theo dõi tiến độ, loại bỏ mảng `formats_cleared` để tập trung vào số lần đúng liên tiếp và phản xạ:

```json
{
  "version": "4.0",
  "last_backup": "2026-10-22T06:00:00Z",
  "progression": {
    "current_group": 1,
    "unlocked_groups": [1],
    "daily_streak": 4,
    "last_active_date": "2026-10-24"
  },
  "ui_prefs": {
    "sidebar_width": 320,
    "study_mode": "guided",
    "theme": "dark",
    "question_modes": {
      "flash_recall": true,
      "reverse_flash_recall": true,
      "text_completion": true,
      "speed_match": true
    }
  },
  "words": {
    "g1_w01": {
      "level": 3,
      "status": "reviewing",
      "next_review": "2026-10-23T18:00:00Z",
      "avg_response_ms": 3200,
      "consecutive_correct": 4,
      "mistake_count": 0,
      "flagged_error": false
    },
    "g1_w02": {
      "level": 1,
      "status": "learning",
      "next_review": "2026-10-22T17:30:00Z",
      "avg_response_ms": 7500,
      "consecutive_correct": 1,
      "mistake_count": 1,
      "flagged_error": true
    }
  }
}
```

---

## 4. Hệ thống Đánh giá Sự thông thuộc & Nhận diện Đoán mò (Implicit Telemetry)

### 4.1. Phân tích Tốc độ Phản hồi (Behavioral Telemetry)

Hệ thống đo thời gian thực tế từ khi câu hỏi hiển thị đến khi người dùng chốt đáp án ($\Delta t$):

* **Thời gian kỳ vọng ($T_{\text{expected}}$):**
  * Câu **Flash Recall**: $T_{\text{expected}} = 3.0\text{s}$.
  * Câu **Text Completion (TC)**: $T_{\text{expected}} = 3.5\text{s} + (\text{Số từ của câu} \times 0.22\text{s})$.

* **Phân loại trạng thái phản xạ (Khi trả lời ĐÚNG):**
  1. **Fluent Recall (Nhuần nhuyễn):** $\Delta t \le 1.8 \times T_{\text{expected}}$.
  2. **Hesitant Recall (Ngập ngừng / Nghi ngờ đoán mò):** $\Delta t > 1.8 \times T_{\text{expected}}$.
  3. **Blind Tap (Bấm bừa không đọc đề):** $\Delta t < 1.2\text{s}$ ở câu TC dài (chỉ xét ở lần đầu gặp câu hỏi).

### 4.2. Quy tắc Đánh giá Thành thạo Đơn giản hóa (Streamlined Mastery Rule)

* Loại bỏ hoàn toàn ràng buộc `formats_cleared`.
* **Điều kiện đạt Level 4 (Mastered):**
  1. Đạt tối thiểu số lần trả lời đúng liên tiếp quy định trong cấu hình (`consecutive_correct >= 3`).
  2. Lần trả lời gần nhất phải đạt chuẩn **Fluent Recall** (phản xạ nhanh, không ngập ngừng).
* **Giới hạn thăng cấp theo Thời gian thực (Time-Gated Spaced Promotion):** Một từ vựng chỉ được phép thăng cấp (Level >= 1 -> Level + 1) khi phiên học diễn ra sau khi đã đến hạn ôn tập thực tế (`Date.now() >= next_review`) và chưa thăng cấp trong phiên hiện tại. Nếu cày nhiều phiên liên tiếp khi chưa đến hạn, từ vựng được luyện tập (Drill) nhưng giữ nguyên Level để ngăn chặn tình trạng ảo cấp.

### 4.3. Phản ứng Xử lý Ngầm của Hệ thống

* **Đúng + Fluent Recall:** Tăng `consecutive_correct`, tăng Level SRS (nếu chưa chạm mốc trần phiên), cập nhật `next_review`.
* **Đúng + Hesitant Recall (hoặc Blind Tap):** Giao diện vẫn hiển thị màu Xanh (Đúng), nhưng giữ nguyên Level hiện tại, không tăng bậc SRS và đưa từ này vào hàng đợi kiểm tra lại ở cuối phiên.
* **Sai (Incorrect):** Giáng cấp SRS theo bảng Leitner, tăng `mistake_count`, reset `consecutive_correct = 0`, đẩy từ vào **Redemption Loop** với câu hỏi TC khác hoặc Flash Recall.

---

## 5. Lộ trình Học theo Group & Cấu trúc Phiên học Linh hoạt (Adaptive Session)

### 5.1. Cơ chế Học theo Group & Chế độ Luyện tập Linh hoạt

* Kho từ 960 từ được chia thành **32 Groups** (chuẩn hóa chính xác 30 từ/Group từ `wordbank.csv`).
* **Hai chế độ điều hướng Group linh hoạt:**
  * **Chế độ Lộ trình Chuẩn (Guided Mastery Mode - Mặc định):** Bắt đầu tuần tự từ `Group 1`. Tự động mở khóa `Group N + 1` khi **toàn bộ 30 từ trong Group hiện tại đã được nạp (không còn từ nào ở Level 0)** để đảm bảo tiến độ 1 Group/ngày trong lộ trình 6 tuần; huy hiệu Hoàn thành xuất sắc (Mastery) được trao khi đạt >= 85% từ ở Level 3 trở lên.
  * **Chế độ Cấp tốc / Tự do (Cram Override / Diagnostic Mode):** Cho phép người học chuẩn bị thi gấp trong thời gian ngắn có thể chủ động chọn bất kỳ Group nào để luyện tập ngay lập tức mà không bị khóa cứng, đồng thời dữ liệu SRS vẫn được ghi nhận độc lập theo từng từ.

### 5.2. Cấu trúc Phiên học Linh hoạt (Adaptive Session Generator)

Không áp đặt 4 nhịp sóng cứng nhắc. Thuật toán phân bổ câu hỏi linh hoạt dựa trên danh sách từ cần ôn tập và học mới:

1. **Phân bổ Nhóm từ Mục tiêu cho mỗi Phiên:**
   * **Review Pool (Ưu tiên cao):** Các từ đến hạn ôn tập (`next_review <= Now`) hoặc đang bị gắn cờ trong `Error Notebook`.
   * **Active Learning Pool:** Các từ đang ở Level 1 hoặc Level 2 thuộc Group hiện tại.
   * **New Words Pool:** Các từ mới tinh (Level 0) thuộc Group hiện tại.
2. **Cơ chế Điều phối Dạng câu hỏi:**
   * **Làm nóng (Warm-up):** Bắt đầu bằng 1 bài Speed Match (ghép 4 cặp) hoặc 2 câu Flash Recall để kích hoạt trí nhớ nhanh với các từ mới nạp. 4 từ xuất hiện trong bài Speed Match này được tự động điều phối kiểm tra ở cuối phiên học (thay vì ngay đầu) nhằm kiểm tra trí nhớ trễ (delayed recall), tránh hiện tượng nhớ tức thì do hiệu ứng vừa gặp (recency bias).
   * **Trọng tâm (Core):** Phân bổ ngẫu nhiên 1 trong 3 dạng câu hỏi (Text Completion đọc hiểu ngữ cảnh sâu, Flash Recall phản xạ từ -> nghĩa, hoặc Reverse Flash Recall phản xạ nghĩa -> từ) cho mỗi từ trong phiên.
   * **Vòng lặp Gỡ lỗi (Redemption Loop):** Xuất hiện ở cuối phiên nếu có câu trả lời sai. Hệ thống chọn một biến thể câu hỏi TC mới hoặc bài tập recall để người học sửa sai ngay lập tức trước khi hoàn tất phiên.
3. **Màn hình Tổng kết Phiên (Session Summary):**
   * Hiển thị tỷ lệ chính xác (%), tốc độ phản hồi trung bình, số từ đã thăng cấp và tiến độ mở khóa Group.

### 5.3. Chiến lược Distractor Chuẩn hóa cho Text Completion (4 Lựa chọn)

* **Nguyên tắc cốt lõi: Phân tách Trách nhiệm (Separation of Concerns):**
  * **Local LLM 35B:** Đảm nhiệm duy nhất việc sáng tác câu ngữ cảnh học thuật tự nhiên, trích xuất manh mối (`clue`), vị trí `[BLANK]`, từ loại (`pos_required`), hình thái (`form_required`) và giải thích lý do từ đúng (`rationale`). LLM hoàn toàn không phải chọn distractor từ danh sách ràng buộc phức tạp, giúp tránh quá tải ngữ cảnh, loại bỏ nguy cơ hallucination và đảm bảo tốc độ sinh nhanh khi tắt `thinking`.
  * **Engine lọc Python (`scripts/generate_data.py`):** Đảm nhiệm thuật toán chọn và gán 3 distractors theo các ràng buộc sư phạm và thuật toán kiểm tra nghiêm ngặt.

* **Ràng buộc Nguồn Distractor theo Nhóm & SRS Level (Curriculum & SRS-Constrained Distractor Pool):**
  * Toàn bộ 3 distractor **bắt buộc phải thuộc kho 960 từ** trong `wordbank.csv` hoặc danh mục `academic_fallback_words`.
  * Ràng buộc tiến trình: Chỉ lấy từ các nhóm đã tiếp cận (`Group <= N`), tuyệt đối không bốc từ các Group chưa học (`Group > N`).
  * **Ràng buộc cùng từ loại (POS Invariance):** Toàn bộ các ưu tiên chính đều bắt buộc 100% ứng viên phải có cùng từ loại (`pos`) với từ mục tiêu.
  * **Ưu tiên 1 (Cùng từ loại - Mức SRS Thấp / Đang học & Yếu):** Bốc từ các từ có `level === 1` hoặc `level === 2` hoặc bị gắn cờ lỗi (`flagged_error === true`) trong các nhóm đã mở khóa (`Group <= N`). Đây là nhóm từ vựng người học mới nạp hoặc hay nhầm lẫn, cần củng cố phản xạ nhận diện.
  * **Ưu tiên 2 (Cùng từ loại - Mức SRS Trung bình):** Bổ sung từ các từ có `level === 3` (đang trong chu kỳ review 48h).
  * **Ưu tiên 3 (Cùng từ loại - Mức SRS Cao):** Bổ sung từ các từ có `level === 4` (đã thành thạo).
  * **Ưu tiên 4 (Dự phòng Cốt lõi - Academic Core Fallback):** Khi các nhóm đã học chưa đủ từ cùng từ loại (ví dụ người dùng mới bắt đầu Group 1), tự động bổ sung distractor cùng từ loại từ danh mục tĩnh ~25 từ học thuật thông dụng chuẩn GRE được cấu hình trong `scripts/config.json`.
  * **Dự phòng cuối cùng (Level 0 Fallback):** Chỉ trong trường hợp tài khoản mới bắt đầu Group 1 chưa có từ nào đạt Level 1-3 và danh mục fallback không đủ, hệ thống mới nới lỏng để bốc từ Level 0 (chưa học). Tuyệt đối loại bỏ Level 0 khỏi các ưu tiên chính.

* **Thuật toán Chống Trùng Nghĩa Tuyệt đối & Chuẩn hóa Ngữ pháp:**
  Để ngăn ngừa tuyệt đối nguy cơ câu hỏi có 2 đáp án đúng hoặc lệch cấu trúc ngữ pháp:
  1. **Đồ thị Đồng nghĩa Hai chiều (Bidirectional Synonym Graph):**
     * Xây dựng đồ thị liên thông từ mảng `synonyms` trong `vocab.jsonl`. Nếu $A \in \text{synonyms}(B)$ hoặc $B \in \text{synonyms}(A)$, $A$ và $B$ thuộc cùng một cụm đồng nghĩa.
     * Mọi từ thuộc cùng cụm liên thông đồng nghĩa với từ mục tiêu bị **loại trừ 100%** khỏi danh sách ứng viên distractor.
  2. **Ràng buộc Hình thái Ngữ pháp Song song (Grammatical Parallelism):**
     * Prompt sinh câu Text Completion của LLM bắt buộc ngữ cảnh tại vị trí `[BLANK]` phải nhận dạng nguyên mẫu (`form_required: "base"`) của từ mục tiêu (ví dụ: sau *to-infinitive*, *modal verb*, hoặc vị ngữ của chủ ngữ số nhiều). Điều này đảm bảo từ đúng và 3 distractor dạng nguyên mẫu đều hoàn toàn song song và tương thích ngữ pháp khi thế vào câu.
  3. **Loại trừ Biến thể Từ vựng (Lemma & Family Forms Exclusion):**
     * Toàn bộ các hình thái chia từ trong trường `forms` của từ mục tiêu (noun, verb, adj, adv) đều bị loại bỏ, tránh việc từ đúng là `abound` mà distractor là `abundant`.
  4. **Ưu tiên Từ Đối nghĩa (Antonym / Polarity Inversion Preference):**
     * Thuật toán ưu tiên bốc tối thiểu 1 từ trong mảng `antonyms` của từ đúng (nếu có từ cùng từ loại trong nhóm) làm distractor. Đây là bẫy tư duy kinh điển của bài thi GRE (thử thách người học nhận diện từ đảo nghĩa như *although, despite, however*), đồng thời đảm bảo 100% không bao giờ bị trùng nét nghĩa với đáp án đúng.
  5. **Kiểm tra Giao thoa Từ khóa Định nghĩa (Definition Keyword Overlap Filter with Stopwords):**
     * Hệ thống loại trừ danh sách stopwords học thuật thông dụng (ví dụ: *lacking, without, person, quality, state, feeling, make, cause, having, tendency, related*) trước khi so sánh từ khóa trong `definitions` và `vi_gloss`. Sau khi loại stopwords, nếu xuất hiện giao thoa từ khóa cốt lõi, từ đó bị loại khỏi ứng viên distractor.

* **Cơ chế Hiển thị Rationale & Feedback Tích hợp (Hybrid Feedback & Rationale Display):**
  * Khi người học hoàn thành câu hỏi, giao diện hiển thị:
    * **Text Completion (TC):** Phân tích Ngữ cảnh (Clue + Rationale tiếng Việt), mẹo nhớ (`mnemonic`), liên kết từ (đồng nghĩa / trái nghĩa / họ từ), và Bảng tra cứu nghĩa 4 lựa chọn. Sử dụng trực tiếp 3 `distractors` đã được Python Engine kiểm định toàn vẹn cho câu TC đó.
    * **Flash Recall & Reverse Flash Recall:** Đáp án đúng (kèm nút nghe phát âm), Hộp ví dụ ngữ cảnh GRE (chọn ngẫu nhiên từ các câu ví dụ của từ, in đậm từ mục tiêu + bản dịch giải thích), mẹo nhớ (`mnemonic`), đồng nghĩa / trái nghĩa, và Bảng tra cứu nghĩa 4 lựa chọn (hiển thị đầy đủ cả 4 lựa chọn, highlight xanh từ đúng, highlight đỏ phương án chọn sai kèm "(Đã chọn)", và nút nghe phát âm từng từ).
    * **Bảng tra cứu Nghĩa 4 Lựa chọn:** Tự động hiển thị `vi_gloss` và định nghĩa ngắn của cả 4 từ được tra cứu tức thì từ `vocab.jsonl` (kèm bảng tra cứu dự phòng cho `academic_fallback_words`).
* Phía client thực hiện xáo trộn ngẫu nhiên 4 lựa chọn (Fisher-Yates) và ánh xạ cố định vào các phím số `1`, `2`, `3`, `4`.

---

## 6. Thuật toán Lặp lại Ngắt quãng (Cram-Mode SRS) & Sổ tay Câu sai

### 6.1. Bảng Trạng thái Leitner 4 Cấp độ

Tối ưu cho việc học cấp tốc với chu kỳ tính theo Giờ ở cấp độ đầu (Cấu hình linh hoạt đồng bộ giữa frontend `js/srs.js` và `scripts/config.json`):

| Cấp độ (Level) | Trạng thái (`status`) | Chu kỳ Ôn tập (`next_review`) | Điều kiện Thăng hạng (Trong phiên học) | Điều kiện Giữ nguyên / Giáng hạng |
| --- | --- | --- | --- | --- |
| **Level 0** | Chưa học (`unseen`) | — | Trả lời Đúng lần đầu tiên -> **Lên Level 1** | Trả lời Sai -> **Vào Level 1** (`mistake_count = 1`) |
| **Level 1** | Mới nạp / Đang yếu (`learning`) | **4 giờ** *(Ôn lại trong ngày)* | Đúng + *Fluent Recall* + đã đến hạn -> **Lên Level 2** | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 1 (4 giờ)<br>• Sai -> Giữ Level 1 (Reset về **1 giờ**) |
| **Level 2** | Đang củng cố (`learning`) | **24 giờ (1 ngày)** | Đúng + *Fluent Recall* + đã đến hạn -> **Lên Level 3** | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 2 (24 giờ)<br>• Sai -> **Giáng về Level 1** (4 giờ) |
| **Level 3** | Nắm vững (`reviewing`) | **48 giờ (2 ngày)** | Đúng + *Fluent Recall* + đã đến hạn + đạt chỉ tiêu `consecutive_correct` -> **Lên Level 4** | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 3<br>• Sai -> **Giáng về Level 1** (4 giờ) |
| **Level 4** | Thành thạo (`mastered`) | **96 giờ (4 ngày)** | Đúng + *Fluent Recall* + đã đến hạn -> Gia hạn Level 4 (+7 ngày / 168h) | • Đúng nhưng *Hesitant* -> Giữ nguyên Level 4, cho ôn lại sau **1 giờ** (`penalty_reset_hours`)<br>• Chưa đến hạn -> Giữ nguyên Level 4<br>• Sai -> **Giáng về Level 2** (24 giờ) |

> [!NOTE]
> **Cửa sổ Tổng ôn đón đầu (Lookahead Window):** Hệ thống tổng ôn tập (`all_due`) và phân luồng ôn tập áp dụng cửa sổ đón đầu 15 phút (`due_lookahead_ms: 15 * 60 * 1000`). Toàn bộ các từ có hạn ôn trong vòng 15 phút tới sẽ được gom chung vào phiên tổng ôn để tránh việc hoàn thành phiên học lại lập tức phát sinh từ tới hạn.

### 6.2. Quy tắc Sổ tay Câu sai Tự động (Error Notebook)

Từ vựng được tự động gắn cờ `flagged_error: true` khi:
1. **Sai Tốc độ cao (False Confidence):** Chọn sai ở câu TC nhưng thời gian chọn rất nhanh ($\Delta t \le 3.5\text{s}$), báo hiệu việc nhớ nhầm mặt chữ.
2. **Sai Lặp lại:** Có `mistake_count >= 2` hoặc từ đang ở Level 3, 4 bị trả lời sai.
3. **Thao tác Thủ công:** Người dùng bấm phím `S` trên bàn phím.
* **Tự động Bỏ cờ (Auto-Unflag):** Khi từ đạt `consecutive_correct >= 3` ở trạng thái *Fluent Recall*, cờ lỗi tự động được gỡ bỏ.

---

## 7. An toàn Dữ liệu & Lưu trữ (Data Persistence & Backup)

1. **Auto-Save từng Câu hỏi (Per-Question Checkpoint):** Lưu tiến độ vào `localStorage` ngay khi kết thúc mỗi câu hỏi, không lo mất dữ liệu khi đóng tab bất ngờ.
2. **Nhắc nhở Sao lưu Định kỳ (Backup Reminder):** Cảnh báo sao lưu sau mỗi 3 ngày (`last_backup > 3 ngày`) bằng huy hiệu cảnh báo trên nút sao lưu ở thanh điều hướng.
3. **Hỗ trợ Đa dạng Phương thức Sao lưu / Khôi phục:**
   * **Export/Import File JSON:** Tải xuống và nạp lại file sao lưu tiến độ `gre_progress_backup_*.json`.
   * **Mã Đồng bộ Gzip + Base64 (Sync Code):** Nén toàn bộ tiến độ bằng Gzip (`CompressionStream`) rồi mã hóa thành chuỗi Base64 gọn gàng để sao chép / dán nhanh giữa các thiết bị mà không cần trung chuyển file.
4. **Hỗ trợ Offline Toàn diện (Service Worker PWA):** Tích hợp `sw.js` tự động cache toàn bộ tài nguyên tĩnh (HTML, CSS, JS, data JSONL) giúp hệ thống hoạt động bình thường ngay cả khi không có kết nối Internet.
5. **Quản lý Cấu hình Tập trung (`scripts/config.json`):** Mọi tham số vận hành (số câu hỏi TC cần sinh mỗi từ, kích thước phiên học, ngưỡng SRS) được lưu trong file cấu hình, không hardcode trong mã nguồn.

---

## 8. Quy trình Sinh Dữ liệu Ngoại tuyến bằng Local LLM (Offline Data Generation Pipeline)

### 8.1. Kiến trúc Pipeline & Cấu hình Tập trung

* **Môi trường Python:** Chạy độc quyền với `uv` (`uv run python -m scripts.generate_data`).
* **Kết nối Local LLM:** Endpoint `http://localhost:9931/v1/chat/completions` (OpenAI-compatible).
* **Tùy chọn sinh văn bản:** Áp dụng `response_format` kiểu `json_schema`, tắt suy nghĩ (`"chat_template_kwargs": { "enable_thinking": false }`) để đạt tốc độ tối đa trên local model 35B.
* **File cấu hình (`scripts/config.json`):**
  * Lưu trữ linh hoạt: `api_url`, `model_name`, `timeout_seconds`, `max_retries`, `tc_questions_per_word`, `temperature`, `academic_fallback_words`, `definition_stopwords`.
* **Xử lý `wordbank.csv`:**
  * Mở file với encoding `utf-8-sig` (xử lý triệt để UTF-8 BOM `\xef\xbb\xbf`).
  * Chuẩn hóa ký tự khoảng trắng không ngắt (`\xa0`) thành khoảng trắng thường.
  * Parser nhận diện dòng header nhóm (`Group N,`), tự động gom các dòng định nghĩa đa dòng (dòng tiếp theo bắt đầu bằng `,2.`, `,3.`) thành một bản ghi hoàn chỉnh cho mỗi từ trước khi chuyển sang pipeline.

### 8.2. Quy trình Thực thi Pipeline 3 Bước & Chiến lược Triển khai

Pipeline sinh dữ liệu ngoại tuyến phân tách rõ ràng vai trò và phụ thuộc thứ tự:

1. **Bước 1 – Sinh Chuẩn hóa Toàn bộ Từ vựng (`data/vocab.jsonl`):**
   * LLM nhận thông tin từ vựng và định nghĩa gốc từ `wordbank.csv` cho tất cả 960 từ (32 Groups).
   * LLM chuẩn hóa và sinh: `pos`, họ từ `forms` (noun, verb, adj, adv), định nghĩa chuẩn, `vi_gloss` súc tích, danh sách `synonyms`, `antonyms` và mẹo nhớ `mnemonic`.
   * Áp dụng cơ chế checkpoint theo `id` (`g{group}_w{index}`): Nếu bản ghi đã tồn tại trong `vocab.jsonl`, tự động bỏ qua để cho phép tiếp tục chạy (resume) mà không gọi lại LLM.
2. **Bước 2 – Sinh Ngữ cảnh Text Completion (LLM Context Authoring):**
   * LLM chỉ nhận từ mục tiêu và định nghĩa, sinh câu học thuật tự nhiên có chứa `[BLANK]` (vị trí nhận `base form`), trích xuất `clue`, `pos_required`, `form_required: "base"` và `rationale` giải thích từ đúng.
   * LLM hoàn toàn không phải chọn distractor, đảm bảo không quá tải ngữ cảnh và không bị lỗi định dạng.
   * Áp dụng cơ chế checkpoint theo `target_id`.
3. **Bước 3 – Gán Distractor & Kiểm định Toàn vẹn Tự động (Python Engine & Integrity Assertion):**
   * Python nạp toàn bộ `data/vocab.jsonl` đã hoàn tất ở Bước 1 để xây dựng **Bidirectional Synonym Graph** và bảng tra cứu từ loại toàn diện.
   * Python tự động chọn 3 distractors theo thứ tự ưu tiên: Cùng Group (Intra-Group) $\rightarrow$ Các Group trước $\rightarrow$ Academic Core Fallback (`scripts/config.json`).
   * **Bộ lọc loại trừ nghiêm ngặt:** Loại bỏ toàn bộ từ trong cùng cụm liên thông đồng nghĩa, cùng họ từ (`forms`) với từ đúng, và giao thoa từ khóa cốt lõi (sau khi lọc stopwords).
   * **Kiểm định Toàn vẹn (Automated Integrity Assertion):** Script tự động quét 100% câu hỏi trước khi ghi ra `data/question_templates.jsonl`:
     * Khẳng định không có distractor nào chia sẻ nhánh đồng nghĩa với từ đúng.
     * Khẳng định đúng 4 lựa chọn duy nhất không trùng lặp và cùng từ loại.
     * Báo lỗi và dừng ngay lập tức nếu phát hiện bất kỳ câu hỏi nào có khả năng xuất hiện 2 đáp án đúng.

* **Chiến lược Triển khai 2 Giai đoạn:**
  * **Giai đoạn 1 – Pilot Validation (Thử nghiệm Hoàn chỉnh Group 1):** Chạy và kiểm thử trực quan trên web với 30 từ của Group 1.
  * **Giai đoạn 2 – Batch Production (Tự động hóa 31 Groups còn lại):** Chạy hàng loạt với cơ chế ghi lũy tiến (append-only JSONL streaming checkpoint) và thanh tiến trình `tqdm`.