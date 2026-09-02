//! Cache Abstraction.
//!
//! Provides a unified interface for key-value caching.
//! Abstracting this allows the application to use an in-memory hash map
//! during development or tests, and Redis in production.

use async_trait::async_trait;
use crate::error::AppResult;

/// A generic key-value cache provider.
#[async_trait]
pub trait CacheProvider: Send + Sync {
    /// Retrieve a value from the cache.
    async fn get(&self, key: &str) -> AppResult<Option<String>>;

    /// Set a value in the cache with an optional TTL (in seconds).
    async fn set(&self, key: &str, value: &str, ttl_secs: Option<u64>) -> AppResult<()>;

    /// Delete a value from the cache.
    async fn delete(&self, key: &str) -> AppResult<()>;
}

// ── Implementations ─────────────────────────────────────────────────────────

/// In-memory cache provider for development/testing.
pub struct MemoryCache;

#[async_trait]
impl CacheProvider for MemoryCache {
    async fn get(&self, _key: &str) -> AppResult<Option<String>> {
        todo!("MemoryCache::get")
    }

    async fn set(&self, _key: &str, _value: &str, _ttl_secs: Option<u64>) -> AppResult<()> {
        todo!("MemoryCache::set")
    }

    async fn delete(&self, _key: &str) -> AppResult<()> {
        todo!("MemoryCache::delete")
    }
}

/// Redis-backed cache provider for production.
pub struct RedisCache;

#[async_trait]
impl CacheProvider for RedisCache {
    async fn get(&self, _key: &str) -> AppResult<Option<String>> {
        todo!("RedisCache::get")
    }

    async fn set(&self, _key: &str, _value: &str, _ttl_secs: Option<u64>) -> AppResult<()> {
        todo!("RedisCache::set")
    }

    async fn delete(&self, _key: &str) -> AppResult<()> {
        todo!("RedisCache::delete")
    }
}
