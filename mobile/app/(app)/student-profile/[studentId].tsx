import React, { useEffect, useState } from 'react';
import {
  View, StyleSheet, Text, ScrollView, TouchableOpacity,
  TextInput, Modal, SafeAreaView,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import {
  ArrowLeft, Flag, AlertTriangle,
  Clock, Play, ChevronRight,
} from 'lucide-react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { studentFlagRepository } from '@/database/repositories/StudentFlagRepository';
import { studentHistoryRepository } from '@/database/repositories/StudentHistoryRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { flagStudentCommand } from '@/commands/FlagStudentCommand';
import { useStudentFlagStore } from '@/store/studentFlagStore';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { StudentRecord, StudentFlagRecord, StudentHistoryRecord, StudentFlag } from '@/types/workspace';

const FLAGS: { value: StudentFlag; label: string; icon: string }[] = [
  { value: 'absent', label: 'Absent', icon: '✗' },
  { value: 'replacement', label: 'Replacement Sheet', icon: '↺' },
  { value: 'damaged', label: 'Damaged Sheet', icon: '⚠' },
  { value: 'incomplete', label: 'Incomplete', icon: '◑' },
  { value: 'requires_review', label: 'Requires Review', icon: '?' },
  { value: 'late_submission', label: 'Late Submission', icon: '⏱' },
  { value: 'special_case', label: 'Special Case', icon: '★' },
];

export default function StudentProfileScreen() {
  const { studentId, packageId } = useLocalSearchParams<{ studentId: string; packageId: string }>();
  const { colors } = useTheme();

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [flags, setFlags] = useState<StudentFlagRecord[]>([]);
  const [history, setHistory] = useState<StudentHistoryRecord[]>([]);
  const [hasSession, setHasSession] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showFlagModal, setShowFlagModal] = useState(false);
  const [noteText, setNoteText] = useState('');

  const setStoreFlags = useStudentFlagStore((s) => s.setFlags);

  useEffect(() => {
    if (!studentId || !packageId) return;
    (async () => {
      const [s, f, h, sess] = await Promise.all([
        studentRepository.getById(studentId),
        studentFlagRepository.getFlagsForStudent(studentId),
        studentHistoryRepository.getHistoryForStudent(studentId),
        markingSessionRepository.getByStudentId(studentId),
      ]);
      setStudent(s);
      setFlags(f);
      setStoreFlags(studentId, f);
      setHistory(h);
      if (sess && (sess.state === 'in_progress' || sess.state === 'paused' || sess.state === 'completed')) {
        setHasSession(true);
        setSessionId(sess.id);
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId, packageId]);

  const handleAddFlag = async (flag: StudentFlag) => {
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const rec = await flagStudentCommand.execute({ studentId: studentId!, packageId: packageId!, flag, notes: noteText || undefined });
    setFlags((prev) => [...prev, rec]);
    setNoteText('');
    setShowFlagModal(false);
  };

  const handleStartSession = () => {
    if (hasSession && sessionId) {
      router.push(`/marking-session/${sessionId}?packageId=${packageId}`);
    } else {
      router.push(`/marking-session/${studentId}?packageId=${packageId}`);
    }
  };

  if (!student) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          STUDENT PROFILE
        </Text>
        <TouchableOpacity onPress={() => setShowFlagModal(true)} style={styles.flagBtn} accessibilityLabel="Add flag">
          <Flag size={20} color={colors.error} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Identity Card */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={styles.identityCard} outlined>
            {/* Avatar */}
            <View style={[styles.bigAvatar, { backgroundColor: colors.primaryContainer }]}>
              <Text style={[styles.bigAvatarText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
                {student.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {student.name}
            </Text>
            <Text style={[styles.studentSub, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              {student.admissionNumber}
            </Text>

            <View style={styles.metaGrid}>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.onSurfaceVariant }]}>OMR ID</Text>
                <Text style={[styles.metaValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>{student.omrId}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.onSurfaceVariant }]}>Roll No.</Text>
                <Text style={[styles.metaValue, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>{student.rollNumber}</Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={[styles.metaLabel, { color: colors.onSurfaceVariant }]}>Status</Text>
                <StatusChip
                  label={student.status.replace('_', ' ').toUpperCase()}
                  status={student.status === 'completed' || student.status === 'synced' ? 'success' : 'info'}
                />
              </View>
            </View>
          </Card>
        </Animated.View>

        {/* Active Flags */}
        {flags.length > 0 && (
          <Animated.View entering={FadeInDown.delay(100).duration(400)}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              ACTIVE FLAGS
            </Text>
            <Card style={styles.flagsCard} outlined>
              {flags.map((f) => (
                <View key={f.id} style={[styles.flagItem, { borderBottomColor: colors.outlineVariant }]}>
                  <AlertTriangle size={16} color={colors.error} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.flagLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                      {f.flag.replace('_', ' ').toUpperCase()}
                    </Text>
                    {f.notes && (
                      <Text style={[styles.flagNotes, { color: colors.onSurfaceVariant }]}>{f.notes}</Text>
                    )}
                  </View>
                </View>
              ))}
            </Card>
          </Animated.View>
        )}

        {/* History */}
        {history.length > 0 && (
          <Animated.View entering={FadeInDown.delay(200).duration(400)}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              ACTIVITY HISTORY
            </Text>
            <Card style={styles.historyCard} outlined>
              {history.slice(0, 8).map((h) => (
                <View key={h.id} style={[styles.historyItem, { borderBottomColor: colors.outlineVariant }]}>
                  <Clock size={14} color={colors.onSurfaceVariant} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.historyDesc, { color: colors.onSurface }]}>{h.description}</Text>
                    <Text style={[styles.historyTime, { color: colors.onSurfaceVariant }]}>
                      {new Date(h.createdAt).toLocaleTimeString()}
                    </Text>
                  </View>
                </View>
              ))}
            </Card>
          </Animated.View>
        )}

        {/* CTA */}
        <Animated.View entering={FadeInDown.delay(300).duration(400)} style={styles.ctaSection}>
          <Button
            label={hasSession ? 'Resume Marking Session' : 'Start Marking Session'}
            icon={<Play size={18} color={colors.onPrimary} />}
            onPress={handleStartSession}
            accessibilityLabel="Start or resume marking session"
          />
        </Animated.View>
      </ScrollView>

      {/* Flag Modal */}
      <Modal visible={showFlagModal} transparent animationType="slide" onRequestClose={() => setShowFlagModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceContainer }]}>
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Add Student Flag
            </Text>
            {FLAGS.map((f) => (
              <TouchableOpacity
                key={f.value}
                onPress={() => handleAddFlag(f.value)}
                style={[styles.flagOption, { borderBottomColor: colors.outlineVariant }]}
              >
                <Text style={[styles.flagIcon, { color: colors.error }]}>{f.icon}</Text>
                <Text style={[styles.flagOptionLabel, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
                  {f.label}
                </Text>
                <ChevronRight size={16} color={colors.onSurfaceVariant} />
              </TouchableOpacity>
            ))}
            <TextInput
              style={[styles.noteInput, { borderColor: colors.outline, color: colors.onSurface }]}
              placeholder="Optional note..."
              placeholderTextColor={colors.onSurfaceVariant}
              value={noteText}
              onChangeText={setNoteText}
            />
            <Button label="Cancel" variant="outlined" onPress={() => setShowFlagModal(false)} />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: TYPOGRAPHY.titleMedium.fontSize },
  flagBtn: { padding: 8 },
  content: { paddingHorizontal: 16 },
  identityCard: { padding: 20, alignItems: 'center', marginBottom: 16 },
  bigAvatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  bigAvatarText: { fontSize: 28 },
  studentName: { fontSize: TYPOGRAPHY.headlineSmall.fontSize, marginBottom: 4 },
  studentSub: { fontSize: TYPOGRAPHY.bodySmall.fontSize, marginBottom: 16 },
  metaGrid: { flexDirection: 'row', gap: 20, flexWrap: 'wrap', justifyContent: 'center' },
  metaItem: { alignItems: 'center', gap: 4 },
  metaLabel: { fontSize: 11, letterSpacing: 0.5 },
  metaValue: { fontSize: 14 },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 8, marginTop: 8 },
  flagsCard: { marginBottom: 16 },
  flagItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderBottomWidth: 0.5 },
  flagLabel: { fontSize: 13 },
  flagNotes: { fontSize: 12, marginTop: 2 },
  historyCard: { marginBottom: 16 },
  historyItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 10, borderBottomWidth: 0.5 },
  historyDesc: { fontSize: 13 },
  historyTime: { fontSize: 11, marginTop: 2 },
  ctaSection: { marginTop: 8, marginBottom: 32 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 20 },
  modalTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize, marginBottom: 16 },
  flagOption: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 0.5 },
  flagIcon: { fontSize: 18, width: 24, textAlign: 'center' },
  flagOptionLabel: { flex: 1, fontSize: 15 },
  noteInput: { borderWidth: 1, borderRadius: RADIUS.md, padding: 12, marginVertical: 12, fontSize: 14 },
});
