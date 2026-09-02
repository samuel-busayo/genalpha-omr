// ============================================================
// StudentWorkspaceScreen — Individual Student Examiner Workspace
// ============================================================

import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  SafeAreaView,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, User, Camera, Edit3, CheckCircle2 } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { StudentRecord, PackageRecord } from '@/types/workspace';
import { navigateCommand } from '@/commands/NavigateCommand';

export default function StudentWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [pkg, setPkg] = useState<PackageRecord | null>(null);

  useEffect(() => {
    if (id) {
      studentRepository.getById(id).then((std) => {
        setStudent(std);
        if (std) {
          packageRepository.getById(std.packageId).then(setPkg);
        }
      });
    }
  }, [id]);

  if (!student) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.onSurface, textAlign: 'center', marginTop: 40 }}>Loading student workspace...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/packages')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          STUDENT WORKSPACE
        </Text>
      </View>

      <ScrollView style={styles.content}>
        {/* Student Profile Banner */}
        <Card style={styles.profileCard} outlined>
          <View style={styles.profileRow}>
            <View style={[styles.photoPlaceholder, { backgroundColor: colors.primary }]}>
              <User size={32} color={colors.onPrimary} />
            </View>
            <View style={styles.profileInfo}>
              <StatusChip
                label={student.status.toUpperCase()}
                status={student.status === 'completed' ? 'success' : student.status === 'in_progress' ? 'warning' : 'info'}
              />
              <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {student.name}
              </Text>
              <Text style={[styles.rollText, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Roll No: {student.rollNumber} • Admission: {student.admissionNumber}
              </Text>
              <Text style={[styles.omrText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                OMR Unique ID: {student.omrId}
              </Text>
            </View>
          </View>
        </Card>

        {/* Exam Metadata */}
        {pkg && (
          <Card style={styles.examCard} outlined>
            <Text style={[styles.examCardTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
              Associated Examination Package
            </Text>
            <Text style={[styles.examName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {pkg.title}
            </Text>
            <Text style={[styles.examMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Class: {pkg.className} • Subject: {pkg.subject} • Mode: {pkg.optionMode}
            </Text>
          </Card>
        )}

        {/* Action Controls (Disabled placeholders for Phase M4) */}
        <View style={styles.actionSection}>
          <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
            EXAMINER WORKSPACE ACTIONS
          </Text>

          <Button
            label="Start Scanning OMR Sheet (Disabled in M4)"
            icon={<Camera size={18} color={colors.onPrimary} />}
            onPress={() => navigateCommand.execute('/scanner')}
            style={styles.actionBtn}
          />

          <Button
            label="Open Manual Review Workspace (Disabled in M4)"
            variant="outlined"
            icon={<Edit3 size={18} color={colors.primary} />}
            onPress={() => navigateCommand.execute('/review')}
            style={styles.actionBtn}
          />

          <Button
            label="Examiner Notes & Exceptions"
            variant="secondary"
            onPress={() => navigateCommand.execute(`/exam/${pkg?.id ?? 'default'}`)}
            style={styles.actionBtn}
          />
        </View>

        {/* Activity & History Log */}
        <Card style={styles.historyCard} outlined>
          <Text style={[styles.historyHeader, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
            Student Workspace Audit History
          </Text>

          <View style={styles.historyItem}>
            <CheckCircle2 size={16} color={colors.success} />
            <View style={styles.historyTextGroup}>
              <Text style={[styles.historyTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                Student Workspace Loaded
              </Text>
              <Text style={[styles.historyDate, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Ready for examiner verification
              </Text>
            </View>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  backBtn: {
    padding: 4,
  },
  topHeaderTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  content: {
    padding: 16,
  },
  profileCard: {
    padding: 16,
    marginBottom: 16,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  photoPlaceholder: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 16,
  },
  profileInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginTop: 4,
  },
  rollText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  omrText: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
  },
  examCard: {
    padding: 16,
    marginBottom: 16,
  },
  examCardTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  examName: {
    fontSize: TYPOGRAPHY.bodyLarge.fontSize,
  },
  examMeta: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  actionSection: {
    marginBottom: 20,
    gap: 10,
  },
  sectionTitle: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  actionBtn: {
    width: '100%',
  },
  historyCard: {
    padding: 16,
  },
  historyHeader: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    marginBottom: 12,
  },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  historyTextGroup: {
    flex: 1,
  },
  historyTitle: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
  },
  historyDate: {
    fontSize: 11,
  },
});
