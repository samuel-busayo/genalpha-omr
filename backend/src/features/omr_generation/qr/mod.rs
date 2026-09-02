use image::{ImageBuffer, Luma};
use qrcode::QrCode;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Immutable payload embedded inside every OMR sheet QR Code.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QrPayload {
    pub package_id: Uuid,
    pub exam_id: Uuid,
    pub student_id: Uuid,
    pub version: u32,
}

/// Generate QR code as SVG string (used for the frontend preview sidebar).
pub fn generate_qr_svg(payload: &QrPayload) -> Result<String, String> {
    let json_payload = serde_json::to_string(payload)
        .map_err(|e| format!("Failed to serialize QR payload: {}", e))?;

    let code = QrCode::new(json_payload.as_bytes())
        .map_err(|e| format!("Failed to generate QR code: {}", e))?;

    let svg = code
        .render()
        .dark_color(qrcode::render::svg::Color("#000000"))
        .light_color(qrcode::render::svg::Color("#FFFFFF"))
        .build();

    Ok(svg)
}

/// Generate QR code as raw PNG bytes for embedding in printpdf.
/// Returns (png_bytes, width_px, height_px).
pub fn generate_qr_png(payload: &QrPayload) -> Result<(Vec<u8>, u32, u32), String> {
    let json_payload = serde_json::to_string(payload)
        .map_err(|e| format!("Failed to serialize QR payload: {}", e))?;

    let code = QrCode::new(json_payload.as_bytes())
        .map_err(|e| format!("Failed to generate QR code: {}", e))?;

    // Render to luma8 image buffer
    let image = code
        .render::<Luma<u8>>()
        .min_dimensions(200, 200)
        .quiet_zone(true)
        .build();

    let (w, h) = (image.width(), image.height());

    // Encode to PNG bytes
    let mut png_bytes: Vec<u8> = Vec::new();
    image
        .write_to(
            &mut std::io::Cursor::new(&mut png_bytes),
            image::ImageFormat::Png,
        )
        .map_err(|e| format!("Failed to encode QR PNG: {}", e))?;

    Ok((png_bytes, w, h))
}
