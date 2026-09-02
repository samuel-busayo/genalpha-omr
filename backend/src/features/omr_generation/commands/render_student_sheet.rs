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
            StudentSheetData,
        },
        pdf_renderer::render_omr_sheet,
        qr::{generate_qr_svg, generate_qr_png, QrPayload},
        validation::validate_template,
    },
    state::AppState,
};

#[derive(serde::Deserialize)]
pub struct RenderStudentSheetPath {
    pub exam_id: Uuid,
    pub student_id: Uuid,
}

#[derive(serde::Serialize)]
pub struct RenderStudentSheetResponse {
    pub pdf_base64: String,
    pub qr_svg_preview: String,
    pub student_name: String,
    pub seat_number: u32,
}

pub async fn handle(
    State(state): State<AppState>,
    user: AuthUser,
    Path((exam_id, student_id)): Path<(Uuid, Uuid)>,
) -> AppResult<Json<RenderStudentSheetResponse>> {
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

    // ── Fetch exam ────────────────────────────────────────────────────────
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

    // ── Fetch target student ──────────────────────────────────────────────
    let student = sqlx::query!(
        r#"
        SELECT omr_id, full_name, gender, arm
        FROM students
        WHERE id = $1 AND tenant_id = $2 AND status = 'active'
        "#,
        student_id,
        tenant_id
    )
    .fetch_optional(db)
    .await?
    .ok_or_else(|| AppError::NotFound("Student not found".into()))?;

    // ── Compute alphabetical seat number ──────────────────────────────────
    // Rank this student among all active students in the same class, ordered by full_name ASC
    let seat_number: i64 = sqlx::query_scalar!(
        r#"
        SELECT COUNT(*) AS "count!"
        FROM students
        WHERE class_id = $1 AND tenant_id = $2 AND status = 'active'
          AND full_name <= $3
        "#,
        exam.class_id,
        tenant_id,
        student.full_name
    )
    .fetch_one(db)
    .await
    .unwrap_or(1);

    // ── Build bubble matrix ───────────────────────────────────────────────
    let options: Vec<&str> = if exam.option_mode.contains('E') {
        vec!["A", "B", "C", "D", "E"]
    } else {
        vec!["A", "B", "C", "D"]
    };
    let question_count = exam.question_count as u32;
    let h_pitch = 5.5_f64;
    let v_pitch = 6.5_f64;
    let bubble_radius = 1.8_f64;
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

    let validation = validate_template(&manifest, question_count);
    if !validation.is_valid {
        return Err(AppError::BadRequest(format!("Validation failed: {:?}", validation.errors)));
    }

    // ── QR payload ────────────────────────────────────────────────────────
    let qr_payload = QrPayload {
        package_id: Uuid::now_v7(),
        exam_id,
        student_id,
        version: exam.package_version as u32,
    };

    let qr_svg = generate_qr_svg(&qr_payload)
        .map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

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
        exam_title: exam.subject_name,
        package_version: exam.package_version,
        question_count,
        option_mode: exam.option_mode,
        score_per_question: exam.score_per_question,
        exam_date: exam_date_str,
        duration_mins: exam.duration_mins,
        class_name: exam.class_name,
        student: Some(StudentSheetData {
            omr_id: student.omr_id.clone(),
            full_name: student.full_name.to_uppercase(),
            gender: student.gender,
            arm: student.arm,
            seat_number: seat_number as u32,
        }),
        manifest,
        qr_payload,
    };

    let pdf_bytes = render_omr_sheet(&ctx)
        .map_err(|e| AppError::Internal(anyhow::anyhow!(e)))?;

    let pdf_base64 = general_purpose::STANDARD.encode(pdf_bytes);

    Ok(Json(RenderStudentSheetResponse {
        pdf_base64,
        qr_svg_preview: qr_svg,
        student_name: student.omr_id,
        seat_number: seat_number as u32,
    }))
}
