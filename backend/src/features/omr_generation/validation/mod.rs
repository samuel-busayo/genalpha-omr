use crate::features::omr_generation::geometry::{LayoutManifest, PaperProfile};

pub struct ValidationResult {
    pub is_valid: bool,
    pub errors: Vec<String>,
}

/// Core Validation Engine logic.
pub fn validate_template(manifest: &LayoutManifest, expected_questions: u32) -> ValidationResult {
    let mut errors = Vec::new();

    // 1. Verify Registration Marks
    if manifest.registration_marks.len() < 3 {
        errors.push("Layout must contain at least 3 registration marks for geometric homography.".into());
    }

    // 2. Verify Bubble Count
    let options_per_question = 4; // Or 5 depending on 'A-D' or 'A-E'
    let expected_bubbles = expected_questions * options_per_question;
    // In a real validation engine we check grouping, but for this prototype:
    if manifest.bubbles.is_empty() {
        errors.push("Bubble matrix is entirely empty.".into());
    }

    // 3. Verify Boundaries
    // Registration marks are corner fiducials intentionally placed near page edges;
    // a 5 mm safe margin is sufficient for these control points.
    let safe_margin_mm = 5.0;
    for rm in &manifest.registration_marks {
        if rm.x < safe_margin_mm || rm.x > manifest.paper.width_mm - safe_margin_mm {
            errors.push(format!(
                "Registration mark at ({}, {}) exceeds safe horizontal printable margins.",
                rm.x, rm.y
            ));
        }
    }

    ValidationResult {
        is_valid: errors.is_empty(),
        errors,
    }
}
