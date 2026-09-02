import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";

// Layouts (to be built in Phase 4)
// import { DashboardLayout } from "@/components/shared/DashboardLayout";

// Pages (to be built per phase)
import { LandingPage } from "@/features/landing/LandingPage";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { ForgotPasswordPage } from "@/features/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { AcademicsHub } from "@/features/academic/AcademicsHub";
import { StudentsListPage } from "@/features/students/StudentsListPage";
import { StudentDetailPage } from "@/features/students/StudentDetailPage";
import { EnrollStudentPage } from "@/features/students/EnrollStudentPage";
import { ExaminersListPage } from "@/features/examiners/ExaminersListPage";
import { EnrollExaminerPage } from "@/features/examiners/EnrollExaminerPage";
import { ExaminerDetailPage } from "@/features/examiners/ExaminerDetailPage";
import { PackagesListPage } from "@/features/packages/PackagesListPage";
import { PackageDetailPage } from "@/features/packages/PackageDetailPage";
import { ResultsListPage } from "@/features/results/ResultsListPage";
import { ResultDetailPage } from "@/features/results/ResultDetailPage";
import { OMRMarkingPage } from "@/features/marking/OMRMarkingPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { ProfilePage } from "@/features/settings/ProfilePage";

import { ExamsListPage } from "@/features/exams/ExamsListPage";
import { ExamDetailPage } from "@/features/exams/ExamDetailPage";

// Temporary placeholder pages for Phase 1
import { PlaceholderPage } from "@/components/shared/PlaceholderPage";

/**
 * App — root router.
 *
 * Route structure:
 *   /                   → redirect to /dashboard
 *   /login              → auth: login
 *   /register           → auth: school registration
 *   /forgot-password    → auth: forgot password
 *   /reset-password     → auth: reset password
 *   /dashboard          → main workspace (protected)
 *   /academic           → academics hub (protected)
 *   /academic/sessions  → academics hub (protected)
 *   /academic/classes   → academics hub (protected)
 *   /academic/subjects  → academics hub (protected)
 *   /exams              → exam management (protected)
 *   /exams/:id          → exam detail (protected)
 *   /students           → student registry (protected)
 *   /packages           → exam packages (protected)
 *   /results            → results management (protected)
 *   /results/:id        → result detail (protected)
 *   /settings           → school settings (protected)
 *   *                   → 404
 */
function App() {
  return (
    <>
      <Toaster richColors position="top-right" />
      <BrowserRouter>
        <Routes>
          {/* Landing Page */}
          <Route path="/" element={<LandingPage />} />

          {/* Auth routes (public) */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          {/* Protected workspace routes */}
          <Route path="/dashboard" element={<DashboardPage />} />
          
          {/* Academic routes */}
          <Route path="/academic" element={<AcademicsHub />} />
          <Route path="/academic/sessions" element={<AcademicsHub />} />
          <Route path="/academic/classes" element={<AcademicsHub />} />
          <Route path="/academic/subjects" element={<AcademicsHub />} />
          <Route path="/exams" element={<ExamsListPage />} />
          <Route path="/exams/:id" element={<ExamDetailPage />} />
          
          {/* Student routes */}
          <Route path="/students" element={<StudentsListPage />} />
          <Route path="/students/new" element={<EnrollStudentPage />} />
          <Route path="/students/:id" element={<StudentDetailPage />} />

          {/* Examiner routes */}
          <Route path="/examiners" element={<ExaminersListPage />} />
          <Route path="/examiners/new" element={<EnrollExaminerPage />} />
          <Route path="/examiners/:id" element={<ExaminerDetailPage />} />
          
          {/* Package routes */}
          <Route path="/packages" element={<PackagesListPage />} />
          <Route path="/packages/:id" element={<PackageDetailPage />} />
          
          {/* Results routes - Phase 10 */}
          <Route path="/results" element={<ResultsListPage />} />
          <Route path="/results/:id" element={<ResultDetailPage />} />
          <Route path="/marking" element={<OMRMarkingPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/profile" element={<ProfilePage />} />

          {/* 404 */}
          <Route path="*" element={<PlaceholderPage title="404 Not Found" />} />
        </Routes>
      </BrowserRouter>
    </>
  );
}

export default App;
