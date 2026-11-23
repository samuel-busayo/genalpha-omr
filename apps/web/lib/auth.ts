import { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import { resolveTenant } from "@/lib/tenant";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
        subdomain: { label: "Subdomain", type: "text" },
        campusId: { label: "Campus ID", type: "text" },
        isControlRoom: { label: "Is Control Room", type: "text" },
      },
      async authorize(credentials) {
        if (!credentials?.email || !credentials?.password) {
          throw new Error("Missing email or password");
        }

        const identifier = credentials.email.trim();
        const subdomain = credentials.subdomain?.trim() || null;
        const requestedCampusId = (credentials as any).campusId?.trim() || null;
        const isControlRoomLogin = String((credentials as any).isControlRoom || "") === "true";

        let user: any = null;

        if (subdomain && !isControlRoomLogin) {
          const tenant = await resolveTenant(subdomain);

          if (!tenant) {
            console.warn(`[auth] Subdomain "${subdomain}" not found in system.`);
            throw new Error("Invalid school portal subdomain");
          }

          if (tenant.type === "GROUP") {
            const groupId = tenant.group.id;
            const isEmail = identifier.includes("@");

            // 1. Check if user is a School Director for this group
            if (isEmail) {
              const directorUser = await prisma.user.findFirst({
                where: {
                  email: { equals: identifier, mode: "insensitive" },
                  role: "DIRECTOR",
                  directorProfile: { groupId },
                },
                include: {
                  directorProfile: true,
                  school: true,
                },
              });

              if (directorUser) {
                user = directorUser;
              }
            }

            // 2. If not a director, user must be a campus-scoped user (Admin or Examiner)
            if (!user) {
              let targetCampusId = requestedCampusId;

              if (!targetCampusId) {
                if (tenant.campuses.length === 1 && tenant.campuses[0]) {
                  targetCampusId = tenant.campuses[0].id;
                } else if (tenant.campuses.length > 1) {
                  throw new Error("Please select your campus to sign in.");
                } else {
                  throw new Error("This institution has not yet provisioned an active campus.");
                }
              }

              const validCampus = tenant.campuses.find((c) => c.id === targetCampusId);
              if (!validCampus) {
                throw new Error("Invalid campus selection for this institution.");
              }

              if (isEmail) {
                user = await prisma.user.findFirst({
                  where: {
                    email: { equals: identifier, mode: "insensitive" },
                    schoolId: targetCampusId,
                  },
                  include: {
                    school: true,
                    adminProfile: true,
                    examinerProfile: true,
                  },
                });
              } else {
                // Check ExaminerCode within target campus
                const examinerProfile = await prisma.examinerProfile.findFirst({
                  where: {
                    examinerCode: { equals: identifier, mode: "insensitive" },
                    schoolId: targetCampusId,
                  },
                  include: {
                    user: {
                      include: {
                        school: true,
                        adminProfile: true,
                        examinerProfile: true,
                      },
                    },
                  },
                });

                if (examinerProfile) {
                  user = examinerProfile.user;
                }
              }
            }
          } else if (tenant.type === "CAMPUS_DIRECT") {
            const campusId = tenant.school.id;
            const groupId = tenant.group?.id;

            if (identifier.includes("@") && groupId) {
              const directorUser = await prisma.user.findFirst({
                where: {
                  email: { equals: identifier, mode: "insensitive" },
                  role: "DIRECTOR",
                  directorProfile: { groupId },
                },
                include: {
                  directorProfile: true,
                  school: true,
                },
              });
              if (directorUser) user = directorUser;
            }

            if (!user) {
              user = await prisma.user.findFirst({
                where: {
                  email: { equals: identifier, mode: "insensitive" },
                  schoolId: campusId,
                },
                include: {
                  school: true,
                  adminProfile: true,
                  examinerProfile: true,
                },
              });

              if (!user) {
                const examinerProfile = await prisma.examinerProfile.findFirst({
                  where: {
                    examinerCode: { equals: identifier, mode: "insensitive" },
                    schoolId: campusId,
                  },
                  include: {
                    user: {
                      include: {
                        school: true,
                        adminProfile: true,
                        examinerProfile: true,
                      },
                    },
                  },
                });
                if (examinerProfile) {
                  user = examinerProfile.user;
                }
              }
            }
          } else {
            // Single-Campus School login
            user = await prisma.user.findFirst({
              where: {
                email: { equals: identifier, mode: "insensitive" },
                school: { subdomain: { equals: subdomain, mode: "insensitive" } },
              },
              include: {
                school: true,
                adminProfile: true,
                examinerProfile: true,
              },
            });

            if (!user) {
              const examinerProfile = await prisma.examinerProfile.findFirst({
                where: {
                  examinerCode: { equals: identifier, mode: "insensitive" },
                  school: { subdomain: { equals: subdomain, mode: "insensitive" } },
                },
                include: {
                  user: {
                    include: {
                      school: true,
                      adminProfile: true,
                      examinerProfile: true,
                    },
                  },
                },
              });
              if (examinerProfile) {
                user = examinerProfile.user;
              }
            }
          }
        } else {
          // Global path (Control Room / root domain without subdomain — SUPERADMIN ONLY)
          user = await prisma.user.findFirst({
            where: { email: { equals: identifier, mode: "insensitive" } },
            include: {
              school: true,
              adminProfile: true,
              directorProfile: true,
              examinerProfile: true,
            },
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

        // Update lastLoginAt asynchronously
        prisma.user.update({
          where: { id: user.id },
          data: { lastLoginAt: new Date() },
        }).catch(() => {});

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
