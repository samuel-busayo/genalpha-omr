//! Feature Flag Infrastructure.
//!
//! Provides a mechanism to toggle features globally or per-tenant.
//! Currently backed by environment variables, ready for future database integration.

use std::env;

/// The canonical list of all feature flags in GenAlpha OMR.
#[derive(Debug, Clone, Copy)]
pub enum FeatureFlag {
    /// Global kill switch for the entire OMR capability.
    OmrEnabled,
    /// Toggles the background sync engine to SchMgtPortal.
    SchMgtPortalSync,
    /// Toggles whether mobile devices are allowed to sync offline sessions.
    OfflineSync,
    /// Toggles requirement for Ed25519 cryptographically signed packages.
    PackageSigning,
    /// Toggles the experimental AI review capability for dispute resolution.
    AiReview,
}

impl FeatureFlag {
    fn env_key(&self) -> &'static str {
        match self {
            FeatureFlag::OmrEnabled => "FF_OMR_ENABLED",
            FeatureFlag::SchMgtPortalSync => "FF_SCHMGTPORTAL_SYNC",
            FeatureFlag::OfflineSync => "FF_OFFLINE_SYNC",
            FeatureFlag::PackageSigning => "FF_PACKAGE_SIGNING",
            FeatureFlag::AiReview => "FF_AI_REVIEW",
        }
    }

    fn default_value(&self) -> bool {
        match self {
            FeatureFlag::OmrEnabled => true,
            FeatureFlag::SchMgtPortalSync => false,
            FeatureFlag::OfflineSync => true,
            FeatureFlag::PackageSigning => true,
            FeatureFlag::AiReview => false,
        }
    }
}

/// A provider that evaluates whether a feature flag is enabled.
pub struct FeatureFlagProvider;

impl FeatureFlagProvider {
    /// Check if a feature is globally enabled.
    pub fn is_enabled(flag: FeatureFlag) -> bool {
        match env::var(flag.env_key()) {
            Ok(val) => val == "true" || val == "1",
            Err(_) => flag.default_value(),
        }
    }
}
