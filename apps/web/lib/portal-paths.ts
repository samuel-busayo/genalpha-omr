export type PortalRoleKey = "super" | "director" | "admin" | "examiner" | "guest";

export function normalizePortalRoleKey(baseRole?: string | null): PortalRoleKey {
  const role = String(baseRole || "").trim().toUpperCase();
  if (role === "SUPERADMIN") return "super";
  if (role === "DIRECTOR") return "director";
  if (role === "ADMIN") return "admin";
  if (role === "EXAMINER") return "examiner";
  return "guest";
}

export function resolveDashboardPathForRole(baseRole?: string | null): string {
  const key = normalizePortalRoleKey(baseRole);
  if (key === "super") return "/control-room/dashboard";
  if (key === "director") return "/director";
  if (key === "admin") return "/admin";
  if (key === "examiner") return "/examiner";
  return "/login";
}

