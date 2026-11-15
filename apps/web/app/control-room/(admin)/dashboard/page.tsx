import React from "react";
import { prisma } from "@/lib/db";
import { DashboardClient } from "./dashboard-client";
import { Role } from "@repo/db";

export default async function ControlRoomDashboard() {
    // 1. Fetch Global Metrics natively in standard SQL via Prisma
    const [totalSchools, totalStudents, totalTeachers] = await Promise.all([
        prisma.school.count({ where: { deletedAt: null } }),
        prisma.studentProfile.count(),
        prisma.user.count({ where: { role: Role.EXAMINER } }),
    ]);

    const metrics = {
        totalSchools,
        totalStudents,
        totalTeachers
    };

    // 2. Fetch the School list with aggregated sub-counts
    const dbSchools = await prisma.school.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
            users: {
                select: { role: true }
            },
            _count: {
                select: { students: true }
            },
            group: {
                select: {
                    id: true,
                    name: true,
                    subdomain: true,
                    maxCampuses: true
                }
            }
        }
    });

    // 3. Map to standard flat object for the client
    const schools = dbSchools.map((s: any) => {
        const users = s.users || [];
        const studentCount = s._count?.students ?? 0;
        const teacherCount = users.filter((u: any) => u.role === Role.EXAMINER).length;

        return {
            id: s.id,
            name: s.name,
            subdomain: s.subdomain || s.group?.subdomain || "",
            campusName: s.campusName || null,
            groupId: s.groupId || null,
            groupName: s.group?.name || null,
            groupSubdomain: s.group?.subdomain || null,
            groupMaxCampuses: s.group?.maxCampuses || null,
            registeredAt: s.createdAt,
            status: s.status,
            studentsCount: studentCount,
            teachersCount: teacherCount
        };
    });

    return <DashboardClient schools={schools} metrics={metrics} />;
}

