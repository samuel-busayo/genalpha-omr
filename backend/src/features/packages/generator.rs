use ed25519_dalek::{Signer, SigningKey};
use rand_core::OsRng;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{Cursor, Write};
use uuid::Uuid;
use zip::{write::FileOptions, ZipWriter};

#[derive(Serialize, Deserialize)]
pub struct PackageManifest {
    pub package_id: Uuid,
    pub exam_id: Uuid,
    pub tenant_id: Uuid,
    pub version: u32,
    pub files: Vec<FileRecord>,
    pub timestamp: String,
}

#[derive(Serialize, Deserialize)]
pub struct FileRecord {
    pub name: String,
    pub hash_sha256: String,
}

#[derive(Serialize, Deserialize)]
pub struct PackageSignature {
    pub hash_sha256: String,
    pub signature_ed25519: String,
}

/// A simulated pipeline that bundles Exam Blueprints, Student Snapshots,
/// and OMR layouts into a secure, offline-capable package.
pub fn generate_and_sign_package(
    package_id: Uuid,
    exam_id: Uuid,
    tenant_id: Uuid,
    version: u32,
    exam_json: Value,
    students_json: Value,
    layout_json: Value,
) -> Result<(Vec<u8>, String, String), String> {
    // 1. Prepare files
    let mut files_to_zip = vec![
        ("exam.json", serde_json::to_string(&exam_json).unwrap()),
        ("students.json", serde_json::to_string(&students_json).unwrap()),
        ("layout_manifest.json", serde_json::to_string(&layout_json).unwrap()),
    ];

    // 2. Hash files and build Manifest
    let mut file_records = Vec::new();
    for (name, content) in &files_to_zip {
        let mut hasher = Sha256::new();
        hasher.update(content.as_bytes());
        file_records.push(FileRecord {
            name: name.to_string(),
            hash_sha256: hex::encode(hasher.finalize()),
        });
    }

    let manifest = PackageManifest {
        package_id,
        exam_id,
        tenant_id,
        version,
        files: file_records,
        timestamp: chrono::Utc::now().to_rfc3339(),
    };
    let manifest_str = serde_json::to_string(&manifest).unwrap();
    files_to_zip.push(("manifest.json", manifest_str.clone()));

    // 3. Cryptographic Signature
    let mut manifest_hasher = Sha256::new();
    manifest_hasher.update(manifest_str.as_bytes());
    let manifest_hash_hex = hex::encode(manifest_hasher.finalize());

    // Generate ephemeral KeyPair (In production, load KMS key)
    let mut csprng = OsRng;
    let signing_key: SigningKey = SigningKey::generate(&mut csprng);
    let signature = signing_key.sign(manifest_hash_hex.as_bytes());
    
    let signature_obj = PackageSignature {
        hash_sha256: manifest_hash_hex.clone(),
        signature_ed25519: hex::encode(signature.to_bytes()),
    };
    files_to_zip.push(("signature.sig", serde_json::to_string(&signature_obj).unwrap()));

    // 4. Compress to ZIP
    let mut zip_buffer = Cursor::new(Vec::new());
    {
        let mut zip = ZipWriter::new(&mut zip_buffer);
        let options = FileOptions::default().compression_method(zip::CompressionMethod::Stored);

        for (name, content) in files_to_zip {
            zip.start_file(name, options).map_err(|e| e.to_string())?;
            zip.write_all(content.as_bytes()).map_err(|e| e.to_string())?;
        }
        zip.finish().map_err(|e| e.to_string())?;
    }

    let zip_bytes = zip_buffer.into_inner();
    
    // Hash the final ZIP
    let mut zip_hasher = Sha256::new();
    zip_hasher.update(&zip_bytes);
    let zip_hash_hex = hex::encode(zip_hasher.finalize());

    Ok((zip_bytes, zip_hash_hex, signature_obj.signature_ed25519))
}
