import { prisma } from "@/lib/db";

// Reserved subdomains that can never be used by a school or group
export const RESERVED_SUBDOMAINS = new Set([
  "www",
  "api",
  "admin",
  "control-room",
  "demo",
  "login",
  "register",
  "app",
  "super",
  "portal",
  "status",
  "mail",
  "cbt",
  "docs",
  "staging",
  "dev",
  "test",
  "localhost",
]);

/**
 * Validates whether a candidate subdomain is available globally
 * across both SchoolGroup and School namespaces.
 */
export async function isSubdomainAvailable(subdomain: string): Promise<{ available: boolean; reason?: string }> {
  const clean = (subdomain || "").trim().toLowerCase();

  if (!clean || clean.length < 3) {
    return { available: false, reason: "Subdomain must be at least 3 characters." };
  }

  if (!/^[a-z0-9-]+$/.test(clean)) {
    return { available: false, reason: "Subdomain can only contain lowercase letters, numbers, and hyphens." };
  }

  if (clean.startsWith("-") || clean.endsWith("-")) {
    return { available: false, reason: "Subdomain cannot start or end with a hyphen." };
  }

  if (RESERVED_SUBDOMAINS.has(clean)) {
    return { available: false, reason: "This subdomain is reserved by the platform." };
  }

  // Check SchoolGroup
  const existingGroup = await (prisma as any).schoolGroup.findFirst({
    where: { subdomain: { equals: clean, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingGroup) {
    return { available: false, reason: "Subdomain is already taken." };
  }

  // Check School
  const existingSchool = await (prisma as any).school.findFirst({
    where: { subdomain: { equals: clean, mode: "insensitive" } },
    select: { id: true },
  });
  if (existingSchool) {
    return { available: false, reason: "Subdomain is already taken." };
  }

  return { available: true };
}

export type TenantResolution =
  | {
      type: "GROUP";
      group: {
        id: string;
        name: string;
        subdomain: string;
        email: string | null;
        logoUrl: string | null;
        themePrimary: string | null;
        themeSecondary: string | null;
        status: string;
        suspensionReason: string | null;
        maxCampuses: number;
      };
      campuses: Array<{
        id: string;
        name: string;
        campusName: string | null;
        subdomain: string;
        status: string;
      }>;
    }
  | {
      type: "CAMPUS_DIRECT";
      school: any;
      group: any;
    }
  | {
      type: "SINGLE_SCHOOL";
      school: any;
    }
  | null;

/**
 * Resolves the tenant context given a subdomain from the request header.
 */
export async function resolveTenant(subdomain: string): Promise<TenantResolution> {
  const clean = (subdomain || "").trim().toLowerCase();
  if (!clean) return null;

  // 1. Check if this is a SchoolGroup root subdomain
  const group = await (prisma as any).schoolGroup.findFirst({
    where: { subdomain: { equals: clean, mode: "insensitive" } },
    include: {
      campuses: {
        where: { status: "ACTIVE" },
        select: {
          id: true,
          name: true,
          campusName: true,
          subdomain: true,
          status: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (group) {
    return {
      type: "GROUP",
      group: {
        id: group.id,
        name: group.name,
        subdomain: group.subdomain,
        email: group.email,
        logoUrl: group.logoUrl,
        themePrimary: group.themePrimary,
        themeSecondary: group.themeSecondary,
        status: group.status,
        suspensionReason: group.suspensionReason,
        maxCampuses: group.maxCampuses,
      },
      campuses: group.campuses,
    };
  }

  // 2. Check if this is a School subdomain
  const school = await (prisma as any).school.findFirst({
    where: { subdomain: { equals: clean, mode: "insensitive" } },
    include: {
      group: true,
    },
  });

  if (school) {
    if (school.groupId && school.group) {
      return {
        type: "CAMPUS_DIRECT",
        school,
        group: school.group,
      };
    }
    return {
      type: "SINGLE_SCHOOL",
      school,
    };
  }

  return null;
}

export interface UnifiedTenantInfo {
  type: "GROUP" | "CAMPUS_DIRECT" | "SINGLE_SCHOOL";
  id: string;
  name: string;
  subdomain: string;
  logoUrl: string | null;
  themePrimary: string | null;
  themeSecondary: string | null;
  status: string;
  suspensionReason: string | null;
  campuses: Array<{
    id: string;
    name: string;
    campusName: string | null;
    subdomain?: string;
    status?: string;
  }>;
}

/**
 * Extracts unified flat tenant branding and campus list from any TenantResolution
 */
export function getTenantInfo(tenant: TenantResolution): UnifiedTenantInfo | null {
  if (!tenant) return null;
  if (tenant.type === "GROUP") {
    return {
      type: "GROUP",
      id: tenant.group.id,
      name: tenant.group.name,
      subdomain: tenant.group.subdomain,
      logoUrl: tenant.group.logoUrl,
      themePrimary: tenant.group.themePrimary,
      themeSecondary: tenant.group.themeSecondary,
      status: tenant.group.status,
      suspensionReason: tenant.group.suspensionReason,
      campuses: tenant.campuses,
    };
  }
  if (tenant.type === "CAMPUS_DIRECT") {
    return {
      type: "CAMPUS_DIRECT",
      id: tenant.school.id,
      name: tenant.group?.name || tenant.school.name,
      subdomain: tenant.school.subdomain || tenant.group?.subdomain || "",
      logoUrl: tenant.group?.logoUrl || tenant.school.logoUrl,
      themePrimary: tenant.group?.themePrimary || tenant.school.themePrimary,
      themeSecondary: tenant.group?.themeSecondary || tenant.school.themeSecondary,
      status: tenant.school.status,
      suspensionReason: tenant.school.suspensionReason || null,
      campuses: [{
        id: tenant.school.id,
        name: tenant.school.name,
        campusName: tenant.school.campusName,
        subdomain: tenant.school.subdomain,
        status: tenant.school.status
      }],
    };
  }
  return {
    type: "SINGLE_SCHOOL",
    id: tenant.school.id,
    name: tenant.school.name,
    subdomain: tenant.school.subdomain,
    logoUrl: tenant.school.logoUrl,
    themePrimary: tenant.school.themePrimary,
    themeSecondary: tenant.school.themeSecondary,
    status: tenant.school.status,
    suspensionReason: tenant.school.suspensionReason || null,
    campuses: [{
      id: tenant.school.id,
      name: tenant.school.name,
      campusName: null,
      subdomain: tenant.school.subdomain,
      status: tenant.school.status
    }],
  };
}

