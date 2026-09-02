use serde::{Deserialize, Serialize};

/// All coordinates and dimensions are measured in millimeters (mm).
/// This serves as the single source of truth for both PDF Rendering and Computer Vision.

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BoundingBox {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct PaperProfile {
    pub name: String,
    pub width_mm: f64,
    pub height_mm: f64,
}

impl PaperProfile {
    pub fn a4_portrait() -> Self {
        Self {
            name: "A4 Portrait".to_string(),
            width_mm: 210.0,
            height_mm: 297.0,
        }
    }

    pub fn letter_portrait() -> Self {
        Self {
            name: "Letter Portrait".to_string(),
            width_mm: 215.9,
            height_mm: 279.4,
        }
    }
}

/// A specific bubble coordinate.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct BubbleNode {
    pub question_number: u32,
    pub option: String, // 'A', 'B', etc.
    pub center_x: f64,
    pub center_y: f64,
    pub radius: f64,
}

/// The overall layout manifest.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LayoutManifest {
    pub version: u32,
    pub paper: PaperProfile,
    pub registration_marks: Vec<Point>, // typically 4 corners
    pub timing_marks: Vec<Point>,       // typically along edges
    pub qr_area: BoundingBox,
    pub candidate_area: BoundingBox,
    pub bubbles: Vec<BubbleNode>,
}

/// Rich context for rendering a fully-personalized OMR sheet.
/// All school, exam, and student data is held here so the PDF renderer
/// remains a pure function of this struct.
#[derive(Debug, Clone)]
pub struct OmrSheetContext {
    // School / Tenant
    pub school_name: String,
    pub logo_url: Option<String>,
    pub theme_primary: String,   // e.g. "#E65100"
    pub theme_secondary: String, // e.g. "#FFD700"
    pub school_address: Option<String>,
    pub school_phone: Option<String>,
    pub school_email: Option<String>,

    // Academic Session
    pub session_name: String, // e.g. "2024/2025"
    pub term: Option<String>, // e.g. "First Term"

    // Exam
    pub exam_id: String,
    pub exam_title: String,      // Subject name (e.g. "Mathematics")
    pub package_version: i32,    // template version shown as "v1.3"
    pub question_count: u32,
    pub option_mode: String,     // "A-D" or "A-E"
    pub score_per_question: f64,
    pub exam_date: Option<String>,     // formatted "DD/MM/YYYY"
    pub duration_mins: Option<i32>,    // e.g. 60 → "1 HOUR"

    // Class
    pub class_name: String, // e.g. "JSS 3"

    // Student (None for preview-only render)
    pub student: Option<StudentSheetData>,

    // Layout
    pub manifest: LayoutManifest,

    // QR payload
    pub qr_payload: crate::features::omr_generation::qr::QrPayload,
}

/// Per-student data for individual sheet personalization.
#[derive(Debug, Clone)]
pub struct StudentSheetData {
    pub omr_id: String,       // e.g. "OMR/26/0001"
    pub full_name: String,    // e.g. "ADEBAYO CHISOMA"
    pub gender: Option<String>, // "male" | "female"
    pub arm: Option<String>,  // e.g. "Gold"
    pub seat_number: u32,     // alphabetical seat assignment
}
