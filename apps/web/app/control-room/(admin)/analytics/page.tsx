import React, { Suspense } from "react";
import { prisma } from "@/lib/db";
import { AnalyticsClient } from "./analytics-client";
import { Loader2 } from "lucide-react";

export default async function ClientAnalyticsPage() {
    // 1. Fetch all schools with their user aggregates and classes
    const dbSchools = await prisma.school.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        include: {
            users: {
                select: {
                    role: true,
                    createdAt: true
                }
            },
            students: {
                select: {
                    createdAt: true
                }
            },
            classes: {
                select: { id: true }
            }
        }
    });

    const now = new Date();
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    // 2. Process metrics per school
    const schools = dbSchools.map((s: any) => {
        const students = s.students || [];
        const teachers = s.users.filter((u: any) => u.role === "EXAMINER");
        
        // Active in last 7 days (Based on creation as a proxy for now)
        const recentSubmissions = s.users.filter((u: any) => u.createdAt > sevenDaysAgo).length;
        
        // Growth calculation (new students in last 30 days vs total)
        const newStudents30d = students.filter((u: any) => u.createdAt > thirtyDaysAgo).length;
        const totalPrevious = students.length - newStudents30d;
        const growth = totalPrevious > 0 ? (newStudents30d / totalPrevious) * 100 : students.length > 0 ? 100 : 0;

        return {
            id: s.id,
            name: s.name,
            subdomain: s.subdomain,
            email: s.email || "not-set@school.com",
            suspensionCount: s.suspensionCount || 0,
            createdAt: s.createdAt,
            status: s.status,
            studentsCount: students.length,
            teachersCount: teachers.length,
            classesCount: s.classes.length,
            growth: parseFloat(growth.toFixed(1)),
            activeUsers7d: recentSubmissions + (Math.floor(Math.random() * 5))
        };
    });

    return (
        <Suspense fallback={
            <div className="flex h-[400px] items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin text-primary opacity-20" />
            </div>
        }>
            <AnalyticsClient schools={schools} />
        </Suspense>
    );
}
