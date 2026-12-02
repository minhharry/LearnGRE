# BẢN ĐẶC TẢ YÊU CẦU PHẦN MỀM (SRS)

**HỆ THỐNG LUYỆN THI TỪ VỰNG GRE CẤP TỐC (ZERO-FRICTION DESKTOP-WEB APP)**

---

## 1. Kiến trúc Hệ thống & Triển khai (Architecture & Deployment)

* **Mô hình hoạt động:** 100% Client-side Static Web Application, triển khai trực tiếp trên GitHub Pages (Zero-build pipeline).
* **Công nghệ cốt lõi:**
  * **HTML5:** Semantic HTML, hỗ trợ `aria-*` và điều hướng bàn phím toàn diện (Mouseless operation).
  * **CSS3:** Flexbox/CSS Grid, CSS Variables, chuyển cảnh tức thì (`120ms ease-out`) tối ưu phản xạ học tập.
  * **Vanilla JavaScript (ES6+ Modules):** Kiến trúc module hướng sự kiện kết hợp State Machine điều phối phiên học.
* **Môi trường Sinh dữ liệu ngoại tuyến (Offline Data Pipeline):**
  * Script Python được quản lý độc quyền bởi `uv` (`uv run python -m scripts.generate_data`).
  * Bước 1 chuẩn hóa từ vựng dùng pipeline xác định Non-LLM (`word_forms`, Datamuse API, NLTK WordNet, từ điển SQLite Anh–Việt).
  * Bước 2 kết nối trực tiếp với Local LLM Server (`http://localhost:9931/v1/chat/completions`, OpenAI-compatible) áp dụng JSON Schema, đa luồng và streaming checkpoint.

* **Cấu trúc thư mục nguồn:**

```text
├── sw.js                         # Service Worker PWA cache tĩnh (learngre-v4, hỗ trợ học offline)
├── index.html                    # Giao diện chính (Top bar, Split containers, 4 Modals)
├── wordbank.csv                  # Danh sách 960 từ gốc Magoosh GRE (32 Groups × 30 từ)
├── pyproject.toml                # Khai báo phụ thuộc Python quản lý qua uv
├── data/
│   ├── vocab.jsonl               # 960 từ vựng (32 Groups, 30 từ/Group) dạng JSON Lines
│   └── question_templates.jsonl  # 8.640 câu hỏi ngữ cảnh Text Completion (TC 4 lựa chọn)
├── scripts/
│   ├── __init__.py               # Package marker
│   ├── config.json               # Cấu hình tập trung duy nhất cho cả Frontend JS và Pipeline Python
│   ├── dictionary_en_vi.db       # CSDL SQLite từ điển Anh–Việt cho Bước 1
│   └── generate_data.py          # Pipeline sinh dữ liệu từ wordbank.csv sang vocab.jsonl & question_templates.jsonl
├── css/
│   ├── base.css                  # Biến màu, CSS reset, typography, animation, Theme dark/light
│   ├── layout.css                # Window frame, draggable split-pane, sidebar, drawer
│   ├── components.css            # Progress bar, option cards, rationales, keycap badges, dashboard
│   └── responsive.css            # Breakpoints thích ứng đa thiết bị (Tablet <= 1023px, Mobile <= 767px)
└── js/
    ├── config.js                 # Nạp cấu hình động từ scripts/config.json (APP_CONFIG) cho toàn bộ frontend
    ├── app.js                    # Entry point (AppController), điều phối view, phím tắt toàn cục
    ├── storage.js                # Quản lý localStorage, streak/activity, Export/Import JSON & Sync Code Gzip+Base64
    ├── srs.js                    # Cram-Mode SRS 4 cấp độ, Implicit Telemetry & SRS_CONFIG đọc từ APP_CONFIG
    ├── distractor.js             # Engine lọc distractor phía client cho Flash Recall & Reverse Flash
    ├── session.js                # SessionManager: Adaptive Session Generator & Redemption Loop
    └── ui.js                     # Render DOM, Zero-click evaluation, Web Speech API TTS, Dashboards
```

---

## 2. Đặc tả Giao diện & Trải nghiệm Người dùng (Zero-Friction UI/UX)

### 2.1. Thẩm mỹ Thiết kế (Desktop Minimalist Aesthetic & Dual Themes)

* **Hỗ trợ 2 Chế độ Theme (Dual Theme Support):**
  * **Chế độ Tối (Dark Mode - Mặc định, tông Xanh–Đen `data-theme="dark"`):**
    * Nền chính (`--bg-primary`): `#171b26`, nền phụ (`--bg-secondary`): `#10141d`, nền card/khung (`--bg-tertiary` / `--bg-elevated`): `#1e2332` / `#252b3d`.
    * Đường viền (`--border-color`): `#262d3e` (`1px solid`).
    * Typography: Tiêu đề `#f8fafc`, nội dung `#cbd5e1` (câu TC `.tc-sentence` có `font-size: 18px`, `line-height: 1.7`), nhãn phụ `#8494ab`.
  * **Chế độ Sáng (Light Mode - Tông Xanh–Trắng):**
    * Nền chính: `#ffffff`, nền phụ/sidebar: `#f0f4f9`, nền tertiary: `#f7f9fc`.
    * Đường viền: `#dbe4ef` (`1px solid`).
    * Typography: Tiêu đề `#0c1e38`, nội dung `#1e2f47` (câu TC `.tc-sentence` có `font-size: 18px`, `line-height: 1.7`), nhãn phụ `#5a718d`.
  * **Phản hồi tức thì (Instant Feedback chung):**
    * **Đúng (Success):** Light Mode dùng nền `#ecfdf5`, viền `#10b981`, chữ `#047857`; Dark Mode dùng nền `rgba(46, 160, 67, 0.18)`, viền `#2ea043`, chữ `#3fb950`.
    * **Sai (Error):** Light Mode dùng nền `#fef2f2`, viền `#ef4444`, chữ `#991b1b`; Dark Mode dùng nền `rgba(239, 68, 68, 0.15)`, viền `#ef4444`, chữ `#fca5a5`.
  * **Accent Color:** Xanh dương đơn sắc (`#3b82f6` ở Dark Mode, `#2563eb` ở Light Mode), duy trì nhất quán tông đơn sắc trên toàn bộ giao diện kể cả khi đạt Streak >= 5.
  * **Theme Toggle & Audio Settings:** Nút chuyển đổi nhanh theme và bật/tắt tự động phát âm có mặt trên cả Top-bar (`topbar-theme-btn`, `topbar-audio-btn`) và Header trong phiên học (`session-theme-btn`, `session-audio-btn`), kèm hộp thoại tùy chỉnh âm lượng, tốc độ, cao độ, tự động phát âm và giọng đọc Web Speech API (`audio-settings-modal`).
  * **Dashboard Thống kê Tổng hợp (Overview Dashboard):** Cung cấp KPI tổng quan, biểu đồ hoạt động kiểu GitHub Heatmap 52 tuần, phân bổ 5 cấp độ Leitner SRS (L0–L4) và ma trận tiến độ 32 Groups.
  * **Làm quen Từ mới (Pre-Session Flashcard Preview):** Trước mỗi phiên học (trừ chế độ `speed_match_only`) có từ Level 0, hệ thống hiển thị bộ thẻ Flashcard giới thiệu nghĩa tiếng Việt, `mnemonic`, định nghĩa tiếng Anh, ví dụ ngữ cảnh GRE, đồng nghĩa/trái nghĩa và họ từ trước khi vào bài trắc nghiệm.
* **Thanh tiến độ phiên học:** Cơ chế Thích ứng Linh hoạt (Adaptive Hybrid Progress Bar):
  * Khi $\le 30$ câu: Segmented Bar chia ô từng câu với khoảng cách co giãn động (`4px` khi $\le 12$ câu, `3px` khi $13\text{–}20$ câu, `2px` khi $21\text{–}30$ câu), phản hồi màu xanh/đỏ tức thì.
  * Khi $> 30$ câu (Tổng ôn tới hạn, Review lớn): Continuous Stacked Bar liền mạch hiển thị đa sắc (Xanh lá đúng / Đỏ sai / Active indicator) cùng chip thống kê mini `✓ Đúng • ✗ Sai`.

### 2.2. Cơ chế Tương tác Tức thời (Auto-Submit & Zero-Click Submit)

Loại bỏ toàn bộ các nút bấm xác nhận rườm rà ("Submit", "Chắc chắn", "Đoán"). Thao tác lựa chọn kích hoạt chấm điểm ngay lập tức:

| Loại câu hỏi | Cơ chế Tương tác & Chấm điểm Tự động | Hành động Chuyển câu |
| --- | --- | --- |
| **1. Speed Match** (Ghép 4 cặp từ - nghĩa) | Nhấp chuột hoặc bấm phím: Cho phép chọn 2 chiều (Từ vựng -> Nghĩa HOẶC Nghĩa -> Từ vựng). Phím `1-4` chọn Từ vựng, `Q, W, E, R` chọn Nghĩa. Đúng: Nháy xanh `300ms` rồi cặp thẻ mờ đi (`opacity: 0.2`). Sai: Nháy đỏ `200ms` và hủy chọn. | Hoàn tất 4 cặp: Tự động chuyển câu tiếp theo sau `550ms`. |
| **2. Flash Recall** (Trắc nghiệm nghĩa nhanh, 4 lựa chọn) | Hiển thị 1 từ vựng cùng 4 phương án định nghĩa (hiển thị song song nghĩa tiếng Việt và định nghĩa tiếng Anh nếu khác nhau). **Bấm chọn 1 đáp án là chấm điểm ngay lập tức.** | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |
| **3. Reverse Flash Recall** (Trắc nghiệm nhận diện từ vựng ngược, 4 lựa chọn) | Hiển thị nghĩa tiếng Việt và định nghĩa tiếng Anh của từ vựng cùng 4 phương án là các từ tiếng Anh cùng từ loại (chỉ fallback khác từ loại nếu hết nguồn). **Bấm chọn 1 đáp án là chấm điểm ngay lập tức.** | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |
| **4. Text Completion (TC)** (1 chỗ trống, 4 lựa chọn) | **Single-Action Trigger:** Click chuột hoặc bấm phím `1-4`, hệ thống khóa đáp án, chấm điểm, điền từ vào `[BLANK]` và hiển thị khung giải thích/dịch ngữ cảnh kèm bảng tra cứu 4 lựa chọn. | Bấm `Space`, `Enter` hoặc click nút "Tiếp tục". |

### 2.3. Hệ thống Phím tắt Thống nhất (Mouseless Workflow)

Tất cả các dạng trắc nghiệm đơn đều chuẩn hóa về dãy phím `1-4`:

| Phím tắt | Chức năng trong Hệ thống |
| --- | --- |
| **`1` - `4`** | Chọn phương án tương ứng trong câu **Flash Recall**, **Reverse Flash Recall** hoặc **Text Completion (TC)** (chấm điểm tức thì). |
| **`1` - `4`** & **`Q, W, E, R`** | Trong câu **Speed Match**: Phím `1-4` chọn cột Từ vựng bên trái; phím `Q, W, E, R` chọn cột Định nghĩa bên phải (cho phép chọn linh hoạt 2 chiều). |
| **`P`** | Phát âm từ vựng hiện tại qua Web Speech API (hoạt động ở màn hình **Làm quen từ mới** và trước khi chốt đáp án ở **Flash Recall** / **Speed Match**; bị khóa trước khi trả lời ở **TC** và **Reverse Flash Recall** để tránh lộ đáp án; sau khi chốt đáp án, người dùng bấm nút Nghe trên giao diện). |
| **`Space`** hoặc **`Enter`** | Sau khi bảng kết quả/giải thích hiển thị: chuyển sang câu hỏi tiếp theo (khi đang chờ tiếp tục, các phím khác ngoài `Space`/`Enter` tạm khóa); ở màn hình **Làm quen từ mới**: chuyển thẻ kế tiếp / bắt đầu làm bài; trên **Group Dashboard**: phím `Space` khởi chạy phiên học chuẩn. |
| **`←` / `→`** | Di chuyển qua lại giữa các thẻ ở màn hình **Làm quen từ mới**. |
| **`M`** | Khởi chạy nhanh chế độ **Speed Match** khi đang ở **Group Dashboard**. |
| **`S`** | Gắn cờ hoặc bỏ cờ từ vựng vào Sổ tay câu sai (ở màn hình **Làm quen từ mới** và trước khi chốt đáp án trong phiên học). |
| **`R`** | Khởi chạy ngay phiên **Tổng ôn tới hạn** trên toàn bộ các Group (khi ở Group Dashboard hoặc Overview Dashboard). |
| **`D`** | Mở **Dashboard Thống kê & Biểu đồ Heatmap** tổng hợp (khi ở ngoài phiên học). |
| **`H`** | Quay về **Danh sách Groups (Trang chủ)** khi ở ngoài phiên học. |
| **`O`** | Mở hộp thoại **Cài đặt Chế độ Câu hỏi** (khi ở ngoài phiên học). |
| **`Esc`** | Đóng hộp thoại Modal đang mở; hoặc thoát phiên học / Overview / Error Notebook để quay về **Group Dashboard** (thoát phiên trực tiếp không lưu trạng thái tạm dừng giữa phiên). |
| **`?`** | Bật/tắt bảng trợ giúp phím tắt bất kỳ lúc nào. |

### 2.4. Khả năng thích ứng Đa màn hình (Responsive Design)

* **Desktop (>= 1024px):** Giao diện 2 cột dạng Split-Pane có thể kéo giãn chiều rộng sidebar (`260px` – `460px`, mặc định `320px`). Cột trái hiển thị thanh tìm kiếm, điều hướng nhanh, Chế độ học tập (Lộ trình Chuẩn / Cram), danh sách 32 Group, nút Bảng phím tắt, Sao lưu dữ liệu, Cài đặt Chế độ Câu hỏi và Cài đặt Âm lượng; cột phải là không gian thực hành. Khi vào phiên học (`body.in-session`), cả thanh top-bar chung lẫn sidebar và split-handle đều được tự động ẩn hoàn toàn để tập trung 100% không gian cho phiên làm bài.
* **Tablet (768px - 1023px):** Cột trái thu gọn vào Collapsible Drawer (mở bằng nút menu Hamburger).
* **Mobile (< 768px):** Giao diện 1 cột tối ưu cho cảm ứng, chuyển đổi chế độ học và các chức năng Sao lưu/Cài đặt được tích hợp trong Sidebar Drawer (truy cập qua nút Hamburger); nút bảng phím tắt tự động ẩn trên màn hình cảm ứng (`.desktop-only`). Chiều cao nút lựa chọn (`.option-card`) tối thiểu `52px`. Nút "Tiếp tục" (`.session-footer-bar .btn-primary`) hiển thị full-width theo dòng chảy tự nhiên bên dưới phần giải thích (`position: static`, chiều cao `44px`).

---

## 3. Cấu trúc Dữ liệu & Lưu trữ (Data Specifications)

### 3.1. Lược đồ Từ vựng (`data/vocab.jsonl`)

Mỗi dòng trong `data/vocab.jsonl` là một đối tượng JSON biểu diễn một mục từ vựng hoàn chỉnh (tổng 960 dòng):

```json
{"id": "g1_w01", "word": "abound", "group": 1, "pos": "verb", "forms": {"noun": ["abundance"], "verb": ["abound"], "adj": ["abundant"], "adv": ["abundantly"]}, "definitions": ["to exist in large numbers or amounts", "to be plentiful or abundant"], "vi_gloss": "dồi dào, phong phú, tràn ngập", "synonyms": ["overflow", "swarm", "teem"], "antonyms": ["fall short", "lack", "fail"], "mnemonic": "Gốc unda (sóng trào dâng)..."}
```

> [!NOTE]
> **Đồng bộ bộ từ gốc Magoosh (`wordbank.csv`):**
> - Toàn bộ 960 mục từ (32 Groups × 30 từ) giữ nguyên cấu trúc đồng bộ với nguồn Magoosh GRE. Từ `cumbersome` xuất hiện ở cả Group 11 (`g11_w07`) và Group 22 (`g22_w03`) theo đúng danh sách gốc; phía client tra cứu theo `id` / `group` (`findVocabEntry`) để không ghi đè dữ liệu giữa 2 nhóm.
> - Kho Magoosh chỉ có 1 trạng từ (`adv`) là `utterly` (`g5_w28`); các câu hỏi thuộc từ loại này sử dụng danh sách `academic_fallback_words.adv` làm distractor bổ sung và được tra cứu đầy đủ nghĩa trên giao diện.

### 3.2. Lược đồ Kho Câu hỏi Text Completion (`data/question_templates.jsonl`)

Mỗi dòng là một câu hỏi học thuật Text Completion hoàn chỉnh (1 chỗ trống `[BLANK]`, đúng 4 lựa chọn gồm 1 đáp án đúng và 3 distractors gán sẵn; mặc định `tc_questions_per_word = 9`, tổng cộng `8.640` câu cho 960 mục từ):

```json
{"id": "q_abate_tc01", "target_id": "g3_w01", "type": "TC", "domain": "Natural Sciences", "sentence": "Despite the implementation of cooling systems, the volcanic eruption’s thermal output failed to [BLANK] because fresh magma continued to surge from the mantle.", "pos_required": "verb", "form_required": "base", "clue": "Despite... cooling systems, the thermal output failed to [BLANK] because fresh magma continued to surge", "correct_answer": "abate", "distractors": ["abjure", "betray", "burgeon"], "rationale": "Mặc dù đã triển khai các hệ thống làm mát, nhiệt lượng từ vụ phun trào núi lửa vẫn không thể giảm bớt (abate) vì magma mới liên tục trồi lên từ lớp phủ."}
```

### 3.3. Lược đồ Lưu trữ Trình duyệt (`localStorage` – Key: `GRE_PROGRESS_DATA`)

Đơn giản hóa lược đồ theo dõi tiến độ, tập trung vào cấp độ SRS, số lần đúng liên tiếp, phản xạ và lịch sử hoạt động theo ngày:

```json
{
  "version": "4.0",
  "last_backup": "2026-10-22T06:00:00Z",
  "progression": {
    "current_group": 1,
    "unlocked_groups": [1],
    "daily_streak": 4,
    "last_active_date": "2026-10-24",
    "today_sessions_count": 2,
    "today_sessions_date": "2026-10-24"
  },
  "ui_prefs": {
    "sidebar_width": 320,
    "study_mode": "guided",
    "theme": "dark",
    "auto_audio": true,
    "audio_volume": 1.0,
    "audio_rate": 0.95,
    "audio_pitch": 1.05,
    "preferred_voice_name": "",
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
  },
  "activity": {
    "2026-10-24": 2
  }
}
```

---

## 4. Hệ thống Đánh giá Sự thông thuộc & Nhận diện Đoán mò (Implicit Telemetry)

### 4.1. Phân tích Tốc độ Phản hồi (Behavioral Telemetry)

Hệ thống đo thời gian thực tế từ khi câu hỏi hiển thị đến khi người dùng chốt đáp án ($\Delta t$):

* **Thời gian kỳ vọng ($T_{\text{expected}}$):**
  * Câu **Flash Recall** & **Reverse Flash Recall** (và mặc định ngoài TC): $T_{\text{expected}} = 3.0\text{s}$.
  * Câu **Text Completion (TC)**: $T_{\text{expected}} = 3.5\text{s} + (\text{Số từ của câu} \times 0.22\text{s})$.

* **Phân loại trạng thái phản xạ (Trong `classifyTelemetry`):**
  1. **Fluent Recall (Nhuần nhuyễn):** $\Delta t \le 1.8 \times T_{\text{expected}}$.
  2. **Hesitant Recall (Ngập ngừng / Nghi ngờ đoán mò):** $\Delta t > 1.8 \times T_{\text{expected}}$.
  3. **Blind Tap (Bấm bừa không đọc đề):** $\Delta t < 1.2\text{s}$ ở câu TC khi đang ở lần gặp đầu tiên (`wordRec.level === 0`).

### 4.2. Quy tắc Đánh giá Thành thạo Đơn giản hóa (Streamlined Mastery Rule)

* **Điều kiện đạt Level 4 (Mastered):**
  1. Đạt tối thiểu số lần trả lời đúng liên tiếp quy định trong `SRS_CONFIG` (`consecutive_correct >= 3`).
  2. Lần trả lời gần nhất tại Level 3 phải đạt chuẩn **Fluent Recall**.
* **Giới hạn thăng cấp theo Thời gian thực (Time-Gated Spaced Promotion):** Một từ vựng ở Level >= 1 chỉ được phép thăng cấp (`Level -> Level + 1`) khi phiên học diễn ra trong ngưỡng đến hạn (`Date.now() + due_lookahead_ms >= next_review`, với `due_lookahead_ms = 15 phút`) và chưa thăng cấp trong phiên hiện tại (`!hasBeenPromotedThisSession`). Nếu luyện tập khi chưa đến hạn, từ vựng vẫn được ôn (Drill) nhưng giữ nguyên Level.

### 4.3. Phản ứng Xử lý Ngầm của Hệ thống (`evaluateWordAnswer`)

* **Đúng + Fluent Recall:** Tăng `consecutive_correct`, tăng Level SRS (nếu đủ điều kiện thăng cấp), cập nhật `next_review`. Nếu `consecutive_correct >= 3`, tự động bỏ cờ `flagged_error = false`.
* **Đúng + Hesitant Recall (hoặc Blind Tap):** Giao diện vẫn hiển thị màu Xanh (Đúng), đánh dấu `retestNeeded = true` để đẩy vào **Redemption Loop** ở cuối phiên:
  * Nếu đang ở **Level 0**: Nâng lên **Level 1** (`next_review = 4 giờ`), giữ `consecutive_correct = 0`.
  * Nếu đang ở **Level 1–3**: Giữ nguyên Level hiện tại; nếu đã trong ngưỡng đến hạn (`isDueForReview`) thì đặt lại `next_review` theo chu kỳ của Level hiện tại.
  * Nếu đang ở **Level 4**: Giữ nguyên Level 4 và đặt lại `next_review` sau **1 giờ** (`penalty_reset_hours`).
* **Sai (Incorrect):** Giáng cấp SRS theo bảng Leitner, tăng `mistake_count`, reset `consecutive_correct = 0`, đẩy từ vào **Redemption Loop**.
* **Riêng bài Speed Match:** Không gọi `evaluateWordAnswer`; khi hoàn thành cả 4 cặp mà có ít nhất 1 lần ghép sai, các từ liên quan trong cặp sai được cộng `mistake_count`, tự gắn cờ `flagged_error = true` nếu `mistake_count >= 2`, và được đẩy vào **Redemption Loop** (trừ khi đang ở chế độ `speed_match_only`).

---

## 5. Lộ trình Học theo Group & Cấu trúc Phiên học Linh hoạt (Adaptive Session)

### 5.1. Cơ chế Học theo Group & Chế độ Luyện tập Linh hoạt

* Kho từ 960 từ được chia thành **32 Groups** (chuẩn hóa chính xác 30 từ/Group từ `wordbank.csv`).
* **Hai chế độ điều hướng Group linh hoạt:**
  * **Chế độ Lộ trình Chuẩn (Guided Mastery Mode - Mặc định):** Bắt đầu tuần tự từ `Group 1`. Khi kết thúc phiên học dạng `standard`, tự động mở khóa `Group N + 1` nếu **toàn bộ 30 từ trong Group hiện tại đã được nạp (không còn từ nào ở Level 0)**; mốc hoàn thành xuất sắc (Mastery) được tính khi đạt `>= 85%` từ ở Level 3 trở lên.
  * **Chế độ Cấp tốc / Tự do (Cram Override / Diagnostic Mode):** Cho phép người học chủ động chọn bất kỳ Group nào trong 32 Groups để luyện tập ngay lập tức mà không bị khóa trên giao diện Sidebar/Matrix, đồng thời dữ liệu SRS vẫn được ghi nhận độc lập theo từng từ.

### 5.2. Cấu trúc Phiên học Linh hoạt (`SessionManager`)

Thuật toán phân bổ câu hỏi linh hoạt dựa trên danh sách từ cần ôn tập và học mới:

1. **Phân bổ Nhóm từ Mục tiêu cho mỗi Phiên (`standard`, tối đa ~12 từ):**
   * **Review Pool (Ưu tiên cao, tối đa 5 slot):** Các từ đến hạn ôn tập (`next_review <= Now + 15 phút`) hoặc đang bị gắn cờ trong `Error Notebook` (lấy tối đa 3 từ ở Group hiện tại + tối đa 3 từ ở các Group trước, rồi lấp đầy đến 5 slot nếu còn trống).
   * **New Words Pool:** Các từ mới (Level 0) thuộc Group hiện tại (lấp tiếp cho đủ 12 từ).
   * **Active Learning Pool:** Các từ đang ở Level 1 hoặc Level 2 thuộc Group hiện tại chưa tới hạn ôn (lấp nốt cho đủ 12 từ; nếu vẫn `< 4` từ thì lấy thêm từ trong Group hiện tại).
   * Ngoài ra có các chế độ chuyên biệt: `all_due` (tất cả từ tới hạn trên toàn bộ 32 Groups), `errors` (tất cả từ đang gắn cờ `flagged_error`), và `speed_match_only` (tối đa 3 lượt Speed Match × 4 cặp).
2. **Cơ chế Điều phối Dạng câu hỏi:**
   * **Làm nóng (Warm-up):** Nếu người dùng bật `speed_match` và phiên có $\ge 4$ từ, bắt đầu bằng 1 bài **Speed Match** (ghép 4 cặp từ–nghĩa). 4 từ xuất hiện trong bài Speed Match này được đẩy xuống cuối hàng đợi câu hỏi chính để kiểm tra trí nhớ trễ (delayed recall), tránh hiệu ứng nhớ tức thì (recency bias). Nếu tắt `speed_match` hoặc `< 4` từ, phiên đi thẳng vào phần Trọng tâm.
   * **Trọng tâm (Core):** Phân bổ ngẫu nhiên 1 trong các dạng câu hỏi đang được người dùng bật (`TC`, `FLASH`, `REVERSE_FLASH`) cho mỗi từ trong phiên.
   * **Vòng lặp Gỡ lỗi (Redemption Loop):** Xuất hiện ở cuối phiên nếu có câu trả lời sai hoặc đúng nhưng `Hesitant` / `Blind Tap` (hiện tại `queueRedemption` tạo lại câu hỏi ngẫu nhiên trong các dạng đang bật, trừ `speed_match_only` không có redemption).
3. **Màn hình Tổng kết Phiên (Session Summary):**
   * Hiển thị tỷ lệ chính xác (%), tốc độ phản xạ trung bình, số từ đã thăng cấp, tiến độ Group (hoặc số từ hoàn thành nếu là `all_due`), số phiên đã hoàn thành trong ngày và thông báo mở khóa Group kế tiếp (nếu đạt điều kiện).

### 5.3. Chiến lược Distractor cho Text Completion & Flash Recall

Hệ thống giữ dữ liệu distractor tiền sinh trong `question_templates.jsonl` làm lớp dự phòng (fallback), đồng thời phía client (`js/distractor.js` & `js/session.js`) chọn distractor **động theo SRS** cho cả Text Completion, Flash Recall và Reverse Flash Recall:

* **Phần A – Distractor dự phòng tĩnh ngoại tuyến (`scripts/generate_data.py`):**
  * **Phân tách Trách nhiệm:** Local LLM chỉ sáng tác ngữ cảnh học thuật, `domain`, `logic_blueprint`, `clue` và `rationale` (dịch nghĩa tiếng Việt); Python Engine đảm nhiệm kiểm định và gán bộ `distractors` cùng từ loại làm phương án dự phòng trong `question_templates.jsonl`.
  * **Nguồn & Thứ tự ưu tiên ngoại tuyến:** Antonym preference -> Cùng Group (`Group === N`) -> Các Group trước (`Group < N`) -> `academic_fallback_words`.

* **Phần B – Chọn Distractor động phía client (`js/distractor.js` & `js/session.js`):**
  * **Text Completion (`TC`):** Chọn động cùng từ loại (`requireSamePos = true`, `allowCrossPosFallback = false`) để đảm bảo đúng ngữ pháp chỗ trống `[BLANK]`, bỏ giới hạn Group (`allow_future_groups = true`), ưu tiên kho từ đã gặp (`level > 0`), và chỉ fallback sang `tpl.distractors` nếu không đủ 3 từ.
  * **Flash Recall & Reverse Flash (`FLASH`, `REVERSE_FLASH`):** Bỏ giới hạn Group (`allow_future_groups = true`) và bỏ bắt buộc cùng từ loại (`allow_cross_pos_primary = true`), gộp ứng viên đa từ loại trên toàn bộ kho từ. Khi các phương án trong câu có nhiều từ loại khác nhau, `js/ui.js` ẩn nhãn từ loại (`flash-pos-pill`) ở phần đề bài trước khi trả lời để tránh đoán mò theo ngữ pháp.
  * **Chống thiên kiến quen/lạ (Familiarity-Matching) & Ngẫu nhiên có trọng số:**
    1. **Với từ mục tiêu mới (`level === 0`):** Ưu tiên ghép tối đa `new_word_familiarity_target_slots` (mặc định `2`) từ đồng mức mới/ít gặp (từ `level === 0` cùng phiên học hoặc `level === 1`) để tránh lộ đáp án kiểu "3 quen 1 lạ", phần còn lại lấy từ các từ đã gặp (`level >= 2`).
    2. **Với từ mục tiêu đã gặp (`level > 0`):** Lấy mẫu ngẫu nhiên có trọng số (`level_weights` theo bậc SRS, kết hợp `flagged_error_weight_boost`) trên toàn bộ pool `level > 0` ở mọi group, kèm hệ số phạt lặp lại trong phiên (`session_repeat_penalty`) để tránh một nhóm từ lặp đi lặp lại cùng nhau.
    3. **Thứ tự Fallback khi kho `level > 0` thiếu:** `academic_fallback_words` -> từ `level === 0` ngoài phiên trong `vocab.jsonl`.
  * Nếu Pass 1 (trùng 0 từ khóa định nghĩa) chưa đủ 3 distractor, Pass 2 nới lỏng cho phép trùng tối đa `max_relaxed_keyword_overlap` (`1`) từ khóa trước khi fallback sang bước tiếp theo.

* **Các bộ lọc loại trừ dùng chung (Python Engine & Client JS):**
  1. **Đồ thị Đồng nghĩa 1-hop Hai chiều (1-hop Bidirectional Synonym Graph):** Xây dựng láng giềng trực tiếp 1-hop từ mảng `synonyms` trong `vocab.jsonl` (tránh lan truyền bắc cầu qua từ đa nghĩa); loại trừ các từ có liên kết đồng nghĩa trực tiếp với từ mục tiêu và đảm bảo các distractor được chọn không là đồng nghĩa của nhau.
  2. **Ràng buộc Hình thái Ngữ pháp Song song (Grammatical Parallelism):** Prompt LLM bắt buộc vị trí `[BLANK]` trong câu TC nhận dạng nguyên mẫu (`form_required: "base"`).
  3. **Loại trừ Biến thể Từ vựng (Lemma & Family Forms Exclusion):** Loại bỏ hai chiều mọi hình thái chia từ trong trường `forms` (noun, verb, adj, adv).
  4. **Kiểm tra Giao thoa Từ khóa Định nghĩa (Definition Keyword Overlap Filter):** Cả Python Engine và `js/distractor.js` dùng chung danh sách `definition_stopwords` (~117 từ) và ngưỡng `definition_min_keyword_length` (`3`) từ `scripts/config.json` trước khi so sánh từ khóa giữa `definitions` và `vi_gloss`.

* **Hiển thị Feedback & Bảng tra cứu 4 lựa chọn (`js/ui.js`):**
  * **Text Completion (TC):** Hiển thị manh mối (`clue`), dịch nghĩa/giải thích (`rationale`), mẹo nhớ (`mnemonic`), liên kết từ (nghĩa phụ, đồng nghĩa, trái nghĩa) và Bảng tra cứu 4 lựa chọn.
  * **Flash Recall & Reverse Flash Recall:** Hiển thị đáp án đúng (kèm nghĩa tiếng Việt, định nghĩa tiếng Anh và nút nghe phát âm), hộp ví dụ ngữ cảnh GRE (lấy ngẫu nhiên từ `question_templates.jsonl`, in đậm từ mục tiêu kèm `rationale`), mẹo nhớ (`mnemonic`), liên kết từ và Bảng tra cứu 4 lựa chọn (highlight xanh từ đúng, đỏ phương án chọn sai kèm `"(Đã chọn)"`, nút nghe từng từ).
  * Phía client thực hiện xáo trộn ngẫu nhiên 4 lựa chọn (Fisher-Yates) và ánh xạ cố định vào các phím số `1`, `2`, `3`, `4`.

---

## 6. Thuật toán Lặp lại Ngắt quãng (Cram-Mode SRS) & Sổ tay Câu sai

### 6.1. Bảng Trạng thái Leitner 4 Cấp độ

Tối ưu cho việc học cấp tốc với chu kỳ tính theo Giờ ở cấp độ đầu (cấu hình tập trung tại `scripts/config.json` và nạp động vào `SRS_CONFIG` trong `js/srs.js` qua `js/config.js`):

| Cấp độ (Level) | Trạng thái (`status`) | Chu kỳ Ôn tập (`next_review`) | Điều kiện Thăng hạng (Trong phiên học) | Điều kiện Giữ nguyên / Giáng hạng |
| --- | --- | --- | --- | --- |
| **Level 0** | Chưa học (`unseen`) | — | Trả lời Đúng (`Fluent` hoặc `Hesitant`/`Blind Tap`) -> **Lên Level 1** (`4 giờ`) | Trả lời Sai -> **Vào Level 1** (`1 giờ`, `mistake_count = 1`) |
| **Level 1** | Mới nạp / Đang yếu (`learning`) | **4 giờ** *(Ôn lại trong ngày)* | Đúng + *Fluent Recall* + trong ngưỡng đến hạn -> **Lên Level 2** (`24 giờ`) | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 1 (reset `4 giờ` nếu đã đến hạn)<br>• Sai -> Giữ Level 1 (Reset về **1 giờ**) |
| **Level 2** | Đang củng cố (`learning`) | **24 giờ (1 ngày)** | Đúng + *Fluent Recall* + trong ngưỡng đến hạn -> **Lên Level 3** (`48 giờ`) | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 2 (reset `24 giờ` nếu đã đến hạn)<br>• Sai -> **Giáng về Level 1** (4 giờ) |
| **Level 3** | Nắm vững (`reviewing`) | **48 giờ (2 ngày)** | Đúng + *Fluent Recall* + trong ngưỡng đến hạn + `consecutive_correct >= 3` -> **Lên Level 4** (`96 giờ`) | • Đúng nhưng *Hesitant* hoặc chưa đến hạn -> Giữ Level 3 (reset `48 giờ` nếu đã đến hạn)<br>• Sai -> **Giáng về Level 1** (4 giờ) |
| **Level 4** | Thành thạo (`mastered`) | **96 giờ (4 ngày)** | Đúng + *Fluent Recall* + trong ngưỡng đến hạn -> Gia hạn Level 4 (`+7 ngày / 168h`) | • Đúng nhưng *Hesitant* -> Giữ nguyên Level 4, cho ôn lại sau **1 giờ** (`penalty_reset_hours`)<br>• Chưa đến hạn -> Giữ nguyên Level 4<br>• Sai -> **Giáng về Level 2** (24 giờ) |

> [!NOTE]
> **Cửa sổ Tổng ôn đón đầu (Lookahead Window):** Hệ thống tổng ôn tập (`all_due`), đồng hồ đếm ngược trên Dashboard và kiểm tra thăng cấp SRS áp dụng cửa sổ đón đầu 15 phút (`srs.due_lookahead_minutes: 15` trong `scripts/config.json`, quy đổi sang `due_lookahead_ms` trong `js/srs.js`). Toàn bộ các từ có hạn ôn trong vòng 15 phút tới được tính vào hàng đợi ôn tập.

### 6.2. Quy tắc Sổ tay Câu sai Tự động (Error Notebook)

Từ vựng được tự động gắn cờ `flagged_error: true` khi:
1. **Sai Tốc độ cao (False Confidence):** Chọn sai ở câu TC với thời gian $\Delta t \le 3.5\text{s}$ (`text_completion_base_expected_seconds`).
2. **Sai Lặp lại:** Có `mistake_count >= 2` (bao gồm cả lỗi ghép cặp trong Speed Match) hoặc từ đang ở Level 3, 4 bị trả lời sai ở các dạng câu hỏi có chấm SRS.
3. **Thao tác Thủ công:** Người dùng click nút Ghim hoặc bấm phím `S`.
* **Tự động Bỏ cờ (Auto-Unflag):** Khi từ đạt `consecutive_correct >= 3` ở trạng thái *Fluent Recall*, cờ lỗi tự động được gỡ bỏ.

---

## 7. An toàn Dữ liệu & Lưu trữ (Data Persistence & Backup)

1. **Auto-Save từng Câu hỏi (Per-Question Checkpoint):** Lưu tiến độ vào `localStorage` ngay khi kết thúc mỗi câu hỏi, không lo mất dữ liệu khi đóng tab bất ngờ.
2. **Nhắc nhở Sao lưu Định kỳ (Backup Reminder):** Cảnh báo sao lưu sau mỗi 3 ngày (`last_backup > 3 ngày`) bằng huy hiệu cảnh báo trên nút sao lưu ở thanh điều hướng.
3. **Hỗ trợ Đa dạng Phương thức Sao lưu / Khôi phục:**
   * **Export/Import File JSON:** Tải xuống và nạp lại file sao lưu tiến độ `LearnGRE_Progress_Backup_<YYYY-MM-DD>.json`.
   * **Mã Đồng bộ Gzip + Base64 (Sync Code):** Nén toàn bộ tiến độ bằng Gzip (`CompressionStream`) rồi mã hóa thành chuỗi Base64 gọn gàng để sao chép / dán nhanh giữa các thiết bị mà không cần trung chuyển file.
4. **Hỗ trợ Offline Toàn diện (Service Worker PWA):** Tích hợp `sw.js` cache các tài nguyên tĩnh (`index.html`, `scripts/config.json`, `css/*`, `js/*`, `data/*.jsonl`, Google Fonts) với chiến lược Network-First cho code/config/data và Cache-First cho fonts/assets, giúp ứng dụng cập nhật nhanh khi online và vẫn chạy khi offline.
5. **Quản lý Cấu hình Tập trung (`scripts/config.json`):** Mọi tham số vận hành (LLM, số câu hỏi TC cần sinh mỗi từ, kích thước phiên học `session`, lưu trữ `storage`, ngưỡng hiển thị/âm thanh `ui`, danh mục dự phòng & stopwords `distractors`, ngưỡng `srs`, đường dẫn `paths`) được lưu tập trung trong `scripts/config.json` và được nạp động cho cả Frontend JS (`js/config.js`) lẫn Python (`scripts/generate_data.py`), không hardcode trong mã nguồn.

---

## 8. Quy trình Sinh Dữ liệu Ngoại tuyến (Offline Data Generation Pipeline)

### 8.1. Kiến trúc Pipeline & Cấu hình Tập trung

* **Môi trường Python:** Chạy độc quyền với `uv` (`uv run python -m scripts.generate_data`).
* **Kết nối Local LLM:** Endpoint `http://localhost:9931/v1/chat/completions` (OpenAI-compatible).
* **Tùy chọn sinh văn bản:** Áp dụng `response_format` kiểu `json_schema`, tắt suy nghĩ (`"chat_template_kwargs": { "enable_thinking": false }`), `temperature: 0.7`, `top_p: 0.80`, `presence_penalty: 1.5`, `concurrency: 4`.
* **File cấu hình (`scripts/config.json`):**
  * Lưu trữ tập trung toàn bộ các nhóm cấu hình: `llm`, `generation`, `session`, `storage`, `ui`, `distractors` (`academic_fallback_words`, `academic_fallback_entries`, `definition_stopwords`), `srs`, `vocab_generation` (`fallback_vi_gloss`), `paths`. Hỗ trợ truyền đường dẫn tùy chỉnh qua `--config`.
* **Xử lý `wordbank.csv`:**
  * Mở file với encoding `utf-8-sig` (xử lý UTF-8 BOM `\xef\xbb\xbf`).
  * Chuẩn hóa ký tự khoảng trắng không ngắt (`\xa0`) thành khoảng trắng thường.
  * Parser nhận diện dòng header nhóm (`Group N,`), tự động gom các dòng định nghĩa đa dòng thành một bản ghi hoàn chỉnh cho mỗi từ trước khi chuyển sang pipeline.

### 8.2. Quy trình Thực thi Pipeline 3 Bước & Kiểm định Toàn vẹn

Pipeline sinh dữ liệu ngoại tuyến thực thi qua `scripts/generate_data.py`:

1. **Bước 1 – Chuẩn hóa Toàn bộ Từ vựng Non-LLM (`data/vocab.jsonl`):**
   * Dùng `word_forms` sinh họ từ `forms` (noun, verb, adj, adv), truy vấn Datamuse API + NLTK WordNet xác định `pos`, `synonyms`, `antonyms`, tách `definitions` từ `wordbank.csv` và tra cứu `vi_gloss` từ CSDL SQLite `scripts/dictionary_en_vi.db`.
   * Áp dụng cơ chế checkpoint theo `id` (`g{group}_w{index:02d}`): Nếu bản ghi đã tồn tại trong `vocab.jsonl` (khi không bật `--force`), tự động bỏ qua để cho phép resume.
   * Ghi chú: Trường `mnemonic` trong `data/vocab.jsonl` được bổ sung đầy đủ cho 960 từ ở bước làm giàu dữ liệu riêng ngoài `scripts/generate_data.py`.
2. **Bước 2 – Sinh Ngữ cảnh Text Completion (LLM Context Authoring):**
   * LLM nhận từ mục tiêu, `pos`, `domain` được phân bổ xoay vòng theo `academic_domains`, `definitions` và `vi_gloss`; sinh JSON gồm `domain`, `logic_blueprint`, `complete_sentence` (chứa từ mục tiêu dạng nguyên mẫu không chia thì/số), `clue` (không chứa từ mục tiêu) và `rationale` (dịch nghĩa câu tiếng Việt kèm từ tiếng Anh mấu chốt trong ngoặc).
   * Python kiểm tra chống rò rỉ đáp án/biến thể, thay thế từ mục tiêu thành `[BLANK]`, chuẩn hóa mạo từ `a/an [BLANK]` và hỗ trợ chạy đa luồng với checkpoint theo `id` (`q_{word}_tc{index:02d}`, hoặc `q_{word}_g{group}_tc{index:02d}` cho từ trùng như `cumbersome`).
3. **Bước 3 – Gán Distractor & Kiểm định Toàn vẹn Tự động (Python Engine & Integrity Assertion):**
   * Python nạp toàn bộ `data/vocab.jsonl` để xây dựng **1-hop Bidirectional Synonym Graph** và bảng tra cứu từ loại.
   * Python tự động chọn 3 distractors theo thứ tự: Antonym preference -> Cùng Group (Intra-Group) -> Các Group trước (`Group < N`) -> Academic Core Fallback (`scripts/config.json`).
   * **Bộ lọc loại trừ:** Loại bỏ từ trong tập láng giềng đồng nghĩa 1-hop, cùng họ từ (`forms`) hai chiều, và giao thoa từ khóa định nghĩa (sau khi lọc stopwords); đảm bảo 3 distractor không là đồng nghĩa của nhau.
   * **Kiểm định Toàn vẹn (`run_comprehensive_integrity_check`):** Script quét 100% câu hỏi trước khi kết thúc (hoặc chạy độc lập qua `--verify`):
     * Khẳng định mọi câu hỏi đều có `[BLANK]` và không trùng lặp nguyên văn câu.
     * Khẳng định đúng 4 lựa chọn duy nhất không trùng lặp và không có distractor nào chia sẻ liên kết đồng nghĩa 1-hop với từ đúng.
     * Khẳng định không rò rỉ đáp án đúng bên ngoài `[BLANK]`.
     * Báo lỗi `AssertionError` ngay lập tức nếu phát hiện vi phạm.
