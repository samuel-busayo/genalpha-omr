import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

// TEMPORARY DEBUG ENDPOINT
// Usage: GET /api/debug-auth?id=EXM-001 or ?id=user@example.com
export async function GET(req: NextRequest) {
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const identifier = req.nextUrl.searchParams.get("id");
  if (!identifier) {
    return NextResponse.json({ error: "Pass ?id=<examinerCode or email>" }, { status: 400 });
  }

  // Step 1: email lookup
  const userByEmail = await prisma.user.findFirst({
    where: { email: { equals: identifier, mode: "insensitive" } },
    select: { id: true, email: true, role: true, schoolId: true }
  });

  // Step 2: examiner code lookup
  const examinerProfile = await prisma.examinerProfile.findFirst({
    where: { examinerCode: { equals: identifier, mode: "insensitive" } },
    select: {
      id: true,
      examinerCode: true,
      firstName: true,
      lastName: true,
      userId: true,
      user: { select: { id: true, email: true, role: true, hashedPassword: true } }
    }
  });

  return NextResponse.json({
    identifier,
    step1_emailLookup: userByEmail ?? null,
    step2_examinerCodeLookup: examinerProfile
      ? {
          profileId: examinerProfile.id,
          examinerCode: examinerProfile.examinerCode,
          name: `${examinerProfile.firstName} ${examinerProfile.lastName}`,
          linkedUserId: examinerProfile.userId,
          linkedUserEmail: examinerProfile.user?.email,
          linkedUserRole: examinerProfile.user?.role,
          hasHashedPassword: !!examinerProfile.user?.hashedPassword
        }
      : null
  });
}
