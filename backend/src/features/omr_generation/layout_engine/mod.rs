/// GenAlpha OMR Layout Engine
///
/// A constraint-based page composition system — every component positions itself
/// relative to a pre-computed Region. Nothing uses arbitrary coordinates.
///
/// Architecture:
///   LayoutTree::compute(question_count, option_mode)
///       └─► produces 8 Regions (header, subject_banner, exam_info_bar,
///                                student_panel, instructions_panel,
///                                answer_grid, official_use, footer)
///   Section renderers receive only their Region and draw inside it.

// ─────────────────────────────────────────────────────────────────────────────
// Page constants
// ─────────────────────────────────────────────────────────────────────────────

pub const PAGE_W: f32 = 210.0; // A4 portrait width  (mm)
pub const PAGE_H: f32 = 297.0; // A4 portrait height (mm)
pub const MARGIN: f32 = 10.0;  // safe content margin on each side (mm)
pub const CONTENT_W: f32 = PAGE_W - 2.0 * MARGIN; // 190 mm

/// 12-column grid — each column = CONTENT_W / 12 = 15.833 mm
pub const NUM_COLS: u8 = 12;
pub const COL_W: f32 = CONTENT_W / NUM_COLS as f32; // ≈ 15.833 mm

// ─────────────────────────────────────────────────────────────────────────────
// Spacing scale — vertical rhythm (all margins/paddings derived from these)
// ─────────────────────────────────────────────────────────────────────────────

pub const SP_1: f32 = 4.0;
pub const SP_2: f32 = 8.0;
pub const SP_3: f32 = 12.0;
pub const SP_4: f32 = 16.0;
pub const SP_6: f32 = 24.0;
pub const SP_8: f32 = 32.0;

// ─────────────────────────────────────────────────────────────────────────────
// Typography tokens (font sizes in points)
// ─────────────────────────────────────────────────────────────────────────────

pub const FONT_XL: f64 = 14.0; // school name — primary visual anchor
pub const FONT_L:  f64 = 11.0; // subject banner / logo text
pub const FONT_M:  f64 =  9.0; // section header labels
pub const FONT_BODY: f64 = 7.5; // field values, answer options
pub const FONT_CAP:  f64 = 6.5; // column headers, section labels
pub const FONT_SM:   f64 = 5.5; // metadata, captions
pub const FONT_XS:   f64 = 4.5; // fine print, helper notes

// ─────────────────────────────────────────────────────────────────────────────
// Approximate character width ratio: pt × PT_TO_MM × ratio = char width in mm
// Helvetica uppercase bold ≈ 0.68, mixed bold ≈ 0.60, mixed regular ≈ 0.55
// ─────────────────────────────────────────────────────────────────────────────

pub const PT_TO_MM: f32 = 0.3528; // 1 pt = 25.4/72 mm

pub fn approx_text_width(text: &str, font_pt: f64, char_ratio: f32) -> f32 {
    text.len() as f32 * font_pt as f32 * PT_TO_MM * char_ratio
}

// ─────────────────────────────────────────────────────────────────────────────
// Grid helpers
// ─────────────────────────────────────────────────────────────────────────────

/// X-coordinate of the left edge of column `col` (0-indexed from MARGIN)
pub fn col_x(col: u8) -> f32 {
    MARGIN + col as f32 * COL_W
}

/// Total width of `span` consecutive columns (no inter-column gap)
pub fn col_span_w(span: u8) -> f32 {
    span as f32 * COL_W
}

// ─────────────────────────────────────────────────────────────────────────────
// Region — the fundamental layout unit
// ─────────────────────────────────────────────────────────────────────────────

#[derive(Debug, Clone)]
pub struct Region {
    /// Left edge x (mm from page left)
    pub x: f32,
    /// Top edge y (mm from page top)
    pub y: f32,
    /// Total width (mm)
    pub w: f32,
    /// Total height (mm)
    pub h: f32,
    /// Horizontal padding inside region
    pub pad_x: f32,
    /// Vertical padding inside region
    pub pad_y: f32,
}

impl Region {
    pub fn new(x: f32, y: f32, w: f32, h: f32, pad_x: f32, pad_y: f32) -> Self {
        Self { x, y, w, h, pad_x, pad_y }
    }

    // ── Derived geometry ───────────────────────────────────────────────────

    /// Left x after horizontal padding
    pub fn inner_x(&self) -> f32 { self.x + self.pad_x }
    /// Top y after vertical padding
    pub fn inner_y(&self) -> f32 { self.y + self.pad_y }
    /// Inner usable width
    pub fn inner_w(&self) -> f32 { self.w - 2.0 * self.pad_x }
    /// Inner usable height
    pub fn inner_h(&self) -> f32 { self.h - 2.0 * self.pad_y }
    /// Horizontal center x of the total region
    pub fn center_x(&self) -> f32 { self.x + self.w / 2.0 }
    /// Right edge x
    pub fn right(&self) -> f32 { self.x + self.w }
    /// Bottom edge y (from page top)
    pub fn bottom(&self) -> f32 { self.y + self.h }

    /// X start to horizontally center `text` at a given font size.
    /// `char_ratio` — see PT_TO_MM note above.
    pub fn text_center_x(&self, text: &str, font_pt: f64, char_ratio: f32) -> f32 {
        let tw = approx_text_width(text, font_pt, char_ratio);
        (self.x + self.w / 2.0 - tw / 2.0).max(self.inner_x())
    }

    /// X start to right-align `text` at a given font size inside the region.
    pub fn text_right_x(&self, text: &str, font_pt: f64, char_ratio: f32) -> f32 {
        let tw = approx_text_width(text, font_pt, char_ratio);
        (self.right() - self.pad_x - tw).max(self.inner_x())
    }

    /// Vertical center y for a text baseline (approximate).
    /// `font_pt` — font size in points.
    pub fn vcenter_text_y(&self, font_pt: f64) -> f32 {
        let text_h = font_pt as f32 * PT_TO_MM * 0.75; // cap height ≈ 75% of em
        self.y + self.h / 2.0 + text_h / 2.0
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// LayoutTree — all page regions, computed once before any drawing
// ─────────────────────────────────────────────────────────────────────────────

pub struct LayoutTree {
    pub page_w:  f32,
    pub page_h:  f32,
    pub margin:  f32,
    pub content_w: f32,

    /// "DO NOT FOLD OR STAPLE" system banner Y (above all regions)
    pub top_banner_y: f32,

    /// Header: [logo 3 cols] [school 6 cols] [QR+meta 3 cols]
    pub header: Region,

    /// Colored subject name strip
    pub subject_banner: Region,

    /// Six equal-width exam metadata cells
    pub exam_info_bar: Region,

    /// Student information card  (left, 7 cols)
    pub student_panel: Region,

    /// Exam instructions card    (right, 5 cols)
    pub instructions_panel: Region,

    /// Answer bubble grid        (full width, fills remaining space)
    pub answer_grid: Region,

    /// Footer strip
    pub footer: Region,

    // ── Computed bubble metrics for the answer grid ─────────────────────────

    /// Vertical pitch between bubble rows (adaptive, clamped to [4.5, 8.5] mm)
    pub v_pitch: f32,
    /// Questions per column (ceil(question_count / 4))
    pub rows_per_col: u32,
    /// Number of answer options (4 or 5)
    pub num_options: u32,
    /// Horizontal pitch between bubble centres in a row
    pub h_pitch: f32,
    /// Bubble radius
    pub bubble_r: f32,
    /// Y of the top of the first bubble row inside the answer grid
    pub grid_content_top: f32,
}

impl LayoutTree {
    pub fn compute(question_count: u32, option_mode: &str) -> Self {
        let page_w    = PAGE_W;
        let page_h    = PAGE_H;
        let margin    = MARGIN;
        let content_w = CONTENT_W;

        let num_options: u32 = if option_mode.to_uppercase().contains('E') { 5 } else { 4 };
        let rows_per_col = (question_count + 3) / 4;

        // ── Bottom-up reservation ─────────────────────────────────────────
        // Lock footer from the page bottom, then grow the answer_grid upward.

        let bot_margin  = 8.0f32;           // bottom safe margin
        let footer_h    = 12.0f32;          // smaller, strict footer

        let footer_y   = page_h - bot_margin - footer_h;

        // ── Top-down allocation ───────────────────────────────────────────

        // Reserve top: registration marks (3 mm squares) + "DO NOT FOLD" banner
        let top_banner_y = 3.5f32;
        let mut y = 9.0f32; // strict bounding box starts here

        // Header: 32 mm tall 
        let header_h = 32.0f32;
        let header = Region::new(margin, y, content_w, header_h, 0.0, 0.0);
        y += header_h; // NO GAP. Strict tabular snap

        // Subject banner: 9 mm
        let subject_h = 9.0f32;
        let subject_banner = Region::new(margin, y, content_w, subject_h, SP_1, 0.0);
        y += subject_h; // NO GAP.

        // Exam info bar: 15 mm (labels + values)
        let info_h = 15.0f32;
        let exam_info_bar = Region::new(margin, y, content_w, info_h, 0.0, 0.0);
        y += info_h; // NO GAP.

        // Student + Instructions cards: side by side, 45 mm tall
        // We will separate them with a strict vertical line, so no card_gap.
        let cards_h  = 46.0f32;

        // Student panel: 60% of printable width area
        let student_w = content_w * 0.60;
        // Instructions panel: 40% of printable width area
        let instr_x = margin + student_w;
        let instr_w = content_w * 0.40;

        let student_panel      = Region::new(margin, y, student_w, cards_h, 0.0, 0.0);
        let instructions_panel = Region::new(instr_x, y, instr_w,  cards_h, 0.0, 0.0);
        y += cards_h; // NO GAP.

        // Answer grid: fills exactly the space between y and footer
        let answer_h = (footer_y - y).max(60.0);
        let answer_grid = Region::new(margin, y, content_w, answer_h, 0.0, 0.0);

        // ── Bubble metrics (inside answer_grid) ───────────────────────────

        let strip_h       = 7.0f32;  // themed section header strip inside the grid
        let label_row_h   = 6.5f32;  // "A  B  C  D" option-letter row 
        let grid_pad_top  = 3.5f32;  
        let grid_pad_bot  = 4.0f32;
        let bubble_r      = 1.85f32;

        let available_for_rows = answer_h
            - strip_h
            - label_row_h
            - grid_pad_top
            - grid_pad_bot;

        let v_pitch = if rows_per_col > 0 {
            (available_for_rows / rows_per_col as f32)
                .min(9.5)
                .max(4.5)
        } else {
            6.5
        };

        // Horizontal pitch: divide column inner width evenly across options
        let col_inner_w  = content_w / 4.0;
        let label_zone_w = 7.0f32;
        let bubble_zone_w = col_inner_w - label_zone_w;
        let h_pitch = bubble_zone_w / num_options as f32;

        let grid_content_top = y + strip_h + label_row_h + grid_pad_top;

        let footer       = Region::new(margin, footer_y,   content_w, footer_h,   SP_2, SP_1);

        Self {
            page_w, page_h, margin, content_w,
            top_banner_y,
            header, subject_banner, exam_info_bar,
            student_panel, instructions_panel,
            answer_grid, footer,
            v_pitch, rows_per_col, num_options, h_pitch, bubble_r,
            grid_content_top,
        }
    }
}
