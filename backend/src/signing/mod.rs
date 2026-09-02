//! Digital Package Signing Infrastructure.
//!
//! Provides cryptographic primitives for signing Exam Packages and 
//! verifying them on mobile devices using Ed25519 elliptic curves.

use ed25519_dalek::{Signer, SigningKey, Verifier, VerifyingKey, Signature};
use rand_core::OsRng;
use sha2::{Digest, Sha256};
use crate::error::{AppError, AppResult};

/// Generate a new Ed25519 keypair for package signing.
pub fn generate_keypair() -> (SigningKey, VerifyingKey) {
    let mut csprng = OsRng;
    let signing_key = SigningKey::generate(&mut csprng);
    let verifying_key = signing_key.verifying_key();
    (signing_key, verifying_key)
}

/// Sign an exam package payload.
/// 1. Hashes the payload using SHA-256
/// 2. Signs the hash with Ed25519
pub fn sign_package(payload: &[u8], signing_key: &SigningKey) -> Signature {
    let mut hasher = Sha256::new();
    hasher.update(payload);
    let hash = hasher.finalize();
    
    signing_key.sign(&hash)
}

/// Verify an exam package payload signature.
pub fn verify_package(payload: &[u8], signature: &Signature, verifying_key: &VerifyingKey) -> AppResult<()> {
    let mut hasher = Sha256::new();
    hasher.update(payload);
    let hash = hasher.finalize();

    verifying_key.verify(&hash, signature).map_err(|_| AppError::Validation("Invalid package signature".to_string()))
}
