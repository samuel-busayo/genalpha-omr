// ============================================================
// PackageDetailScreen — Package Overview, Students Queue, Statistics & Metadata
// ============================================================

import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  FlatList,
  SafeAreaView,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, Search } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { packageService } from '@/services/PackageService';
import { studentWorkflow } from '@/workflows/StudentWorkflow';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { TextInput } from '@/components/core/Inputs';
import { StatusChip } from '@/components/core/Badges';
import { CircularProgress } from '@/components/charts';
import { TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { PackageRecord, StudentRecord, StudentStatus } from '@/types/workspace';
import { openStudentCommand } from '@/commands/OpenStudentCommand';
import { navigateCommand } from '@/commands/NavigateCommand';

type DetailTab = 'overview' | 'students' | 'statistics' | 'information';

export default function PackageDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [activeTab, setActiveTab] = useState<DetailTab>('overview');
  const [pkg, setPkg] = useState<PackageRecord | null>(null);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [studentQuery, setStudentQuery] = useState('');
  const [studentStatusFilter] = useState<StudentStatus | 'all'>('all');

  useEffect(() => {
    if (id) {
      packageService.getPackageDetail(id).then((res) => {
        setPkg(res.packageRecord);
        setStudents(res.students);
      });
    }
  }, [id]);

  if (!pkg) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.onSurface, textAlign: 'center', marginTop: 40 }}>Loading package...</Text>
      </SafeAreaView>
    );
  }

  const filteredStudents = studentWorkflow.getFilteredStudents(students, studentQuery, studentStatusFilter);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header Bar */}
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/packages')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]} numberOfLines={1}>
          {pkg.title}
        </Text>
      </View>

      {/* Tabs */}
      <View style={[styles.tabBar, { borderBottomColor: colors.outlineVariant }]}>
        {(['overview', 'students', 'statistics', 'information'] as DetailTab[]).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => setActiveTab(tab)}
            style={[
              styles.tabItem,
              { borderBottomColor: activeTab === tab ? colors.primary : 'transparent' },
            ]}
          >
            <Text
              style={[
                styles.tabText,
                {
                  color: activeTab === tab ? colors.primary : colors.onSurfaceVariant,
                  fontFamily: activeTab === tab ? FONT_FAMILY.bold : FONT_FAMILY.medium,
                },
              ]}
            >
              {tab.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tab Contents */}
      {activeTab === 'overview' && (
        <ScrollView style={styles.tabContent}>
          <Card style={styles.bannerCard} outlined>
            <StatusChip label={pkg.status.toUpperCase()} status={pkg.status === 'completed' ? 'success' : 'warning'} />
            <Text style={[styles.bannerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {pkg.title}
            </Text>
            <Text style={[styles.bannerMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              {pkg.className} • {pkg.subject} • {pkg.session} ({pkg.term})
            </Text>

            <View style={styles.progressSection}>
              <CircularProgress progress={pkg.completionPercent / 100} size={80} strokeWidth={8} />
              <View style={styles.progressInfo}>
                <Text style={[styles.progressPercent, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
                  {pkg.completionPercent}% Completed
                </Text>
                <Text style={[styles.progressCount, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                  {students.filter((s) => s.status === 'completed' || s.status === 'synced').length} of {students.length} Students Marked
                </Text>
              </View>
            </View>
          </Card>

          <View style={styles.infoGrid}>
            <Card style={styles.infoBox} outlined>
              <Text style={[styles.infoBoxLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                EXAMINER TEACHER
              </Text>
              <Text style={[styles.infoBoxValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                {pkg.teacherName}
              </Text>
            </Card>

            <Card style={styles.infoBox} outlined>
              <Text style={[styles.infoBoxLabel, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
                QUESTIONS COUNT
              </Text>
              <Text style={[styles.infoBoxValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                {pkg.questionCount} Questions ({pkg.optionMode})
              </Text>
            </Card>
          </View>

          <Button
            label="Open Students Queue"
            onPress={() => setActiveTab('students')}
            style={{ marginTop: 16 }}
          />
        </ScrollView>
      )}

      {activeTab === 'students' && (
        <View style={styles.tabContent}>
          <TextInput
            label=""
            placeholder="Search student name or roll..."
            value={studentQuery}
            onChangeText={setStudentQuery}
            leftIcon={<Search size={18} color={colors.onSurfaceVariant} />}
          />

          <FlatList
            data={filteredStudents}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Card style={styles.studentCard} outlined>
                <TouchableOpacity
                  onPress={() => openStudentCommand.execute(item.id)}
                  style={styles.studentRow}
                >
                  <View style={[styles.avatarCircle, { backgroundColor: colors.primary }]}>
                    <Text style={{ color: colors.onPrimary, fontWeight: 'bold' }}>{item.name.charAt(0)}</Text>
                  </View>
                  <View style={styles.studentMeta}>
                    <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.semiBold }]}>
                      {item.name}
                    </Text>
                    <Text style={[styles.studentRoll, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                      Roll: {item.rollNumber} • OMR ID: {item.omrId}
                    </Text>
                  </View>
                  <StatusChip
                    label={item.status.toUpperCase()}
                    status={item.status === 'completed' ? 'success' : item.status === 'in_progress' ? 'warning' : 'info'}
                  />
                </TouchableOpacity>
              </Card>
            )}
          />
        </View>
      )}

      {activeTab === 'statistics' && (
        <ScrollView style={styles.tabContent}>
          <Card style={styles.bannerCard} outlined>
            <Text style={[styles.bannerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Exam Completion Stats
            </Text>
            <Text style={[styles.bannerMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Total Students: {students.length} | Marked: {students.filter((s) => s.status === 'completed').length}
            </Text>
          </Card>
        </ScrollView>
      )}

      {activeTab === 'information' && (
        <ScrollView style={styles.tabContent}>
          <Card style={styles.bannerCard} outlined>
            <Text style={[styles.bannerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Package Metadata
            </Text>
            <Text style={[styles.bannerMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              Download Date: {new Date(pkg.downloadDate).toLocaleDateString()}
            </Text>
            <Text style={[styles.bannerMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular, marginTop: 4 }]}>
              Package Size: {(pkg.sizeBytes / (1024 * 1024)).toFixed(1)} MB
            </Text>
          </Card>
        </ScrollView>
      )}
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
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabItem: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
  },
  tabText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  tabContent: {
    flex: 1,
    padding: 16,
  },
  bannerCard: {
    padding: 16,
    marginBottom: 16,
  },
  bannerTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginTop: 8,
  },
  bannerMeta: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
  },
  progressSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 16,
  },
  progressInfo: {
    flex: 1,
  },
  progressPercent: {
    fontSize: 20,
  },
  progressCount: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 2,
  },
  infoGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  infoBox: {
    flex: 1,
    padding: 14,
  },
  infoBoxLabel: {
    fontSize: 10,
    letterSpacing: 0.5,
  },
  infoBoxValue: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
  },
  studentCard: {
    padding: 12,
    marginBottom: 8,
  },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  studentMeta: {
    flex: 1,
  },
  studentName: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
  },
  studentRoll: {
    fontSize: 11,
    marginTop: 2,
  },
});
