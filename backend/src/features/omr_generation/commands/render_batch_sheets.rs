use axum::{
    extract::{Path, State},
    response::IntoResponse,
    body::Body,
    http::{header, StatusCode, Response},
};
use uuid::Uuid;
use printpdf::{PdfDocument, Mm};
use std::io::BufWriter;

use crate::{
    middleware::auth::AuthUser,
    error::AppError,
    features::omr_generation::{
        geometry::{
            BubbleNode, BoundingBox, LayoutManifest, PaperProfile, Point,
            OmrSheetContext, StudentSheetData,
        },
        pdf_renderer::{hex_to_rgb, render_omr_sheet_to_layer},
        qr::QrPayload,
    },
    state::AppState,
};

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(exam_id): Path<Uuid>,
) -> Result<Response<Body>, AppError> {
    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    // ── 1. Fetch tenant details ───────────────────────────────────────────
    let tenant = sqlx::query!(
        "SELECT name, theme_primary, theme_secondary, address, contact_email, contact_phone, logo_url FROM tenants WHERE id = $1",
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Tenant not found".into()))?;

    // ── 2. Fetch exam details ─────────────────────────────────────────────
    let exam = sqlx::query!(
        r#"
        SELECT
            e.id,
            e.title,
            e.question_count,
            e.option_mode,
            e.score_per_question::float8 AS "score_per_question!",
            e.package_version,
            e.term,
            e.exam_date,
            e.duration_mins,
            e.class_id,
            s.name AS session_name,
            cl.name AS class_name,
            su.name AS subject_name
        FROM exams e
        JOIN academic_sessions s  ON s.id = e.session_id
        JOIN classes            cl ON cl.id = e.class_id
        JOIN subjects           su ON su.id = e.subject_id
        WHERE e.id = $1 AND e.tenant_id = $2
        "#,
        exam_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Exam not found".into()))?;

    // ── 3. Fetch all active students in the class sorted alphabetically ──
    let students = sqlx::query!(
        r#"
        SELECT id, omr_id, full_name, gender, arm
        FROM students
        WHERE class_id = $1 AND tenant_id = $2 AND status = 'active'
        ORDER BY full_name ASC
        "#,
        exam.class_id,
        tenant_id
    )
    .fetch_all(db)
    .await?;

    if students.is_empty() {
        return Err(AppError::BadRequest("No active students found in this class for sheet generation.".into()));
    }

    // ── 4. Set up A4 printpdf document ────────────────────────────────────
    let page_w = 210.0f32;
    let page_h = 297.0f32;
    let (doc, page1, layer1) = PdfDocument::new(
        format!("Batch - {}", exam.title),
        Mm(page_w),
        Mm(page_h),
        "OMR Layer",
    );

    // Layout manifest & template bubbles mapping (standard dummy structure for context)
    let options: Vec<&str> = if exam.option_mode.contains('E') {
        vec!["A", "B", "C", "D", "E"]
    } else {
        vec!["A", "B", "C", "D"]
    };
    let question_count = exam.question_count as u32;
    let bubble_radius = 1.8_f64;
    let h_pitch = 5.5_f64;
    let v_pitch = 6.5_f64;
    let rows_per_col = ((question_count + 3) / 4) as f64;
    let col_w = (210.0 - 16.0) / 4.0_f64;
    let grid_top = 140.0_f64;

    let mut bubbles: Vec<BubbleNode> = Vec::new();
    for q in 0..question_count {
        let col = q / (rows_per_col as u32);
        let row = q % (rows_per_col as u32);
        let cx_base = 8.0 + col as f64 * col_w + 6.0;
        let base_y = grid_top + 2.0 + row as f64 * v_pitch;
        for (oi, opt) in options.iter().enumerate() {
            bubbles.push(BubbleNode {
                question_number: q + 1,
                option: opt.to_string(),
                center_x: cx_base + 5.5 + oi as f64 * h_pitch + bubble_radius,
                center_y: base_y,
                radius: bubble_radius,
            });
        }
    }

    let paper = PaperProfile::a4_portrait();
    let manifest = LayoutManifest {
        version: exam.package_version as u32,
        paper: paper.clone(),
        registration_marks: vec![
            Point { x: 10.0, y: 10.0 },
            Point { x: paper.width_mm - 15.0, y: 10.0 },
            Point { x: 10.0, y: paper.height_mm - 15.0 },
            Point { x: paper.width_mm - 15.0, y: paper.height_mm - 15.0 },
        ],
        timing_marks: vec![],
        qr_area: BoundingBox { x: 158.0, y: 8.0, width: 30.0, height: 30.0 },
        candidate_area: BoundingBox { x: 8.0, y: 68.0, width: 96.0, height: 62.0 },
        bubbles,
    };

    let exam_date_str = exam.exam_date.map(|d| d.format("%d/%m/%Y").to_string());

    // ── 5. Render sheet for each student alphabetically ───────────────────
    for (idx, student) in students.iter().enumerate() {
        let page_ref = if idx == 0 {
            page1.clone()
        } else {
            let (new_page, _) = doc.add_page(Mm(page_w), Mm(page_h), "OMR Layer");
            new_page
        };
        let layer_ref = doc.get_page(page_ref).get_layer(layer1);

        let qr_payload = QrPayload {
            package_id: Uuid::now_v7(),
            exam_id,
            student_id: student.id,
            version: exam.package_version as u32,
        };

        let student_data = StudentSheetData {
            omr_id: student.omr_id.clone(),
            full_name: student.full_name.clone(),
            gender: student.gender.clone(),
            arm: student.arm.clone(),
            seat_number: (idx + 1) as u32,
        };

        let ctx = OmrSheetContext {
            school_name: tenant.name.clone(),
            logo_url: tenant.logo_url.clone(),
            theme_primary: tenant.theme_primary.clone(),
            theme_secondary: tenant.theme_secondary.clone(),
            school_address: tenant.address.clone(),
            school_phone: tenant.contact_phone.clone(),
            school_email: Some(tenant.contact_email.clone()),
            session_name: exam.session_name.clone(),
            term: exam.term.clone(),
            exam_id: exam.id.to_string(),
            exam_title: exam.subject_name.clone(),
            package_version: exam.package_version,
            question_count,
            option_mode: exam.option_mode.clone(),
            score_per_question: exam.score_per_question,
            exam_date: exam_date_str.clone(),
            duration_mins: exam.duration_mins,
            class_name: exam.class_name.clone(),
            student: Some(student_data),
            manifest: manifest.clone(),
            qr_payload,
        };

        // Render this page using the layout engine
        render_omr_sheet_to_layer(&layer_ref, &doc, &ctx)
            .map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;
    }

    // ── 6. Save PDF ───────────────────────────────────────────────────────
    let mut buf = Vec::new();
    {
        let mut writer = BufWriter::new(&mut buf);
        doc.save(&mut writer).map_err(|e| AppError::Internal(anyhow::anyhow!(e.to_string())))?;
    }

    let filename = format!("Batch_OMR_Sheets_{}.pdf", exam.title.replace(' ', "_"));

    Ok(Response::builder()
        .status(StatusCode::OK)
        .header(header::CONTENT_TYPE, "application/pdf")
        .header(
            header::CONTENT_DISPOSITION,
            format!("attachment; filename=\"{}\"", filename),
        )
        .body(Body::from(buf))
        .unwrap())
}
