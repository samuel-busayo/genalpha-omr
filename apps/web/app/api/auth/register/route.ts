import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import bcrypt from "bcryptjs";
import { sendSchoolWelcomeEmail, sendDirectorWelcomeEmail } from "@/lib/email";
import { isSubdomainAvailable } from "@/lib/tenant";
import { encryptPassword, hashUserPassword } from "@/lib/password-vault";
import { formatServerError } from "@/lib/error-utils";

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
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const cleanSubdomain = String(subdomain)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "");

    const strongRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_\-+=])[A-Za-z\d@$!%*?&#^()_\-+=]{8,}$/;
    if (!strongRegex.test(password)) {
      return NextResponse.json(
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
      return NextResponse.json(
        { error: subCheck.reason || "Subdomain is unavailable" },
        { status: 400 }
      );
    }

    // 2. Check if email is already registered globally
    const existingUser = await prisma.user.findUnique({
      where: { email: email.trim().toLowerCase() },
    });

    if (existingUser) {
      return NextResponse.json({ error: "Email already in use" }, { status: 400 });
    }

    // 3. Hash & vault-encrypt password
    const hashedPassword = await hashUserPassword(password);
    const encryptedPassword = encryptPassword(password);

    const hostHeader = req.headers.get("host") || "localhost:3000";
    const isLocal = hostHeader.includes("localhost") || hostHeader.startsWith("127.");
    const localPort = hostHeader.includes(":") ? hostHeader.split(":")[1] : "3000";
    const rootDomain = process.env.NEXT_PUBLIC_ROOT_DOMAIN || "genalphaedtech.com";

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

      await sendDirectorWelcomeEmail({
        directorName: adminName.trim(),
        directorEmail: email.trim().toLowerCase(),
        institutionName: schoolName.trim(),
        subdomain: cleanSubdomain,
        loginUrl: portalUrl,
      }).catch(() => {});

      return NextResponse.json(
        {
          message: "GenAlpha OMR Multi-Campus Institutional Portal successfully provisioned!",
          portalUrl,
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

      await sendSchoolWelcomeEmail({
        adminName: adminName.trim(),
        adminEmail: email.trim().toLowerCase(),
        schoolName: schoolName.trim(),
        subdomain: cleanSubdomain,
        loginUrl: portalUrl,
      }).catch(() => {});

      return NextResponse.json(
        {
          message: "GenAlpha OMR School Portal successfully provisioned!",
          portalUrl,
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
      return NextResponse.json(
        { error: "Database connection failed (P1001). Please check DATABASE_URL in Vercel." },
        { status: 503 }
      );
    }
    if (msg.includes("does not exist in the current database") || msg.includes("P2021")) {
      return NextResponse.json(
        { error: "Database tables have not been initialized yet. Run `npx prisma db push` against Supabase." },
        { status: 503 }
      );
    }
    return NextResponse.json(
      { error: formatServerError(error, "Registration failed due to a server error. Please try again.") },
      { status: 500 }
    );
  }
}
