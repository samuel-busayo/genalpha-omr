use axum::{
    extract::{Path, State},
    Json,
};
use base64::{engine::general_purpose, Engine as _};
use uuid::Uuid;

use crate::{
    middleware::auth::AuthUser,
    error::{AppError, AppResult},
    features::omr_generation::{
        geometry::{
            BubbleNode, BoundingBox, LayoutManifest, OmrSheetContext, PaperProfile, Point,
        },
        pdf_renderer::render_omr_sheet,
        qr::{generate_qr_svg, generate_qr_png, QrPayload},
        validation::validate_template,
    },
    state::AppState,
};

#[derive(serde::Serialize)]
pub struct RenderPreviewResponse {
    pub pdf_base64: String,
    pub qr_svg_preview: String,
    pub student_count: i64,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path(exam_id): Path<Uuid>,
) -> AppResult<Json<RenderPreviewResponse>> {
    let db = state.db();
    let tenant_id = user.claims.tenant_id;

    // ── Fetch tenant ──────────────────────────────────────────────────────
    let tenant = sqlx::query!(
        "SELECT name, theme_primary, theme_secondary, address, contact_email, contact_phone, logo_url FROM tenants WHERE id = $1",
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Tenant not found".into()))?;

    // ── Fetch exam with joins ─────────────────────────────────────────────
    let exam = sqlx::query!(
        r#"
        SELECT
            e.title,
            e.question_count,
            e.option_mode,
            e.score_per_question::float8 AS "score_per_question!",
            e.package_version,
            e.status,
            e.term,
            e.exam_date,
            e.duration_mins,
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

    // ── Count eligible students in this class ─────────────────────────────
    let student_count: i64 = sqlx::query_scalar!(
        r#"
        SELECT COUNT(*) AS "count!"
        FROM students
        WHERE class_id = (
            SELECT class_id FROM exams WHERE id = $1 AND tenant_id = $2
        ) AND tenant_id = $2 AND status = 'active'
        "#,
        exam_id,
        tenant_id
    )
    .fetch_one(db)
    .await
    .unwrap_or(0);

    // ── Determine options ─────────────────────────────────────────────────
    let options_per_question: u32 = if exam.option_mode.to_uppercase().contains('E') { 5 } else { 4 };
    let options: Vec<&str> = if options_per_question == 5 {
        vec!["A", "B", "C", "D", "E"]
    } else {
        vec!["A", "B", "C", "D"]
    };
    let question_count = exam.question_count as u32;

    // ── Build bubble matrix ───────────────────────────────────────────────
    let bubble_radius = 1.8_f64;
    let h_pitch = 5.5_f64;
    let v_pitch = 6.5_f64;
    let rows_per_col = ((question_count + 3) / 4) as f64;
    let col_w = (210.0 - 16.0) / 4.0_f64;
    let grid_top = 140.0_f64; // from top of page (mm)

    let mut bubbles: Vec<BubbleNode> = Vec::new();
    for q in 0..question_count {
        let col = q / (rows_per_col as u32);
        let row = q % (rows_per_col as u32);
        let cx_base = 8.0 + col as f64 * col_w + 6.0;
        let base_y = grid_top + 2.0 + row as f64 * v_pitch;

        for (oi, opt_label) in options.iter().enumerate() {
            bubbles.push(BubbleNode {
                question_number: q + 1,
                option: opt_label.to_string(),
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

    // Validate
    let validation = validate_template(&manifest, question_count);
    if !validation.is_valid {
        return Err(AppError::BadRequest(format!("Template validation failed: {:?}", validation.errors)));
    }

    // ── QR payload ────────────────────────────────────────────────────────
    let qr_payload = QrPayload {
        package_id: Uuid::now_v7(),
        exam_id,
        student_id: Uuid::nil(), // preview has no real student
        version: exam.package_version as u32,
    };

    let qr_svg = generate_qr_svg(&qr_payload)
        .map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    // ── Format exam date ──────────────────────────────────────────────────
    let exam_date_str = exam.exam_date.map(|d| d.format("%d/%m/%Y").to_string());

    // ── Build context ─────────────────────────────────────────────────────
    let ctx = OmrSheetContext {
        school_name: tenant.name,
        logo_url: tenant.logo_url,
        theme_primary: tenant.theme_primary,
        theme_secondary: tenant.theme_secondary,
        school_address: tenant.address,
        school_phone: tenant.contact_phone,
        school_email: Some(tenant.contact_email),
        session_name: exam.session_name,
        term: exam.term,
        exam_id: exam_id.to_string(),
        exam_title: exam.subject_name,   // subject name is the sheet title
        package_version: exam.package_version,
        question_count,
        option_mode: exam.option_mode,
        score_per_question: exam.score_per_question,
        exam_date: exam_date_str,
        duration_mins: exam.duration_mins,
        class_name: exam.class_name,
        student: None, // preview — no student data
        manifest,
        qr_payload,
    };

    // ── Render ────────────────────────────────────────────────────────────
    let pdf_bytes = render_omr_sheet(&ctx)
        .map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    let pdf_base64 = general_purpose::STANDARD.encode(pdf_bytes);

    Ok(Json(RenderPreviewResponse {
        pdf_base64,
        qr_svg_preview: qr_svg,
        student_count,
    }))
}
