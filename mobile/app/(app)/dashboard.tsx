// ============================================================
// DashboardScreen — Operational Command Center for Examiners
// ============================================================

import React, { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Text, TouchableOpacity } from 'react-native';
import {
  BookOpen,
  CheckCircle,
  Clock,
  HardDrive,
  ArrowRight,
  FolderOpen,
  Camera,
  Edit3,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  Smartphone,
} from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { useAuthStore } from '@/store/authStore';
import { usePackageStore } from '@/store/packageStore';
import { useWorkspaceStore } from '@/store/workspaceStore';
import { useProductivityStore } from '@/store/productivityStore';
import { useConnectivity } from '@/hooks/useConnectivity';

import { DashboardLayout } from '@/components/layout/DashboardLayout';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { CircularProgress } from '@/components/charts';
import { FadeIn, ScaleIn } from '@/components/motion';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';

import { dashboardWorkflow } from '@/workflows/DashboardWorkflow';
import { resumePackageCommand } from '@/commands/ResumePackageCommand';
import { navigateCommand } from '@/commands/NavigateCommand';
import { storageService, StorageBreakdown } from '@/services/StorageService';

export default function DashboardScreen() {
  const { colors, schoolName } = useTheme();
  const session = useAuthStore((state) => state.session);
  const packages = usePackageStore((state) => state.packages);
  const resumeState = useWorkspaceStore((state) => state.resumeState);
  const recentActivities = useWorkspaceStore((state) => state.recentActivities);
  const metrics = useProductivityStore((state) => state.metrics);
  const { isOnline } = useConnectivity();

  const [storageInfo, setStorageInfo] = useState<StorageBreakdown | null>(null);

  useEffect(() => {
    dashboardWorkflow.loadDashboardData();
    storageService.getStorageBreakdown().then(setStorageInfo);
  }, []);

  const totalDownloaded = packages.length;
  const completedPackages = packages.filter((p) => p.status === 'completed' || p.status === 'synced').length;
  const pendingPackages = packages.filter((p) => p.status === 'in_progress' || p.status === 'ready').length;

  const todayDate = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <DashboardLayout>
      <ScrollView style={[styles.container, { backgroundColor: colors.background }]} showsVerticalScrollIndicator={false}>
        <View style={styles.content}>
          {/* ─── SECTION 1: WELCOME HEADER ───────────────────────────────────── */}
          <FadeIn>
            <Card style={styles.welcomeCard} outlined>
              <View style={styles.welcomeHeaderRow}>
                <View style={styles.avatarCircle}>
                  <Text style={[styles.avatarText, { color: colors.onPrimary, fontFamily: FONT_FAMILY.bold }]}>
                    {session?.fullName?.charAt(0) ?? 'E'}
                  </Text>
                </View>
                <View style={styles.welcomeInfo}>
                  <Text style={[styles.greetingText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                    {todayDate.toUpperCase()}
                  </Text>
                  <Text style={[styles.examinerName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                    Welcome back, {session?.fullName ?? 'Examiner'}
                  </Text>
                  <Text style={[styles.schoolSubtitle, { color: colors.primary, fontFamily: FONT_FAMILY.semiBold }]}>
                    {schoolName ?? 'GenAlpha OMR Platform'}
                  </Text>
                </View>
              </View>

              <View style={[styles.statusDivider, { backgroundColor: colors.outlineVariant }]} />

              <View style={styles.chipRow}>
                <View style={[styles.metaChip, { backgroundColor: colors.surfaceContainer }]}>
                  {isOnline ? <Wifi size={14} color={colors.success} /> : <WifiOff size={14} color={colors.error} />}
                  <Text style={[styles.metaChipText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                    {isOnline ? 'Online' : 'Offline Mode'}
                  </Text>
                </View>

                <View style={[styles.metaChip, { backgroundColor: colors.surfaceContainer }]}>
                  <Smartphone size={14} color={colors.primary} />
                  <Text style={[styles.metaChipText, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                    Trusted Examiner Device
                  </Text>
                </View>
              </View>
            </Card>
          </FadeIn>

          {/* ─── SECTION 2: CONTINUE WORKING (RESUME CARD) ────────────────── */}
          {resumeState && (
            <ScaleIn>
              <View style={styles.sectionHeader}>
                <Sparkles size={18} color={colors.primary} />
                <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
                  CONTINUE WORKING
                </Text>
              </View>

              <Card style={[styles.resumeCard, { borderColor: colors.primary, backgroundColor: colors.surface }]} outlined>
                <View style={styles.resumeTop}>
                  <View style={styles.resumeInfo}>
                    <StatusChip label="IN PROGRESS" status="warning" />
                    <Text style={[styles.resumeExamTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                      {resumeState.packageRecord.title}
                    </Text>
                    <Text style={[styles.resumeMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                      {resumeState.packageRecord.className} • {resumeState.packageRecord.subject}
                    </Text>
                    <Text style={[styles.resumeLastStudent, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                      Last Student: {resumeState.lastStudent.name} (Roll #{resumeState.lastStudent.rollNumber})
                    </Text>
                  </View>

                  <View style={styles.ringWrapper}>
                    <CircularProgress progress={resumeState.completionPercent / 100} size={72} strokeWidth={6} />
                  </View>
                </View>

                <Button
                  label="Resume Marking Workflow"
                  icon={<ArrowRight size={18} color={colors.onPrimary} />}
                  iconPosition="right"
                  onPress={() => resumePackageCommand.execute()}
                  style={styles.resumeBtn}
                />
              </Card>
            </ScaleIn>
          )}

          {/* ─── SECTION 3: QUICK STATISTICS ─────────────────────────────────── */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              EXAMINER METRICS & OVERVIEW
            </Text>
          </View>

          <View style={styles.statsGrid}>
            <Card style={styles.statCard} outlined>
              <View style={styles.statIconRow}>
                <BookOpen size={20} color={colors.primary} />
                <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {totalDownloaded}
                </Text>
              </View>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Downloaded Packages
              </Text>
            </Card>

            <Card style={styles.statCard} outlined>
              <View style={styles.statIconRow}>
                <CheckCircle size={20} color={colors.success} />
                <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {completedPackages}
                </Text>
              </View>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Completed Exams
              </Text>
            </Card>

            <Card style={styles.statCard} outlined>
              <View style={styles.statIconRow}>
                <Clock size={20} color={colors.warning} />
                <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {pendingPackages}
                </Text>
              </View>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Pending Packages
              </Text>
            </Card>

            <Card style={styles.statCard} outlined>
              <View style={styles.statIconRow}>
                <HardDrive size={20} color={colors.info} />
                <Text style={[styles.statValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                  {metrics.streakDays} Days
                </Text>
              </View>
              <Text style={[styles.statLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Productivity Streak
              </Text>
            </Card>
          </View>

          {/* ─── SECTION 4: QUICK ACTIONS ─────────────────────────────────────── */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              QUICK ACTIONS
            </Text>
          </View>

          <View style={styles.actionGrid}>
            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.outline }]}
              onPress={() => navigateCommand.execute('/packages')}
              activeOpacity={0.7}
            >
              <FolderOpen size={24} color={colors.primary} />
              <Text style={[styles.actionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                Open Packages
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.outline }]}
              onPress={() => navigateCommand.execute('/scanner')}
              activeOpacity={0.7}
            >
              <Camera size={24} color={colors.onSurfaceVariant} />
              <Text style={[styles.actionLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Scanner (M7)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.outline }]}
              onPress={() => navigateCommand.execute('/review')}
              activeOpacity={0.7}
            >
              <Edit3 size={24} color={colors.onSurfaceVariant} />
              <Text style={[styles.actionLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                Review (M8)
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.outline }]}
              onPress={() => navigateCommand.execute('/settings')}
              activeOpacity={0.7}
            >
              <Settings size={24} color={colors.primary} />
              <Text style={[styles.actionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                Settings
              </Text>
            </TouchableOpacity>
          </View>

          {/* ─── STORAGE & RECENT ACTIVITY ───────────────────────────────────── */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              STORAGE & RECENT ACTIVITY
            </Text>
          </View>

          <Card style={styles.storageCard} outlined>
            <View style={styles.storageHeader}>
              <HardDrive size={18} color={colors.primary} />
              <Text style={[styles.storageTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                Offline Storage Monitor
              </Text>
              <Text style={[styles.storageBytes, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                {storageInfo ? `${(storageInfo.totalUsedBytes / (1024 * 1024)).toFixed(1)} MB Used` : 'Calculating...'}
              </Text>
            </View>

            <View style={[styles.storageBar, { backgroundColor: colors.surfaceVariant }]}>
              <View
                style={[
                  styles.storageFill,
                  { backgroundColor: colors.primary, width: `${storageInfo?.usedPercentage ?? 25}%` },
                ]}
              />
            </View>
          </Card>

          {recentActivities.length > 0 && (
            <Card style={styles.activityCard} outlined>
              <Text style={[styles.activityHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                Recent Examiner Timeline
              </Text>
              {recentActivities.slice(0, 4).map((act) => (
                <View key={act.id} style={[styles.activityItem, { borderBottomColor: colors.outlineVariant }]}>
                  <View style={[styles.activityDot, { backgroundColor: colors.primary }]} />
                  <View style={styles.activityTextGroup}>
                    <Text style={[styles.activityTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                      {act.title}
                    </Text>
                    <Text style={[styles.activityDesc, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                      {act.description}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          )}
        </View>
      </ScrollView>
    </DashboardLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingBottom: 40,
  },
  welcomeCard: {
    padding: 16,
    marginBottom: 20,
  },
  welcomeHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#570013',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  avatarText: {
    fontSize: 20,
  },
  welcomeInfo: {
    flex: 1,
  },
  greetingText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  examinerName: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  schoolSubtitle: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  statusDivider: {
    height: 1,
    marginVertical: 12,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: RADIUS.full,
  },
  metaChipText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
  },
  resumeCard: {
    padding: 16,
    marginBottom: 20,
    borderWidth: 2,
  },
  resumeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  resumeInfo: {
    flex: 1,
    marginRight: 12,
  },
  resumeExamTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginTop: 6,
  },
  resumeMeta: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  resumeLastStudent: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 8,
  },
  ringWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  resumeBtn: {
    width: '100%',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    width: '48%',
    padding: 14,
  },
  statIconRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 22,
  },
  statLabel: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  actionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  actionBtn: {
    width: '48%',
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    alignItems: 'center',
    gap: 8,
  },
  actionLabel: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  storageCard: {
    padding: 16,
    marginBottom: 16,
  },
  storageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  storageTitle: {
    flex: 1,
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  storageBytes: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  storageBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  storageFill: {
    height: '100%',
    borderRadius: 4,
  },
  activityCard: {
    padding: 16,
  },
  activityHeaderTitle: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    marginBottom: 12,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: 0.5,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
    marginRight: 10,
  },
  activityTextGroup: {
    flex: 1,
  },
  activityTitle: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  activityDesc: {
    fontSize: 11,
    marginTop: 2,
  },
});
