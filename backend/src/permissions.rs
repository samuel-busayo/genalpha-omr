//! Role-based permission matrix.
//!
//! Defines what each role is allowed to do across the platform.
//! Every protected handler checks permissions through this module.
//!
//! # Design
//! Rather than scattered `if role == Admin` checks in handlers,
//! all permission decisions are centralised here. Handlers call a single
//! `require_permission(role, action)` check which is easy to audit and test.
//!
//! # Usage
//! ```rust
//! use crate::permissions::{Action, require_permission};
//!
//! async fn delete_exam(auth: AuthUser, ...) -> AppResult<...> {
//!     require_permission(&auth.claims.role, Action::ExamDelete)?;
//!     // proceed...
//! }
//! ```

use crate::{error::AppError, middleware::auth::UserRole};

/// All discrete actions that require a permission check.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Action {
    // ── Tenant management ────────────────────────────────────────────────────
    TenantView,
    TenantUpdate,
    TenantSuspend,        // Super admin only

    // ── User management ──────────────────────────────────────────────────────
    UserList,
    UserInvite,
    UserUpdate,
    UserDeactivate,

    // ── Exam management ──────────────────────────────────────────────────────
    ExamCreate,
    ExamView,
    ExamUpdate,
    ExamDelete,
    ExamPublish,
    ExamSetAnswerKey,

    // ── Student management ───────────────────────────────────────────────────
    StudentCreate,
    StudentView,
    StudentUpdate,
    StudentDelete,
    StudentImport,

    // ── Package management ───────────────────────────────────────────────────
    PackageBuild,
    PackageDownload,
    PackageInvalidate,

    // ── Sync ─────────────────────────────────────────────────────────────────
    SyncUpload,           // Mobile app action — examiner+

    // ── Results ──────────────────────────────────────────────────────────────
    ResultView,
    ResultApprove,        // Admin only
    ResultDispute,
    ResultVoid,
    ResultExport,
    ResultPushToPortal,   // Admin only

    // ── Audit logs ───────────────────────────────────────────────────────────
    AuditLogView,         // Admin+
}

/// Returns `Ok(())` if the given role has the given permission,
/// or `Err(AppError::Forbidden)` otherwise.
pub fn require_permission(role: &UserRole, action: Action) -> Result<(), AppError> {
    if is_allowed(role, action) {
        Ok(())
    } else {
        Err(AppError::Forbidden)
    }
}

/// The core permission matrix. Each role is an additive superset of the one below.
///
/// | Action               | Viewer | Examiner | Admin | SuperAdmin |
/// |:---------------------|:------:|:--------:|:-----:|:----------:|
/// | ExamView             |   ✓    |    ✓     |   ✓   |     ✓      |
/// | ExamCreate           |        |          |   ✓   |     ✓      |
/// | ExamUpdate           |        |          |   ✓   |     ✓      |
/// | ExamPublish          |        |          |   ✓   |     ✓      |
/// | ExamDelete           |        |          |   ✓   |     ✓      |
/// | ExamSetAnswerKey     |        |          |   ✓   |     ✓      |
/// | StudentView          |   ✓    |    ✓     |   ✓   |     ✓      |
/// | StudentCreate        |        |          |   ✓   |     ✓      |
/// | StudentImport        |        |          |   ✓   |     ✓      |
/// | PackageDownload      |        |    ✓     |   ✓   |     ✓      |
/// | PackageBuild         |        |          |   ✓   |     ✓      |
/// | SyncUpload           |        |    ✓     |   ✓   |     ✓      |
/// | ResultView           |   ✓    |    ✓     |   ✓   |     ✓      |
/// | ResultApprove        |        |          |   ✓   |     ✓      |
/// | ResultExport         |        |          |   ✓   |     ✓      |
/// | TenantSuspend        |        |          |       |     ✓      |
#[allow(clippy::match_like_matches_macro)]
pub fn is_allowed(role: &UserRole, action: Action) -> bool {
    match role {
        UserRole::SuperAdmin => true, // Super admin can do everything

        UserRole::Admin => match action {
            // Deny super-admin-only actions
            Action::TenantSuspend => false,
            // Allow everything else
            _ => true,
        },

        UserRole::Examiner => matches!(
            action,
            Action::ExamView
                | Action::StudentView
                | Action::PackageDownload
                | Action::SyncUpload
                | Action::ResultView
                | Action::ResultDispute
                | Action::TenantView
                | Action::UserList
        ),

        UserRole::Viewer => matches!(
            action,
            Action::ExamView
                | Action::StudentView
                | Action::ResultView
                | Action::TenantView
        ),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn super_admin_can_do_everything() {
        assert!(is_allowed(&UserRole::SuperAdmin, Action::TenantSuspend));
        assert!(is_allowed(&UserRole::SuperAdmin, Action::ResultApprove));
    }

    #[test]
    fn admin_cannot_suspend_tenants() {
        assert!(!is_allowed(&UserRole::Admin, Action::TenantSuspend));
    }

    #[test]
    fn examiner_can_sync_but_not_approve() {
        assert!(is_allowed(&UserRole::Examiner, Action::SyncUpload));
        assert!(!is_allowed(&UserRole::Examiner, Action::ResultApprove));
    }

    #[test]
    fn viewer_can_only_read() {
        assert!(is_allowed(&UserRole::Viewer, Action::ExamView));
        assert!(!is_allowed(&UserRole::Viewer, Action::ExamCreate));
        assert!(!is_allowed(&UserRole::Viewer, Action::SyncUpload));
    }

    #[test]
    fn require_permission_returns_forbidden() {
        let result = require_permission(&UserRole::Viewer, Action::ExamCreate);
        assert!(result.is_err());
    }
}
