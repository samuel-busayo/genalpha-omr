//! Object Storage Abstraction.
//!
//! Provides a unified interface for interacting with file storage.
//! This ensures the application never depends directly on AWS S3,
//! Supabase, or Local Disk, allowing easy configuration changes.

use async_trait::async_trait;
use crate::error::AppResult;

/// A generic file storage provider.
#[async_trait]
pub trait StorageProvider: Send + Sync {
    /// Put a file into storage.
    async fn put(&self, path: &str, data: Vec<u8>, content_type: &str) -> AppResult<()>;

    /// Get a file from storage.
    async fn get(&self, path: &str) -> AppResult<Vec<u8>>;

    /// Delete a file from storage.
    async fn delete(&self, path: &str) -> AppResult<()>;

    /// Check if a file exists.
    async fn exists(&self, path: &str) -> AppResult<bool>;
}

// ── Implementations ─────────────────────────────────────────────────────────

/// Stores files on the local disk (Development only).
pub struct LocalStorage {
    pub base_path: String,
}

#[async_trait]
impl StorageProvider for LocalStorage {
    async fn put(&self, _path: &str, _data: Vec<u8>, _content_type: &str) -> AppResult<()> {
        todo!("LocalStorage::put")
    }
    async fn get(&self, _path: &str) -> AppResult<Vec<u8>> {
        todo!("LocalStorage::get")
    }
    async fn delete(&self, _path: &str) -> AppResult<()> {
        todo!("LocalStorage::delete")
    }
    async fn exists(&self, _path: &str) -> AppResult<bool> {
        todo!("LocalStorage::exists")
    }
}

/// AWS S3 Storage provider.
pub struct S3Storage;

#[async_trait]
impl StorageProvider for S3Storage {
    async fn put(&self, _path: &str, _data: Vec<u8>, _content_type: &str) -> AppResult<()> {
        todo!("S3Storage::put")
    }
    async fn get(&self, _path: &str) -> AppResult<Vec<u8>> {
        todo!("S3Storage::get")
    }
    async fn delete(&self, _path: &str) -> AppResult<()> {
        todo!("S3Storage::delete")
    }
    async fn exists(&self, _path: &str) -> AppResult<bool> {
        todo!("S3Storage::exists")
    }
}

/// Supabase Storage provider.
pub struct SupabaseStorage;

#[async_trait]
impl StorageProvider for SupabaseStorage {
    async fn put(&self, _path: &str, _data: Vec<u8>, _content_type: &str) -> AppResult<()> {
        todo!("SupabaseStorage::put")
    }
    async fn get(&self, _path: &str) -> AppResult<Vec<u8>> {
        todo!("SupabaseStorage::get")
    }
    async fn delete(&self, _path: &str) -> AppResult<()> {
        todo!("SupabaseStorage::delete")
    }
    async fn exists(&self, _path: &str) -> AppResult<bool> {
        todo!("SupabaseStorage::exists")
    }
}

/// MinIO Storage provider (Self-hosted S3 compatible).
pub struct MinIOStorage;

#[async_trait]
impl StorageProvider for MinIOStorage {
    async fn put(&self, _path: &str, _data: Vec<u8>, _content_type: &str) -> AppResult<()> {
        todo!("MinIOStorage::put")
    }
    async fn get(&self, _path: &str) -> AppResult<Vec<u8>> {
        todo!("MinIOStorage::get")
    }
    async fn delete(&self, _path: &str) -> AppResult<()> {
        todo!("MinIOStorage::delete")
    }
    async fn exists(&self, _path: &str) -> AppResult<bool> {
        todo!("MinIOStorage::exists")
    }
}
