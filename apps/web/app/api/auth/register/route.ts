import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { sendSchoolWelcomeEmail, sendDirectorWelcomeEmail } from "@/lib/email";
import { isSubdomainAvailable } from "@/lib/tenant";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";
import { formatServerError } from "@/lib/error-utils";
import { OMR_CORS_HEADERS, omrJson, omrOptionsResponse } from "@/lib/omr-cors";

export async function OPTIONS() {
  return omrOptionsResponse();
}

export async function GET(req: NextRequest) {
  try {
    const raw = new URL(req.url).searchParams.get("subdomain") || "";
    const clean = raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");
    const check = await isSubdomainAvailable(clean);
    return omrJson({
      subdomain: clean,
      available: check.available,
      reason: check.reason || null,
    });
  } catch (error) {
    return omrJson(
      { available: false, reason: formatServerError(error, "Unable to verify subdomain.") },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const {
      campusType = "SINGLE",
      schoolName,
      subdomain,
      schoolEmail,
      adminName,
      adminRole,
      email,
      password,
    } = await req.json();

    if (!schoolName || !subdomain || !schoolEmail || !adminName || !email || !password) {
      return omrJson({ error: "Missing required fields" }, { status: 400 });
    }

    const cleanSubdomain = String(subdomain)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");

    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_\-+=])[A-Za-z\d@$!%*?&#^()_\-+=]{8,}$/;
    if (!strongRegex.test(password)) {
      return omrJson(
        {
          error:
            "Password must be at least 8 characters long, contain an uppercase letter, a lowercase letter, a number, and a special character.",
        },
        { status: 400 }
      );
    }

    // 1. Check if subdomain is available across both SchoolGroup and School namespaces
    const subCheck = await isSubdomainAvailable(cleanSubdomain);
    if (!subCheck.available) {
      return omrJson(
        { error: subCheck.reason || "Subdomain is unavailable" },
        { status: 400 }
      );
    }

    // 2. Check if email is already registered globally
    const existingUser = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (existingUser) {
      return omrJson({ error: "Email already in use" }, { status: 400 });
    }

    // 3. Hash & vault-encrypt password
    const hashedPassword = await hashUserPassword(password);
    const encryptedPassword = encryptPassword(password);

    const hostHeader = req.headers.get("host") || "localhost:3000";
    const isLocal = hostHeader.includes("localhost") || hostHeader.startsWith("127.");
    const localPort = hostHeader.includes(":") ? hostHeader.split(":")[1] : "3000";
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "omrtech.app";

    const portalUrl = isLocal
      ? `http://${cleanSubdomain}.localhost:${localPort}/login`
      : `https://${cleanSubdomain}.${rootDomain}/login`;

    if (campusType === "MULTI") {
      // ── Multi-Campus / Multi-Section Provisioning ──────────────────────────
      await prisma.$transaction(async (tx: any) => {
        const group = await tx.schoolGroup.create({
          data: {
            name: schoolName.trim(),
            subdomain: cleanSubdomain,
            email: schoolEmail.trim(),
            maxCampuses: 3,
            status: "ACTIVE",
          },
        });

        const directorUser = await tx.user.create({
          data: {
            name: adminName.trim(),
            email: email.trim().toLowerCase(),
            hashedPassword,
            encryptedPassword,
            role: "DIRECTOR",
            schoolId: null,
            mustChangePassword: false,
          },
        });

        await tx.directorProfile.create({
          data: {
            userId: directorUser.id,
            groupId: group.id,
            roleTitle: adminRole || "School Director",
          },
        });
      });

      const emailResult = await sendDirectorWelcomeEmail({
        directorName: adminName.trim(),
        directorEmail: email.trim().toLowerCase(),
        schoolEmail: schoolEmail.trim().toLowerCase(),
        institutionName: schoolName.trim(),
        subdomain: cleanSubdomain,
        loginUrl: portalUrl,
      }).catch((err) => ({ success: false, error: err?.message || "Email dispatch error" }));

      if (!emailResult?.success) {
        console.warn("[Register MULTI] Welcome email was not delivered:", emailResult?.error);
      }

      return omrJson(
        {
          message: "GenAlpha OMR Multi-Campus Institutional Portal successfully provisioned!",
          portalUrl,
          schoolName: schoolName.trim(),
          adminEmail: email.trim().toLowerCase(),
          subdomain: cleanSubdomain,
          campusType: "MULTI",
        },
        { status: 201 }
      );
    } else {
      // ── Single-Campus School Provisioning ───────────────────────────────────
      await prisma.$transaction(async (tx: any) => {
        const school = await tx.school.create({
          data: {
            name: schoolName.trim(),
            subdomain: cleanSubdomain,
            email: schoolEmail.trim(),
            onboardingCompleted: false,
            onboardingStep: 1,
            users: {
              create: {
                name: adminName.trim(),
                email: email.trim().toLowerCase(),
                hashedPassword,
                encryptedPassword,
                role: "ADMIN",
              },
            },
          },
          include: {
            users: true,
          },
        });

        const adminUser = school.users[0];
        if (adminUser) {
          await tx.adminProfile.create({
            data: {
              userId: adminUser.id,
              schoolId: school.id,
              roleTitle: adminRole || "Admin",
              isApproved: true,
            },
          });
        }
      });

      const emailResult = await sendSchoolWelcomeEmail({
        adminName: adminName.trim(),
        adminEmail: email.trim().toLowerCase(),
        schoolEmail: schoolEmail.trim().toLowerCase(),
        schoolName: schoolName.trim(),
        subdomain: cleanSubdomain,
        loginUrl: portalUrl,
      }).catch((err) => ({ success: false, error: err?.message || "Email dispatch error" }));

      if (!emailResult?.success) {
        console.warn("[Register SINGLE] Welcome email was not delivered:", emailResult?.error);
      }

      return omrJson(
        {
          message: "GenAlpha OMR School Portal successfully provisioned!",
          portalUrl,
          schoolName: schoolName.trim(),
          adminEmail: email.trim().toLowerCase(),
          subdomain: cleanSubdomain,
          campusType: "SINGLE",
        },
        { status: 201 }
      );
    }
  } catch (error: any) {
    console.error("Registration Setup Error:", error);
    const msg = String(error?.message || "");
    if (msg.includes("Can't reach database server") || msg.includes("P1001")) {
      return omrJson(
        { error: "Database connection failed (P1001). Please check DATABASE_URL in Vercel." },
        { status: 503 }
      );
    }
    if (msg.includes("does not exist in the current database") || msg.includes("P2021")) {
      return omrJson(
        { error: "Database tables have not been initialized yet. Run `npx prisma db push` against Supabase." },
        { status: 503 }
      );
    }
    return omrJson(
      { error: formatServerError(error, "Registration failed due to a server error. Please try again.") },
      { status: 500 }
    );
  }
}
