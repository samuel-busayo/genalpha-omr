/// GenAlpha OMR Sheet PDF Renderer
///
/// Renders a fully-branded, data-rich OMR answer sheet matching the GenAlpha design spec.
/// All colored elements use the school's theme_primary color (from tenants table).
/// Coordinate system: printpdf uses bottom-left origin (0,0). We convert from top-left.
///
/// Layout (A4 = 210Ãƒâ€”297mm):
///   0Ã¢â‚¬â€œ5mm     : Top margin / registration corner
///   5Ã¢â‚¬â€œ8mm     : "DO NOT FOLD OR STAPLE" banner
///   8Ã¢â‚¬â€œ42mm    : Header (logo | school name + session | QR + labels)
///   42Ã¢â‚¬â€œ52mm   : Subject banner (colored)
///   52Ã¢â‚¬â€œ68mm   : Exam info row
///   68Ã¢â‚¬â€œ130mm  : Section A (Student Info LEFT | Instructions RIGHT)
///   130Ã¢â‚¬â€œ255mm : Section B (Answer bubbles, 4-column grid)
///   255Ã¢â‚¬â€œ278mm : For Official Use Only
///   278Ã¢â‚¬â€œ297mm : Footer

use std::io::BufWriter;

use printpdf::{
    path::{PaintMode, WindingOrder},
    utils::{calculate_points_for_circle, calculate_points_for_rect},
    BuiltinFont, Color, Mm, PdfDocument, Point, Polygon, Pt, Rgb,
};

use crate::features::omr_generation::geometry::{
    BubbleNode, LayoutManifest, OmrSheetContext, StudentSheetData,
};

use qrcode::QrCode;
use qrcode::Color as QrColor;

// Ã¢â€â‚¬Ã¢â€â‚¬ Color helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

pub fn hex_to_rgb(hex: &str) -> Rgb {
    let hex = hex.trim_start_matches('#');
    let r = u8::from_str_radix(&hex[0..2], 16).unwrap_or(0);
    let g = u8::from_str_radix(&hex[2..4], 16).unwrap_or(0);
    let b = u8::from_str_radix(&hex[4..6], 16).unwrap_or(0);
    Rgb::new(r as f32 / 255.0, g as f32 / 255.0, b as f32 / 255.0, None)
}

/// mm to points (1 mm = 2.8346 pt)
#[inline]
pub fn mm_to_pt(mm: f32) -> Pt {
    Pt(mm * 2.8346)
}

/// Flip Y coordinate: convert top-left Y to printpdf bottom-left Y
#[inline]
pub fn flip_y(y_from_top_mm: f32, page_h_mm: f32) -> Mm {
    Mm(page_h_mm - y_from_top_mm)
}

/// Duration minutes Ã¢â€ â€™ human readable string
pub fn duration_label(mins: i32) -> String {
    if mins % 60 == 0 {
        let h = mins / 60;
        if h == 1 { "1 HOUR".to_string() } else { format!("{} HOURS", h) }
    } else if mins > 60 {
        format!("{} HRS {} MIN", mins / 60, mins % 60)
    } else {
        format!("{} MINS", mins)
    }
}

// Ã¢â€â‚¬Ã¢â€â‚¬ Drawing helpers Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

pub struct DrawCtx<'a> {
    pub layer: &'a printpdf::PdfLayerReference,
    pub page_h: f32, // mm
    pub theme: Rgb,
    pub theme_secondary: Rgb,
    pub black: Rgb,
    pub white: Rgb,
    pub grey: Rgb,
    pub light_grey: Rgb,
}

impl<'a> DrawCtx<'a> {
    pub fn filled_rect(&self, x_mm: f32, y_top_mm: f32, w_mm: f32, h_mm: f32, color: &Rgb) {
        let cx = mm_to_pt(x_mm + w_mm / 2.0);
        let cy = mm_to_pt(self.page_h - y_top_mm - h_mm / 2.0);
        self.layer.set_fill_color(Color::Rgb(color.clone()));
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(0.0);
        let ring = calculate_points_for_rect(
            mm_to_pt(w_mm),
            mm_to_pt(h_mm),
            cx,
            cy,
        );
        self.layer.add_polygon(Polygon {
            rings: vec![ring],
            mode: PaintMode::Fill,
            winding_order: WindingOrder::NonZero,
        });
    }

    pub fn stroke_rect(&self, x_mm: f32, y_top_mm: f32, w_mm: f32, h_mm: f32, color: &Rgb, thickness: f64) {
        let cx = mm_to_pt(x_mm + w_mm / 2.0);
        let cy = mm_to_pt(self.page_h - y_top_mm - h_mm / 2.0);
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(thickness as f32);
        let ring = calculate_points_for_rect(
            mm_to_pt(w_mm),
            mm_to_pt(h_mm),
            cx,
            cy,
        );
        self.layer.add_polygon(Polygon {
            rings: vec![ring],
            mode: PaintMode::Stroke,
            winding_order: WindingOrder::NonZero,
        });
    }

    pub fn text(
        &self,
        txt: &str,
        size: f64,
        x_mm: f32,
        y_top_mm: f32,
        font: &printpdf::IndirectFontRef,
        color: &Rgb,
    ) {
        // Force all non-white text on the sheet to use the school's primary theme color
        let final_color = if color.r > 0.99 && color.g > 0.99 && color.b > 0.99 {
            color.clone()
        } else {
            self.theme.clone()
        };

        self.layer.set_fill_color(Color::Rgb(final_color));
        self.layer.use_text(
            txt,
            size as f32,
            Mm(x_mm),
            flip_y(y_top_mm, self.page_h),
            font,
        );
    }

    /// Draw a horizontal line
    pub fn hline(&self, x1_mm: f32, x2_mm: f32, y_top_mm: f32, color: &Rgb, thickness: f64) {
        let y = self.page_h - y_top_mm;
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(thickness as f32);
        self.layer.add_polygon(Polygon {
            rings: vec![vec![
                (Point { x: mm_to_pt(x1_mm), y: mm_to_pt(y) }, false),
                (Point { x: mm_to_pt(x2_mm), y: mm_to_pt(y) }, false),
            ]],
            mode: PaintMode::Stroke,
            winding_order: WindingOrder::NonZero,
        });
    }

    /// Draw a vertical line
    pub fn vline(&self, x_mm: f32, y1_top_mm: f32, y2_top_mm: f32, color: &Rgb, thickness: f64) {
        let x = x_mm;
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(thickness as f32);
        self.layer.add_polygon(Polygon {
            rings: vec![vec![
                (Point { x: mm_to_pt(x), y: mm_to_pt(self.page_h - y1_top_mm) }, false),
                (Point { x: mm_to_pt(x), y: mm_to_pt(self.page_h - y2_top_mm) }, false),
            ]],
            mode: PaintMode::Stroke,
            winding_order: WindingOrder::NonZero,
        });
    }

    /// Character input boxes (like the OMR ID boxes)
    pub fn char_boxes(&self, x_mm: f32, y_top_mm: f32, chars: &str, box_w: f32, box_h: f32, font: &printpdf::IndirectFontRef) {
        for (i, ch) in chars.chars().enumerate() {
            let bx = x_mm + i as f32 * (box_w + 0.5);
            self.stroke_rect(bx, y_top_mm, box_w, box_h, &self.black, 0.4);
            if ch != ' ' {
                self.text(&ch.to_string(), 7.5, bx + 1.2, y_top_mm + 1.0, font, &self.black);
            }
        }
    }

    /// Empty character boxes (n boxes with no pre-filled chars)
    pub fn empty_boxes(&self, x_mm: f32, y_top_mm: f32, n: usize, box_w: f32, box_h: f32) {
        for i in 0..n {
            let bx = x_mm + i as f32 * (box_w + 0.5);
            self.stroke_rect(bx, y_top_mm, box_w, box_h, &self.black, 0.4);
        }
    }

    pub fn circle_outline(&self, cx_mm: f32, cy_top_mm: f32, r_mm: f32) {
        let cx = mm_to_pt(cx_mm);
        let cy = mm_to_pt(self.page_h - cy_top_mm);
        let ring = calculate_points_for_circle(mm_to_pt(r_mm), cx, cy);
        self.layer.set_fill_color(Color::Rgb(self.white.clone()));
        self.layer.set_outline_color(Color::Rgb(self.black.clone()));
        self.layer.set_outline_thickness(0.5);
        self.layer.add_polygon(Polygon {
            rings: vec![ring],
            mode: PaintMode::FillStroke,
            winding_order: WindingOrder::NonZero,
        });
    }

    pub fn filled_circle(&self, cx_mm: f32, cy_top_mm: f32, r_mm: f32, color: &Rgb) {
        let cx = mm_to_pt(cx_mm);
        let cy = mm_to_pt(self.page_h - cy_top_mm);
        let ring = calculate_points_for_circle(mm_to_pt(r_mm), cx, cy);
        self.layer.set_fill_color(Color::Rgb(color.clone()));
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(0.0);
        self.layer.add_polygon(Polygon {
            rings: vec![ring],
            mode: PaintMode::Fill,
            winding_order: WindingOrder::NonZero,
        });
    }

    pub fn line(&self, x1_mm: f32, y1_top_mm: f32, x2_mm: f32, y2_top_mm: f32, color: &Rgb, thickness: f64) {
        self.layer.set_outline_color(Color::Rgb(color.clone()));
        self.layer.set_outline_thickness(thickness as f32);
        self.layer.add_polygon(Polygon {
            rings: vec![vec![
                (Point { x: mm_to_pt(x1_mm), y: mm_to_pt(self.page_h - y1_top_mm) }, false),
                (Point { x: mm_to_pt(x2_mm), y: mm_to_pt(self.page_h - y2_top_mm) }, false),
            ]],
            mode: PaintMode::Stroke,
            winding_order: WindingOrder::NonZero,
        });
    }

    pub fn qr_code(&self, x_mm: f32, y_top_mm: f32, size_mm: f32, payload: &crate::features::omr_generation::qr::QrPayload) {
        let json_payload = match serde_json::to_string(payload) {
            Ok(json) => json,
            Err(_) => return,
        };

        let code = match QrCode::new(json_payload.as_bytes()) {
            Ok(c) => c,
            Err(_) => return,
        };

        let width = code.width();
        let module_size = size_mm / width as f32;

        for x in 0..width {
            for y in 0..width {
                if code[(x, y)] == QrColor::Dark {
                    let mx = x_mm + x as f32 * module_size;
                    let my = y_top_mm + y as f32 * module_size;
                    self.filled_rect(mx, my, module_size, module_size, &self.black);
                }
            }
        }
    }
}


// â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”
// Main entry point 
// â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”

use crate::features::omr_generation::layout_engine::{
    LayoutTree, Region,
    FONT_XL, FONT_L, FONT_M, FONT_BODY, FONT_CAP, FONT_SM, FONT_XS,
    SP_1, SP_2, approx_text_width,
};

pub fn render_omr_sheet(ctx: &OmrSheetContext) -> Result<Vec<u8>, String> {
    let layout = LayoutTree::compute(ctx.question_count, &ctx.option_mode);

    let page_w = layout.page_w;
    let page_h = layout.page_h;

    let (doc, page1, layer1) = PdfDocument::new(
        &ctx.exam_title,
        Mm(page_w),
        Mm(page_h),
        "OMR Layer",
    );
    let layer = doc.get_page(page1).get_layer(layer1);

    render_omr_sheet_to_layer(&layer, &doc, ctx)?;

    let mut buf = Vec::new();
    {
        let mut writer = std::io::BufWriter::new(&mut buf);
        doc.save(&mut writer).map_err(|e| e.to_string())?;
    }
    Ok(buf)
}

pub fn render_omr_sheet_to_layer(
    layer: &printpdf::PdfLayerReference,
    doc: &printpdf::PdfDocumentReference,
    ctx: &OmrSheetContext,
) -> Result<(), String> {
    let layout = LayoutTree::compute(ctx.question_count, &ctx.option_mode);

    let page_w = layout.page_w;
    let page_h = layout.page_h;

    // Fonts
    let bold    = doc.add_builtin_font(BuiltinFont::HelveticaBold).map_err(|e| e.to_string())?;
    let regular = doc.add_builtin_font(BuiltinFont::Helvetica).map_err(|e| e.to_string())?;

    let theme_rgb  = hex_to_rgb(&ctx.theme_primary);
    let theme2_rgb = hex_to_rgb(&ctx.theme_secondary);
    let black      = Rgb::new(0.0, 0.0, 0.0, None);
    let white      = Rgb::new(1.0, 1.0, 1.0, None);
    let grey       = Rgb::new(0.45, 0.45, 0.45, None);
    let light_grey = Rgb::new(0.88, 0.88, 0.88, None);
    // Very light tint for warning boxes / cell fills
    let ultra_light = Rgb::new(0.96, 0.96, 0.96, None);

    let d = DrawCtx {
        layer,
        page_h,
        theme:           theme_rgb.clone(),
        theme_secondary: theme2_rgb,
        black:      black.clone(),
        white:      white.clone(),
        grey:       grey.clone(),
        light_grey: light_grey.clone(),
    };

    // â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”
    // Render all regions 
    // â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”â€”
    // â”€â”€ Watermark (subtle, non-disrupting text watermark) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
    let watermark_text = ctx.school_name.to_uppercase();
    let wm_font_size = 28.0f32;
    let wm_w = approx_text_width(&watermark_text, wm_font_size as f64, 0.65);
    let wm_x = (page_w / 2.0 - wm_w / 2.0).max(10.0);
    let wm_y = page_h / 2.0;
    let wm_color = Rgb::new(0.975, 0.975, 0.975, None);
    d.layer.set_fill_color(Color::Rgb(wm_color));
    d.layer.use_text(&watermark_text, wm_font_size, Mm(wm_x), flip_y(wm_y, page_h), &bold);

    let wm_sub = "SECURE OMR EXAMINATION SHEET";
    let wm_sub_w = approx_text_width(wm_sub, 11.0f64, 0.60);
    let wm_sub_x = (page_w / 2.0 - wm_sub_w / 2.0).max(10.0);
    d.layer.use_text(wm_sub, 11.0f32, Mm(wm_sub_x), flip_y(wm_y + 8.0, page_h), &regular);

    // ——— Boundary Line for printable area —————————————————————————————————————————————————————————————————————————————————————————
    let border_y_start = 9.0f32;
    let border_y_end = layout.footer.bottom();
    d.stroke_rect(layout.margin, border_y_start, layout.content_w, border_y_end - border_y_start, &d.theme, 0.4);

    render_registration_marks(&d, page_w, page_h);
    render_timing_marks(&d, page_w, page_h);
    render_top_banner(&d, page_w, page_h, &layout, &bold);
    render_header(&d, &layout, ctx, &bold, &regular);
    render_subject_banner(&d, &layout, ctx, &bold);
    render_exam_info_bar(&d, &layout, ctx, &bold, &regular, &ultra_light);
    render_student_panel(&d, &layout, ctx, &bold, &regular, &grey, &ultra_light);
    render_instructions_panel(&d, &layout, ctx, &bold, &regular);
    render_answer_grid(&d, &layout, ctx, &bold, &regular);
    render_footer(&d, &layout, ctx, &bold, &regular);

    Ok(())
}

// ————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————
// Section renderers
// ————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————————

/// Solid 5×5 mm black squares at all four page corners (scanner fiducials)
fn render_registration_marks(d: &DrawCtx, page_w: f32, page_h: f32) {
    let s = 5.0f32; // square size
    let m = 3.0f32; // margin from edge
    for (x, y) in &[
        (m,                    m),
        (page_w - m - s,       m),
        (m,                    page_h - m - s),
        (page_w - m - s,       page_h - m - s),
    ] {
        d.filled_rect(*x, *y, s, s, &d.black);
    }
}

/// Alternating black rectangles along the left and right margins — 
/// timing marks used by the scanner for row-alignment.
fn render_timing_marks(d: &DrawCtx, page_w: f32, page_h: f32) {
    let lx       = 0.5f32;
    let rx       = page_w - 3.5f32;
    let y_start  = 62.0f32;
    let y_end    = 244.0f32;
    let tick_h   = 3.5f32;
    let tick_gap = 5.0f32;
    let tick_w   = 3.0f32;
    let mut y = y_start;
    while y < y_end {
        d.filled_rect(lx, y, tick_w, tick_h, &d.black);
        d.filled_rect(rx, y, tick_w, tick_h, &d.black);
        y += tick_h + tick_gap;
    }
}

/// Centred "DO NOT FOLD OR STAPLE" warning strip above all content
fn render_top_banner(
    d: &DrawCtx,
    page_w: f32,
    page_h: f32,
    layout: &LayoutTree,
    bold: &printpdf::IndirectFontRef,
) {
    let text   = "DO NOT FOLD OR STAPLE THIS SHEET";
    let font_s = FONT_SM as f32;
    let tw     = approx_text_width(text, FONT_SM, 0.62);
    let tx     = (page_w / 2.0 - tw / 2.0).max(10.0);
    d.text(text, FONT_SM, tx, layout.top_banner_y, bold, &d.theme);
}

fn draw_school_logo(
    d: &DrawCtx,
    logo_url: Option<&str>,
    logo_x: f32,
    logo_y: f32,
    max_w: f32,
    max_h: f32,
) -> Option<()> {
    let logo_url = logo_url?;
    
    // Resolve upload directory relative to root
    let current_dir = std::env::current_dir().unwrap_or_default();
    let relative_path = logo_url.trim_start_matches('/');
    
    let full_path = if current_dir.ends_with("backend") {
        format!("../frontend/public/{}", relative_path)
    } else {
        format!("frontend/public/{}", relative_path)
    };

    if !std::path::Path::new(&full_path).exists() {
        return None;
    }

    // Decode using the local image crate (version 0.25)
    let raw_img = image::ImageReader::open(&full_path).ok()?.decode().ok()?;
    
    use image::GenericImageView;
    let (img_w_px, img_h_px) = raw_img.dimensions();

    // At 300 DPI, 1 pixel is 25.4/300 mm = 0.08467 mm
    let img_w_mm = img_w_px as f32 * 0.08467;
    let img_h_mm = img_h_px as f32 * 0.08467;

    let scale = (max_w / img_w_mm).min(max_h / img_h_mm);
    let final_w = img_w_mm * scale;
    let final_h = img_h_mm * scale;

    let offset_x = (max_w - final_w) / 2.0;
    let offset_y = (max_h - final_h) / 2.0;

    let draw_x = logo_x + offset_x;
    let draw_y = logo_y + offset_y;
    let img_bottom_y = draw_y + final_h;
    let printpdf_y = flip_y(img_bottom_y, d.page_h);

    // Extract color and alpha channels to support transparency without black background
    let has_alpha = raw_img.color().has_alpha();
    let mut rgb_data = Vec::new();
    let mut alpha_data = Vec::new();

    if has_alpha {
        let rgba_img = raw_img.to_rgba8();
        rgb_data.reserve((img_w_px * img_h_px * 3) as usize);
        alpha_data.reserve((img_w_px * img_h_px) as usize);
        for pixel in rgba_img.pixels() {
            let r = pixel[0];
            let g = pixel[1];
            let b = pixel[2];
            let a = pixel[3];
            
            // Clean up transparency and strip any outer glow/shadow completely (alpha < 220)
            if a < 220 {
                rgb_data.push(255);
                rgb_data.push(255);
                rgb_data.push(255);
                alpha_data.push(0);
            } else {
                rgb_data.push(r);
                rgb_data.push(g);
                rgb_data.push(b);
                alpha_data.push(a as i64);
            }
        }
    } else {
        rgb_data = raw_img.to_rgb8().into_raw();
    }

    let smask = if has_alpha {
        Some(printpdf::xobject::SMask {
            width: img_w_px as i64,
            height: img_h_px as i64,
            interpolate: false,
            bits_per_component: 8,
            matte: alpha_data,
        })
    } else {
        None
    };

    // Manually construct ImageXObject to bypass version mismatch and printpdf feature restrictions
    let xobject = printpdf::xobject::ImageXObject {
        width: printpdf::Px(img_w_px as usize),
        height: printpdf::Px(img_h_px as usize),
        color_space: printpdf::ColorSpace::Rgb,
        bits_per_component: printpdf::ColorBits::Bit8,
        interpolate: true,
        image_data: rgb_data,
        image_filter: None,
        smask,
        clipping_bbox: None,
    };

    let pdf_image = printpdf::Image::from(xobject);

    pdf_image.add_to_layer(
        d.layer.clone(),
        printpdf::ImageTransform {
            translate_x: Some(Mm(draw_x)),
            translate_y: Some(printpdf_y),
            scale_x: Some(scale as f32),
            scale_y: Some(scale as f32),
            dpi: Some(300.0),
            ..Default::default()
        },
    );

    Some(())
}

fn render_header(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
) {
    let h = &layout.header;

    // Draw strict outer boundary for the header region
    d.stroke_rect(h.x, h.y, h.w, h.h, &d.theme, 1.0); // Theme border for main regions

    // Merge GenAlpha OMR & School Data into left 70%, QR + metadata into right 30%
    let school_w = 0.70 * layout.content_w;
    let meta_w   = 0.30 * layout.content_w;

    let school_x = h.x;
    let meta_x   = h.x + school_w;

    // Strict vertical separator dividing 70% and 30% areas
    d.vline(meta_x, h.y, h.bottom(), &d.theme, 1.0);

    // ── Left: School Data Area (70% width) ──
    let cx = school_x + school_w / 2.0;
    
    // To mimic the reference, we can have a subtle background for the logo/school area
    d.filled_rect(school_x + 0.5, h.y + 0.5, school_w - 1.0, h.h - 1.0, &d.white);

    // We can draw an inner table for Logo and Text (Logo left, text right)
    let logo_w = 28.0;
    let logo_x = school_x + 2.0;
    let text_cx = logo_x + logo_w + (school_w - logo_w - 4.0) / 2.0;

        let logo_y = h.y + 4.0;
    let logo_h_box = 24.0;

    // Draw school logo or fallback to placeholder text
    let has_logo = draw_school_logo(d, ctx.logo_url.as_deref(), logo_x, logo_y, logo_w, logo_h_box).is_some();
    if !has_logo {
        d.text("LOGO", FONT_BODY, logo_x + logo_w/2.0 - 5.0, logo_y + 12.0, bold, &d.theme);
    }

    // Draw school logo boundary box on top in school theme color to prevent image bounding box overlap
    d.stroke_rect(logo_x, logo_y, logo_w, logo_h_box, &d.theme, 0.5);

    // School Name (XL bold)
    let school = ctx.school_name.to_uppercase();
    let school_tw = approx_text_width(&school, FONT_XL, 0.68);
    let school_tx = (text_cx - school_tw / 2.0).max(logo_x + logo_w + 2.0);
    d.text(&school, FONT_XL, school_tx, h.y + 9.0, bold, &d.black);

    // School Address (FONT_XS)
    let address = ctx.school_address.as_deref().unwrap_or("School Address not configured");
    let addr_tw = approx_text_width(address, FONT_XS, 0.55);
    let addr_tx = (text_cx - addr_tw / 2.0).max(logo_x + logo_w + 2.0);
    d.text(address, FONT_XS, addr_tx, h.y + 14.5, regular, &d.grey);

    // School Phone / Email (FONT_XS)
    let contact_info = format!(
        "Phone: {}   |   Email: {}",
        ctx.school_phone.as_deref().unwrap_or("—"),
        ctx.school_email.as_deref().unwrap_or("—")
    );
    let info_tw = approx_text_width(&contact_info, FONT_XS, 0.55);
    let info_tx = (text_cx - info_tw / 2.0).max(logo_x + logo_w + 2.0);
    d.text(&contact_info, FONT_XS, info_tx, h.y + 19.5, regular, &d.grey);

    // Session Banner inside the header
    let session_term = format!(
        "{} ACADEMIC SESSION   •   {}",
        ctx.session_name,
        ctx.term.as_deref().unwrap_or("").to_uppercase()
    );
    let sess_tw = approx_text_width(&session_term, FONT_BODY, 0.62);
    let sess_tx = (text_cx - sess_tw / 2.0).max(logo_x + logo_w + 2.0);
    
    // Draw a theme-colored pill/bar for the session term
    d.filled_rect(logo_x + logo_w + 4.0, h.y + 23.0, school_w - logo_w - 8.0, 7.0, &d.theme);
    d.text(&session_term, FONT_BODY, sess_tx, h.y + 28.0, bold, &d.white);


    // ── Right: Metadata & Scan Area (30% width) ──
    // Divide into top (QR) and bottom (Barcode + ID)
    let qr_h = 24.0;
    d.hline(meta_x, h.right(), h.y + qr_h, &d.light_grey, 0.5);

    // QR code centered in the top cell
    let qr_size = 20.0f32;
    let qr_x = meta_x + (meta_w - qr_size) / 2.0;
    let qr_y = h.y + 2.0;
    d.qr_code(qr_x, qr_y, qr_size, &ctx.qr_payload);

    // Barcode and IDs in bottom cell
    let barcode_x = meta_x + 4.0;
    let barcode_y = h.y + qr_h + 1.0;
    let barcode_w = meta_w - 8.0;
    let barcode_h = 5.0;
    draw_faux_barcode(d, barcode_x, barcode_y, barcode_w, barcode_h);

    // Split bottom area into Package ID and Exam ID
    let id_y = h.y + qr_h + 6.0;
    d.vline(meta_x + meta_w/2.0, id_y, h.bottom(), &d.light_grey, 0.5);

    let pkg_id = format!("PKG-{}-{:03}", &ctx.session_name.replace('/', ""), ctx.package_version);
    let exam_id_short = &ctx.exam_id[..12.min(ctx.exam_id.len())];

    d.text("PACKAGE ID", FONT_XS, meta_x + 2.0, id_y + 3.0, bold, &d.theme);
    d.text(&pkg_id, FONT_XS, meta_x + 2.0, id_y + 6.0, regular, &d.black);

    let exam_x = meta_x + meta_w/2.0 + 2.0;
    d.text("EXAM ID", FONT_XS, exam_x, id_y + 3.0, bold, &d.theme);
    d.text(exam_id_short, FONT_XS, exam_x, id_y + 6.0, regular, &d.black);
}

fn draw_faux_barcode(d: &DrawCtx, x: f32, y: f32, w: f32, h: f32) {
    let pattern = [1.0, 0.4, 0.8, 1.2, 0.4, 0.4, 1.6, 0.8, 0.4, 1.2, 0.8, 0.4, 1.0];
    let mut curr_x = x;
    let mut idx = 0;
    while curr_x < x + w - 1.0 {
        let line_w = pattern[idx % pattern.len()] * 0.7;
        if idx % 2 == 0 {
            d.filled_rect(curr_x, y, line_w, h, &d.black);
        }
        curr_x += line_w + 0.4;
        idx += 1;
    }
}

/// Full-width themed subject banner
fn render_subject_banner(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
) {
    let b = &layout.subject_banner;

    // Background fill
    d.filled_rect(b.x, b.y, b.w, b.h, &d.theme);

    // Subject name — horizontally and vertically centred
    let subject = ctx.exam_title.to_uppercase();
    let tw      = approx_text_width(&subject, FONT_L, 0.68);
    let tx      = (b.center_x() - tw / 2.0).max(b.inner_x());
    let ty      = b.y + (b.h / 2.0) + 2.0; // empirical vertical centre for Helvetica
    d.text(&subject, FONT_L, tx, ty, bold, &d.white);

    
}

/// Exam metadata info bar — six equal cells
fn render_exam_info_bar(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
    ultra_light: &Rgb,
) {
    let b = &layout.exam_info_bar;

    // Outer border
    d.filled_rect(b.x, b.y, b.w, b.h, ultra_light);
    d.stroke_rect(b.x, b.y, b.w, b.h, &d.theme, 0.4);

    // Six equal cells
    let cell_w = b.w / 6.0;
    let labels = ["Date", "Time Allowed", "Questions", "Total Marks", "Type", "Options"];

    let total_marks = ctx.question_count as f64 * ctx.score_per_question;
    let dur_str = ctx.duration_mins
        .map(duration_label)
        .unwrap_or_else(|| "—".to_string());
    let opts_str = if ctx.option_mode.to_uppercase().contains('E') { "A  B  C  D  E" } else { "A  B  C  D" };
    let values: [String; 6] = [
        ctx.exam_date.as_deref().unwrap_or("__ / __ / ____").to_string(),
        dur_str,
        ctx.question_count.to_string(),
        format!("{:.0}", total_marks),
        "MCQ".to_string(),
        opts_str.to_string(),
    ];

    for i in 0..6 {
        let cell_x = b.x + i as f32 * cell_w;

        // Cell divider (not before first)
        if i > 0 {
            d.vline(cell_x, b.y, b.bottom(), &d.light_grey, 0.4);
        }

        // Label centred at top of cell
        let lbl      = labels[i];
        let lbl_tw   = approx_text_width(lbl, FONT_XS, 0.55);
        let lbl_x    = (cell_x + cell_w / 2.0 - lbl_tw / 2.0).max(cell_x + 1.0);
        d.text(lbl, FONT_XS, lbl_x, b.y + 4.5, regular, &d.grey);

        // Thin divider between label and value
        d.hline(cell_x + 1.0, cell_x + cell_w - 1.0, b.y + 7.0, &d.light_grey, 0.3);

        // Value centred in lower half of cell
        let val     = &values[i];
        let val_tw  = approx_text_width(val, FONT_BODY, 0.60);
        let val_x   = (cell_x + cell_w / 2.0 - val_tw / 2.0).max(cell_x + 1.0);
        d.text(val, FONT_BODY, val_x, b.y + 12.0, bold, &d.black);
    }
}

fn render_student_panel(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
    grey: &Rgb,
    ultra_light: &Rgb,
) {
    let p = &layout.student_panel;

    // Card background + border
    d.filled_rect(p.x, p.y, p.w, p.h, ultra_light);
    d.stroke_rect(p.x, p.y, p.w, p.h, &d.theme, 0.5);

    // Section header strip
    let strip_h = 6.5f32;
    d.filled_rect(p.x, p.y, p.w, strip_h, &d.theme);
    d.text("A.  STUDENT INFORMATION", FONT_CAP, p.inner_x() + 3.0, p.y + 4.5, bold, &d.white);

    // Table parameters
    let table_y = p.y + strip_h;
    let table_h = 33.0f32;
    let row_h = table_h / 5.0; // 6.6 mm
    let col_w = 32.0f32; // Width of label column

    // Draw vertical divider between label and value columns
    d.vline(p.x + col_w, table_y, table_y + table_h, &d.light_grey, 0.5);

    // Draw horizontal dividers between rows
    for i in 1..5 {
        let ly = table_y + i as f32 * row_h;
        d.hline(p.x, p.x + p.w, ly, &d.light_grey, 0.5);
    }

    // Get student details values
    let (name_val, id_val, class_val, gender_val, seat_val) = match &ctx.student {
        Some(s) => {
            let arm = s.arm.as_deref().unwrap_or("");
            let class_str = if arm.is_empty() || arm == "N/A" {
                ctx.class_name.clone()
            } else {
                format!("{} ({})", ctx.class_name, arm)
            };
            (
                s.full_name.to_uppercase(),
                s.omr_id.to_uppercase(),
                class_str.to_uppercase(),
                s.gender.as_deref().unwrap_or("N/A").to_uppercase(),
                format!("{:04}", s.seat_number),
            )
        }
        None => (
            "......................................................................".to_string(),
            "..................................................".to_string(),
            "..................................................".to_string(),
            "..................................................".to_string(),
            "..................................................".to_string(),
        )
    };

    let fields = [
        ("CANDIDATE NAME", name_val, true),
        ("CANDIDATE ID", id_val, false),
        ("CLASS / ARM", class_val, false),
        ("GENDER", gender_val, false),
        ("SEAT NUMBER", seat_val, false),
    ];

    let has_student = ctx.student.is_some();

    for (i, &(label, ref value, is_name)) in fields.iter().enumerate() {
        let row_top = table_y + i as f32 * row_h;
        let text_y = row_top + 4.4; // vertically centers font size 7.5 within 6.6mm row

        // Draw label (bold black)
        d.text(label, FONT_BODY, p.x + 3.0, text_y, bold, &d.black);

        // Draw value
        if has_student {
            if is_name {
                // Name is colored with primary theme color (similar to myportal NAME)
                d.text(value, FONT_BODY, p.x + col_w + 3.0, text_y, bold, &d.theme);
            } else {
                d.text(value, FONT_BODY, p.x + col_w + 3.0, text_y, bold, &d.black);
            }
        } else {
            // Preview/Generic mode shows dotted lines in light grey regular font
            d.text(value, FONT_BODY, p.x + col_w + 3.0, text_y, regular, grey);
        }
    }

    // Validation note at bottom of card
    let note_y = table_y + table_h + 4.0;
    d.text(
        "Verify all details are correct. Report discrepancies to the invigilator before you begin.",
        FONT_XS, p.x + 3.0, note_y, regular, grey,
    );
}


/// Exam instructions card Ã¢â‚¬â€ numbered checklist + warning
fn render_instructions_panel(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
) {
    let p = &layout.instructions_panel;

    // Card background + border
    let instr_bg = Rgb::new(0.97, 0.97, 0.97, None);
    d.filled_rect(p.x, p.y, p.w, p.h, &instr_bg);
    d.stroke_rect(p.x, p.y, p.w, p.h, &d.theme, 0.5);

    // Section header strip
    let strip_h = 6.5f32;
    d.filled_rect(p.x, p.y, p.w, strip_h, &d.theme);
    d.text("INSTRUCTIONS", FONT_CAP, p.inner_x() + 3.0, p.y + 4.5, bold, &d.white);

    let cx = p.inner_x() + 3.0;
    let mut cy = p.y + strip_h + 3.0;
    let line_h = 3.2f32;

    let items: &[&str] = &[
        "Use a BLUE or BLACK ball-point pen only.",
        "Shade ONE circle only per question.",
        "Shade the circle for your chosen answer fully.",
        "Erase any mistake cleanly with a rubber.",
        "Do NOT tick, cross, or half-shade circles.",
        "Do NOT use correction fluid (Tipp-Ex etc.).",
        "Do NOT fold, tear, or crumple this sheet.",
    ];

    for (i, item) in items.iter().enumerate() {
        // Numbered bullet in theme color
        let num = format!("{}.", i + 1);
        d.text(&num, FONT_SM, cx, cy, bold, &d.theme);
        // Item text
        d.text(item, FONT_SM, cx + 4.5, cy, regular, &d.black);
        cy += line_h;
    }

    // ── Shading Guide mini-card on the right side ──
    let guide_x = p.x + 48.0;
    let guide_w = 26.0;
    let guide_y = p.y + 9.5;
    let guide_h = 21.0;

    // Outer boundary for the guide
    d.stroke_rect(guide_x, guide_y, guide_w, guide_h, &d.theme, 0.4);

    // Title banner
    d.filled_rect(guide_x, guide_y, guide_w, 3.5, &d.theme);
    let title_text = "SHADING GUIDE";
    let tw = approx_text_width(title_text, FONT_XS, 0.60);
    let tx = guide_x + (guide_w - tw) / 2.0;
    d.text(title_text, FONT_XS, tx, guide_y + 2.5, bold, &d.white);

    // Correct shading row
    d.text("Correct:", FONT_XS, guide_x + 2.0, guide_y + 7.5, regular, &d.theme);
    let correct_cx = guide_x + guide_w - 5.0;
    let correct_cy = guide_y + 7.0;
    d.filled_circle(correct_cx, correct_cy, 1.6, &d.theme);

    // Separator line
    d.hline(guide_x, guide_x + guide_w, guide_y + 11.0, &d.theme, 0.3);

    // Incorrect shading row
    d.text("Incorrect:", FONT_XS, guide_x + 2.0, guide_y + 14.5, regular, &d.theme);
    
    // Bubble 1 (tick)
    let b1_cx = guide_x + 5.0;
    let b1_cy = guide_y + 17.5;
    d.circle_outline(b1_cx, b1_cy, 1.6);
    d.line(b1_cx - 0.8, b1_cy + 0.2, b1_cx - 0.2, b1_cy - 0.6, &d.theme, 0.5);
    d.line(b1_cx - 0.2, b1_cy - 0.6, b1_cx + 0.8, b1_cy + 0.6, &d.theme, 0.5);

    // Bubble 2 (cross)
    let b2_cx = guide_x + 12.0;
    let b2_cy = guide_y + 17.5;
    d.circle_outline(b2_cx, b2_cy, 1.6);
    d.line(b2_cx - 0.6, b2_cy - 0.6, b2_cx + 0.6, b2_cy + 0.6, &d.theme, 0.5);
    d.line(b2_cx - 0.6, b2_cy + 0.6, b2_cx + 0.6, b2_cy - 0.6, &d.theme, 0.5);

    // Bubble 3 (half-shade)
    let b3_cx = guide_x + 19.0;
    let b3_cy = guide_y + 17.5;
    d.filled_rect(b3_cx - 1.6, b3_cy - 1.6, 1.6, 3.2, &d.theme);
    d.circle_outline(b3_cx, b3_cy, 1.6);

    // Warning box at bottom of card
    let warn_h = 10.5f32;
    let warn_y = p.bottom() - warn_h - 2.0;
    let warn_bg = Rgb::new(
        d.theme.r * 0.18 + 0.82,
        d.theme.g * 0.18 + 0.82,
        d.theme.b * 0.18 + 0.82,
        None,
    );
    d.filled_rect(p.x + 1.0, warn_y, p.w - 2.0, warn_h, &warn_bg);
    d.stroke_rect(p.x + 1.0, warn_y, p.w - 2.0, warn_h, &d.theme, 0.6);

    let t1 = "FAILURE TO FOLLOW INSTRUCTIONS";
    let t1_tw = approx_text_width(t1, FONT_XS, 0.60);
    let t1_x = (p.center_x() - t1_tw / 2.0).max(p.x + 3.0);
    d.text(t1, FONT_XS, t1_x, warn_y + 3.5, bold, &d.theme);

    let t2 = "MAY INVALIDATE YOUR ANSWER SHEET.";
    let t2_tw = approx_text_width(t2, FONT_XS, 0.60);
    let t2_x = (p.center_x() - t2_tw / 2.0).max(p.x + 3.0);
    d.text(t2, FONT_XS, t2_x, warn_y + 7.5, bold, &d.theme);
}

/// Answer bubble grid Ã¢â‚¬â€ four perfectly equal columns
fn render_answer_grid(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
) {
    let g = &layout.answer_grid;

    // Card border
    d.stroke_rect(g.x, g.y, g.w, g.h, &d.theme, 0.5);

    // Section header strip
    let strip_h = 7.0f32;
    d.filled_rect(g.x, g.y, g.w, strip_h, &d.theme);

    // Center-align the title
    let title = "B.  ANSWER SECTION";
    let title_tw = approx_text_width(title, FONT_CAP, 0.65);
    let title_x = (g.center_x() - title_tw / 2.0).max(g.x + 2.0);
    d.text(title, FONT_CAP, title_x, g.y + 5.0, bold, &d.white);

    let q_count     = ctx.question_count as usize;
    let rows        = layout.rows_per_col as usize;
    let num_opts    = layout.num_options as usize;
    let bubble_r    = layout.bubble_r;
    let col_w       = g.w / 4.0;
    let label_zone  = 7.0f32;  // width reserved for question numbers
    let option_zone = col_w - label_zone;
    let opt_col_w   = option_zone / num_opts as f32;

    let opts: &[&str] = if num_opts == 5 {
        &["A", "B", "C", "D", "E"]
    } else {
        &["A", "B", "C", "D"]
    };

    let y_start = g.y + strip_h;
    let header_row_h = 6.0f32;

    // Calculate dynamic row height including gaps between 5-question blocks
    let num_blocks = (rows + 4) / 5;
    let gap_y = 2.2f32; // gap size in mm
    let bottom_pad = 4.0f32;
    let available_for_table = g.h - strip_h - header_row_h - bottom_pad;
    let available_for_rows = available_for_table - num_blocks as f32 * gap_y;
    let row_h = (available_for_rows / rows as f32).min(9.5).max(4.2);

    for col in 0..4usize {
        let col_x = g.x + col as f32 * col_w;

        // Column shading: alternate faint fill
        let is_shaded = col % 2 == 1;
        let shade = Rgb::new(0.985, 0.985, 0.985, None);

        if is_shaded {
            d.filled_rect(col_x, y_start, col_w, header_row_h, &shade);
        }

        // Draw header row box (medium-bold boundary)
        d.stroke_rect(col_x, y_start, col_w, header_row_h, &d.theme, 0.8);
        // Header inner lines
        d.vline(col_x + label_zone, y_start, y_start + header_row_h, &d.light_grey, 0.4);
        for oi in 1..num_opts {
            let lx = col_x + label_zone + oi as f32 * opt_col_w;
            d.vline(lx, y_start, y_start + header_row_h, &d.light_grey, 0.3);
        }

        // Render header row text (Option letters A, B, C, D)
        let header_text_y = y_start + 4.1;
        for (oi, opt) in opts.iter().enumerate() {
            let cx = col_x + label_zone + oi as f32 * opt_col_w + opt_col_w / 2.0;
            let opt_tw = approx_text_width(opt, FONT_SM, 0.65);
            d.text(opt, FONT_SM, cx - opt_tw / 2.0, header_text_y, bold, &d.black);
        }

        // Draw each 5-question block
        for b in 0..num_blocks {
            let start_q = b * 5;
            let end_q = ((b + 1) * 5).min(rows);
            let block_rows = end_q - start_q;

            let block_top_y = y_start + header_row_h + gap_y + b as f32 * (5.0 * row_h + gap_y);
            let block_h = block_rows as f32 * row_h;
            let block_bot_y = block_top_y + block_h;

            if is_shaded {
                d.filled_rect(col_x, block_top_y, col_w, block_h, &shade);
            }

            // Draw block enclosure (medium-bold outline)
            d.stroke_rect(col_x, block_top_y, col_w, block_h, &d.theme, 0.8);

            // Block inner vertical lines
            d.vline(col_x + label_zone, block_top_y, block_bot_y, &d.light_grey, 0.4);
            for oi in 1..num_opts {
                let lx = col_x + label_zone + oi as f32 * opt_col_w;
                d.vline(lx, block_top_y, block_bot_y, &d.light_grey, 0.3);
            }

            // Block inner horizontal lines
            for r in 1..block_rows {
                let ly = block_top_y + r as f32 * row_h;
                d.hline(col_x, col_x + col_w, ly, &d.light_grey, 0.3);
            }

            // Render questions inside this block
            for r in 0..block_rows {
                let q_num = col * rows + start_q + r + 1;
                if q_num > q_count { break; }

                let row_top = block_top_y + r as f32 * row_h;
                let row_center_y = row_top + row_h / 2.0;
                let text_y = row_top + row_h / 2.0 + 0.9;

                // 1. Question Number
                let q_label = format!("{}", q_num);
                let q_tw = approx_text_width(&q_label, FONT_SM, 0.55);
                let q_cx = col_x + label_zone / 2.0;
                d.text(&q_label, FONT_SM, q_cx - q_tw / 2.0, text_y, regular, &d.grey);

                // 2. Bubbles
                for oi in 0..num_opts {
                    let bx = col_x + label_zone + oi as f32 * opt_col_w + opt_col_w / 2.0;
                    d.circle_outline(bx, row_center_y, bubble_r);
                }
            }
        }
    }
}

/// For Official Use Only Ã¢â‚¬â€ six equal cells in one row
/// Footer Ã¢â‚¬â€ security notice (left) | tracking (center) | branding (right)
fn render_footer(
    d: &DrawCtx,
    layout: &LayoutTree,
    ctx: &OmrSheetContext,
    bold: &printpdf::IndirectFontRef,
    regular: &printpdf::IndirectFontRef,
) {
    let f = &layout.footer;

    // Filled background with school theme color
    d.filled_rect(f.x, f.y, f.w, f.h, &d.theme);

    let mid_y = f.y + f.h / 2.0 + 1.5;

    // Left zone: security notice (white text)
    d.text(
        "This sheet is uniquely encoded and traceable.",
        FONT_XS, f.inner_x(), mid_y - 3.0, regular, &d.white,
    );
    d.text(
        "Tampering or duplication violates examination ethics.",
        FONT_XS, f.inner_x(), mid_y + 2.5, regular, &d.white,
    );

    // Centre zone: branded statement (white text)
    let brand_text = "SECURE  •  TRACEABLE  •  TRUSTED";
    let bt_tw      = approx_text_width(brand_text, FONT_SM, 0.55);
    let bt_x       = (f.center_x() - bt_tw / 2.0).max(f.inner_x());
    d.text(brand_text, FONT_SM, bt_x, mid_y, bold, &d.white);

    // Right zone: product credit (white text)
    let credit = "Powered by GenAlpha OMR";
    let cr_tw  = approx_text_width(credit, FONT_XS, 0.55);
    let cr_x   = (f.right() - f.pad_x - cr_tw).max(f.inner_x());
    d.text(credit, FONT_XS, cr_x, mid_y, regular, &d.white);
}

// Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
// Legacy stub (kept for backward compatibility)
// Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬

pub fn generate_omr_pdf(
    _manifest: &LayoutManifest,
    exam_title: &str,
    _student_name: &str,
    _qr_payload: &crate::features::omr_generation::qr::QrPayload,
) -> Result<Vec<u8>, String> {
    let (doc, _, _) = PdfDocument::new(exam_title, Mm(210.0), Mm(297.0), "L1");
    let mut buf = Vec::new();
    doc.save(&mut std::io::BufWriter::new(&mut buf)).map_err(|e| e.to_string())?;
    Ok(buf)
}
