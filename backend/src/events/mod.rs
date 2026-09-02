//! Internal Domain Events.
//!
//! Provides an asynchronous, in-memory event bus using `tokio::sync::broadcast`.
//! This allows decoupled modules to react to domain events without
//! direct service-to-service dependencies or external message brokers.

use serde::{Deserialize, Serialize};
use std::sync::Arc;
use tokio::sync::broadcast;
use uuid::Uuid;

/// All domain events across the platform.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum DomainEvent {
    // ── Tenant & Auth ─────────────────────────────────────────────────────────
    SchoolRegistered { tenant_id: Uuid, admin_id: Uuid },

    // ── Academic Management ───────────────────────────────────────────────────
    AcademicSessionCreated { session_id: Uuid, tenant_id: Uuid },
    AcademicSessionActivated { session_id: Uuid, tenant_id: Uuid },
    ClassCreated { class_id: Uuid, tenant_id: Uuid },
    SubjectCreated { subject_id: Uuid, tenant_id: Uuid },
    SubjectAssigned { class_id: Uuid, subject_id: Uuid, tenant_id: Uuid },

    // ── Student Registry ──────────────────────────────────────────────────────
    StudentCreated { student_id: Uuid, tenant_id: Uuid },
    StudentUpdated { student_id: Uuid, tenant_id: Uuid },
    StudentArchived { student_id: Uuid, tenant_id: Uuid },
    StudentImported { count: usize, tenant_id: Uuid },
    StudentMoved { student_id: Uuid, from_class_id: Uuid, to_class_id: Uuid, tenant_id: Uuid },
    
    // ── Exam Lifecycle ────────────────────────────────────────────────────────
    ExamCreated { exam_id: Uuid, tenant_id: Uuid },
    ExamUpdated { exam_id: Uuid, tenant_id: Uuid },
    AnswerKeyCompleted { exam_id: Uuid, tenant_id: Uuid },
    ExamValidated { exam_id: Uuid, tenant_id: Uuid },
    ExamReady { exam_id: Uuid, tenant_id: Uuid },
    ExamArchived { exam_id: Uuid, tenant_id: Uuid },
    
    // ── Packages & OMR Generation ─────────────────────────────────────────────
    PackageGenerated { package_id: Uuid, exam_id: Uuid },
    PackageRegenerated { package_id: Uuid, exam_id: Uuid },
    PackageDownloaded { package_id: Uuid, user_id: Uuid },
    PackageOpened { package_id: Uuid },
    PackageRevoked { package_id: Uuid },
    PackageUploaded { package_id: Uuid },
    PackageApproved { package_id: Uuid },
    PackageArchived { package_id: Uuid },
    TemplateValidated { template_id: Uuid, tenant_id: Option<Uuid> },
    OMRGenerated { render_job_id: Uuid, exam_id: Uuid, tenant_id: Uuid },
    LayoutManifestCreated { render_job_id: Uuid, exam_id: Uuid, tenant_id: Uuid },

    // ── Sync & Marking ────────────────────────────────────────────────────────
    ResultsUploaded { session_id: Uuid, count: usize },
    SynchronizationCompleted { session_id: Uuid, tenant_id: Uuid },
    
    // ── Results Engine (Phase 10) ─────────────────────────────────────────────
    ResultsVerified { result_package_id: Uuid, tenant_id: Uuid },
    ResultsValidated { result_package_id: Uuid, tenant_id: Uuid },
    ResultsApproved { result_package_id: Uuid, exam_id: Uuid, approved_by: Uuid },
    ResultsRejected { result_package_id: Uuid, reason: String },
    ResultsPublished { result_package_id: Uuid, tenant_id: Uuid },
    ResultsArchived { result_package_id: Uuid },
    ConflictDetected { result_package_id: Uuid, conflict_type: String, tenant_id: Uuid },
}

/// The internal Event Bus.
#[derive(Clone)]
pub struct EventBus {
    sender: broadcast::Sender<DomainEvent>,
}

impl EventBus {
    /// Create a new event bus with a capacity of 1024 events.
    pub fn new() -> Self {
        let (sender, _) = broadcast::channel(1024);
        Self { sender }
    }

    /// Publish an event to all active subscribers.
    /// Fails silently if there are no receivers (which is fine for fire-and-forget).
    pub fn publish(&self, event: DomainEvent) {
        let _ = self.sender.send(event);
    }

    /// Subscribe to the event bus.
    pub fn subscribe(&self) -> broadcast::Receiver<DomainEvent> {
        self.sender.subscribe()
    }
}

impl Default for EventBus {
    fn default() -> Self {
        Self::new()
    }
}
