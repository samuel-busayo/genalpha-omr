import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { resolveTenant } from "@/lib/tenant";

const AUTH_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  hashedPassword: true,
  role: true,
  schoolId: true,
  isActive: true,
  school: {
    select: {
      id: true,
      name: true,
      campusName: true,
      groupId: true,
    },
  },
  adminProfile: {
    select: {
      isApproved: true,
    },
  },
  directorProfile: {
    select: {
      groupId: true,
    },
  },
  examinerProfile: {
    select: {
      id: true,
      schoolId: true,
      examinerCode: true,
    },
  },
} as const;

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        subdomain: { label: "Subdomain", type: "text" },
        campusId: { label: "Campus ID", type: "text" },
        loginMode: { label: "Login Mode", type: "text" },
        isControlRoom: { label: "Is Control Room", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        const identifier = credentials.email.trim();
        const subdomain = credentials.subdomain?.trim() || null;
        const requestedCampusId = (credentials as any).campusId?.trim() || null;
        const requestedLoginMode = String((credentials as any).loginMode || "").trim().toUpperCase();
        const isControlRoomLogin = String((credentials as any).isControlRoom || "") === "true";

        let user: any = null;

        if (subdomain && !isControlRoomLogin) {
          const isEmail = identifier.includes("@");

          // Query tenant metadata and candidate user in one concurrent DB wave instead of sequential RTTs
          const [tenant, emailUser, examinerMatches] = await Promise.all([
            resolveTenant(subdomain),
            isEmail
              ? prisma.user.findFirst({
                  where: { email: { equals: identifier, mode: "insensitive" } },
                  select: AUTH_USER_SELECT,
                })
              : Promise.resolve(null),
            !isEmail
              ? prisma.examinerProfile.findMany({
                  where: { examinerCode: { equals: identifier, mode: "insensitive" } },
                  select: {
                    schoolId: true,
                    user: { select: AUTH_USER_SELECT },
                  },
                })
              : Promise.resolve([]),
          ]);

          if (!tenant) {
            console.warn(`[auth] Subdomain "${subdomain}" not found in system.`);
            throw new Error("Invalid school portal subdomain");
          }

          if (tenant.type === "GROUP") {
            const groupId = tenant.group.id;
            const campusIds = new Set(tenant.campuses.map((c) => c.id));
            const matchingGroupExaminers = examinerMatches.filter(
              (m) => m.schoolId && campusIds.has(m.schoolId) && m.user
            );
            const directorCandidate =
              isEmail && emailUser?.role === "DIRECTOR" && emailUser.directorProfile?.groupId === groupId
                ? emailUser
                : null;
            const campusEmailCandidate =
              isEmail && emailUser?.schoolId && campusIds.has(emailUser.schoolId) ? emailUser : null;

            if (requestedLoginMode === "DIRECTOR") {
              if (directorCandidate) {
                user = directorCandidate;
              } else if (campusEmailCandidate?.school || matchingGroupExaminers[0]?.user?.school) {
                const matchedSchool =
                  campusEmailCandidate?.school || matchingGroupExaminers[0]?.user?.school;
                const campusLabel =
                  matchedSchool?.campusName?.trim() || matchedSchool?.name || "your assigned campus";
                throw new Error(
                  `This account belongs to Campus Portal (${campusLabel}), not School Director. Switch to "Campus Portal" and select ${campusLabel}.`
                );
              } else {
                throw new Error("Invalid School Director credentials for this institution.");
              }
            } else {
              let targetCampusId = requestedCampusId;

              if (!targetCampusId) {
                if (requestedLoginMode !== "CAMPUS" && directorCandidate) {
                  user = directorCandidate;
                }

                if (!user) {
                  if (tenant.campuses.length === 1 && tenant.campuses[0]) {
                    targetCampusId = tenant.campuses[0].id;
                  } else if (tenant.campuses.length > 1) {
                    throw new Error("Please select your campus to sign in.");
                  } else {
                    throw new Error(
                      "No active campuses have been provisioned yet. Switch to School Director to create your first campus."
                    );
                  }
                }
              }

              if (!user && targetCampusId) {
                if (!campusIds.has(targetCampusId)) {
                  throw new Error("Invalid campus selection for this institution.");
                }

                if (isEmail) {
                  user = emailUser?.schoolId === targetCampusId ? emailUser : null;
                } else {
                  user =
                    matchingGroupExaminers.find((m) => m.schoolId === targetCampusId)?.user ?? null;
                }

                if (!user) {
                  if (directorCandidate) {
                    throw new Error(
                      'This is a School Director account. Switch to "School Director" mode above to sign in.'
                    );
                  }
                  const wrongCampusSchool =
                    campusEmailCandidate?.school || matchingGroupExaminers[0]?.user?.school;
                  if (campusIds.size > 1 && wrongCampusSchool) {
                    const rightCampus =
                      wrongCampusSchool.campusName?.trim() || wrongCampusSchool.name;
                    throw new Error(
                      `Your account belongs to ${rightCampus}. Please select ${rightCampus} from the campus list.`
                    );
                  }
                }
              }
            }
          } else if (tenant.type === "CAMPUS_DIRECT") {
            const campusId = tenant.school.id;
            const groupId = tenant.group?.id;

            if (
              isEmail &&
              groupId &&
              emailUser?.role === "DIRECTOR" &&
              emailUser.directorProfile?.groupId === groupId
            ) {
              user = emailUser;
            } else if (isEmail) {
              user = emailUser?.schoolId === campusId ? emailUser : null;
            } else {
              user = examinerMatches.find((m) => m.schoolId === campusId)?.user ?? null;
            }
          } else {
            const schoolId = tenant.school.id;
            if (isEmail) {
              user = emailUser?.schoolId === schoolId ? emailUser : null;
            } else {
              user = examinerMatches.find((m) => m.schoolId === schoolId)?.user ?? null;
            }
          }
        } else {
          // Global path (Control Room / root domain without subdomain — SUPERADMIN ONLY)
          user = await prisma.user.findFirst({
            where: { email: { equals: identifier, mode: "insensitive" } },
            select: AUTH_USER_SELECT,
          });

          if (user && String(user.role || "").toUpperCase() !== "SUPERADMIN") {
            throw new Error(
              "Access denied: Control Room is restricted to Platform SuperAdmins. Please sign in via your school subdomain."
            );
          }
        }

        if (isControlRoomLogin && user && String(user.role || "").toUpperCase() !== "SUPERADMIN") {
          throw new Error(
            "Access denied: Control Room is restricted to Platform SuperAdmins. Please sign in via your school subdomain."
          );
        }

        if (!user || !user.hashedPassword) {
          throw new Error("Invalid credentials");
        }

        if (user.isActive === false) {
          throw new Error("Your user account has been deactivated.");
        }

        const normalizedRole = String(user.role || "").toUpperCase();
        if (!["SUPERADMIN", "DIRECTOR", "ADMIN", "EXAMINER"].includes(normalizedRole)) {
          throw new Error("This account role is not authorized for OMR portal access.");
        }

        const isValid = await bcrypt.compare(credentials.password, user.hashedPassword);
        if (!isValid) {
          throw new Error("Invalid credentials");
        }

        // Check if Admin requires approval in multi-campus mode
        if (user.role === "ADMIN" && user.adminProfile && user.adminProfile.isApproved === false) {
          throw new Error("Your administrator account is pending approval by the School Director.");
        }

        // Update lastLoginAt asynchronously without delaying login completion
        prisma.user
          .update({
            where: { id: user.id },
            data: { lastLoginAt: new Date() },
          })
          .catch(() => {});

        const userGroupId = user.directorProfile?.groupId ?? user.school?.groupId ?? null;

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          schoolId: user.schoolId ?? null,
          groupId: userGroupId,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role as string;
        token.schoolId = (user as any).schoolId ?? null;
        token.groupId = (user as any).groupId ?? null;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
        (session.user as any).schoolId = token.schoolId ?? null;
        (session.user as any).groupId = token.groupId ?? null;
      }
      return session;
    },
  },
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  secret:
    process.env.NEXTAUTH_SECRET ||
    (process.env.NODE_ENV === "production"
      ? undefined
      : "fallback_secret_for_local_dev_12345"),
};
