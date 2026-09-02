import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, StyleSheet, Text, ScrollView, TouchableOpacity,
  TextInput, Modal, SafeAreaView, Alert,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import {
  ArrowLeft, Play, Pause, CheckCircle, Camera,
  FileText, Timer, ChevronRight,
} from 'lucide-react-native';
import Animated, {
  FadeInDown, useAnimatedStyle, useSharedValue,
  withRepeat, withSequence, withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/providers/ThemeProvider';
import { useSessionStore } from '@/store/sessionStore';
import { sessionWorkflow } from '@/workflows/SessionWorkflow';
import { addSessionNoteCommand } from '@/commands/AddSessionNoteCommand';
import { studentRepository } from '@/database/repositories/StudentRepository';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { markingSessionRepository } from '@/database/repositories/MarkingSessionRepository';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { StudentRecord, PackageRecord, MarkingSession } from '@/types/workspace';

const NOTE_CATEGORIES = ['General', 'Attendance', 'Damaged', 'Behaviour', 'Replacement', 'Technical'];

// ── Pulsing Timer Ring ────────────────────────────────────────────────────────
function TimerRing({ isRunning }: { isRunning: boolean }) {
  const { colors } = useTheme();
  const pulse = useSharedValue(1);
  const elapsedSeconds = useSessionStore((s) => s.elapsedSeconds);

  useEffect(() => {
    if (isRunning) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.04, { duration: 800 }), withTiming(1, { duration: 800 })),
        -1,
        false
      );
    } else {
      pulse.value = withTiming(1);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }), []);

  const h = Math.floor(elapsedSeconds / 3600);
  const m = Math.floor((elapsedSeconds % 3600) / 60);
  const s = elapsedSeconds % 60;
  const timeStr = h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;

  return (
    <Animated.View style={[ringStyle, styles.timerRingOuter, {
      borderColor: isRunning ? colors.primary : colors.outline,
    }]}>
      <View style={[styles.timerRingInner, { backgroundColor: isRunning ? colors.primaryContainer : colors.surfaceContainer }]}>
        <Timer size={20} color={isRunning ? colors.primary : colors.onSurfaceVariant} />
        <Text style={[styles.timerDisplay, { color: isRunning ? colors.primary : colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          {timeStr}
        </Text>
        <Text style={[styles.timerLabel, { color: colors.onSurfaceVariant }]}>
          {isRunning ? 'IN PROGRESS' : 'PAUSED'}
        </Text>
      </View>
    </Animated.View>
  );
}

// ── Main Screen ───────────────────────────────────────────────────────────────
export default function MarkingSessionScreen() {
  const { studentId, packageId } = useLocalSearchParams<{ studentId: string; packageId: string }>();
  const { colors } = useTheme();

  const [student, setStudent] = useState<StudentRecord | null>(null);
  const [pkg, setPkg] = useState<PackageRecord | null>(null);
  const [session, setSession] = useState<MarkingSession | null>(null);
  const [showNoteModal, setShowNoteModal] = useState(false);
  const [noteContent, setNoteContent] = useState('');
  const [noteCategory, setNoteCategory] = useState('General');
  const [isComplete, setIsComplete] = useState(false);

  const isRunning = useSessionStore((s) => s.isTimerRunning);

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // ── Load data ───────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!studentId || !packageId) return;
    (async () => {
      const [s, p] = await Promise.all([
        studentRepository.getById(studentId),
        // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
        packageRepository.getById(packageId!),
      ]);
      setStudent(s);
      setPkg(p as PackageRecord | null);

      // Check for existing session
      const existing = await markingSessionRepository.getByStudentId(studentId);
      if (existing && (existing.state === 'paused' || existing.state === 'in_progress')) {
        const resumed = await sessionWorkflow.resumeSession(existing.id);
        setSession(resumed);
        setIsComplete(false);
      } else if (!existing || existing.state === 'waiting' || existing.state === 'ready') {
        // Start fresh
        const newSession = await sessionWorkflow.startSession(
          // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
          packageId!,
          studentId,
          'examiner-001',
          'Lead Examiner'
        );
        setSession(newSession);
      } else {
        setSession(existing);
        if (existing.state === 'completed' || existing.state === 'locked') setIsComplete(true);
      }
    })();
  }, [studentId, packageId]);

  // ── Timer tick ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (isRunning) {
      timerRef.current = setInterval(() => {
        useSessionStore.getState().tickTimer();
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning]);

  // ── Auto-save every 30s ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!session || !isRunning) return;
    const auto = setInterval(() => {
      sessionWorkflow.autoSave(session.id);
    }, 30_000);
    return () => clearInterval(auto);
  }, [session, isRunning]);

  const handlePause = useCallback(async () => {
    if (!session) return;
    const updated = await sessionWorkflow.pauseSession(session.id);
    setSession(updated);
  }, [session]);

  const handleResume = useCallback(async () => {
    if (!session) return;
    const updated = await sessionWorkflow.resumeSession(session.id);
    setSession(updated);
  }, [session]);

  const handleComplete = useCallback(async () => {
    if (!session) return;
    Alert.alert(
      'Complete Session',
      'Are you sure you want to mark this session as complete? This will lock the student ready for scanning.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          style: 'default',
          onPress: async () => {
            const completed = await sessionWorkflow.completeSession(session.id);
            await sessionWorkflow.lockSession(session.id);
            setSession({ ...completed, state: 'locked', isLocked: true });
            setIsComplete(true);
          },
        },
      ]
    );
  }, [session]);

  const handleAddNote = useCallback(async () => {
    if (!session || !noteContent.trim()) return;
    await addSessionNoteCommand.execute({
      sessionId: session.id,
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      studentId: studentId!,
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      packageId: packageId!,
      category: noteCategory,
      content: noteContent.trim(),
    });
    setNoteContent('');
    setShowNoteModal(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, noteContent, noteCategory]);

  if (!student || !pkg) return null;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft size={22} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          MARKING SESSION
        </Text>
        <TouchableOpacity onPress={() => setShowNoteModal(true)} style={styles.noteBtn} accessibilityLabel="Add note">
          <FileText size={20} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Student + Package Info */}
        <Animated.View entering={FadeInDown.duration(350)}>
          <Card style={styles.infoCard} outlined>
            <View style={[styles.sessionAvatar, { backgroundColor: colors.primaryContainer }]}>
              <Text style={[styles.sessionAvatarText, { color: colors.onPrimaryContainer, fontFamily: FONT_FAMILY.bold }]}>
                {student.name.charAt(0).toUpperCase()}
              </Text>
            </View>
            <Text style={[styles.studentName, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              {student.name}
            </Text>
            <Text style={[styles.studentMeta, { color: colors.onSurfaceVariant }]}>
              {student.admissionNumber} · {student.omrId}
            </Text>
            <View style={[styles.divider, { backgroundColor: colors.outlineVariant }]} />
            <Text style={[styles.packageTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.medium }]}>
              {pkg.title}
            </Text>
            <Text style={[styles.packageSub, { color: colors.onSurfaceVariant }]}>
              {pkg.subject} · {pkg.className} · {pkg.term}
            </Text>
          </Card>
        </Animated.View>

        {/* Timer Ring */}
        <Animated.View entering={FadeInDown.delay(100).duration(400)} style={styles.timerSection}>
          <TimerRing isRunning={isRunning} />
        </Animated.View>

        {/* Status Chip */}
        <View style={styles.statusRow}>
          <StatusChip
            label={session?.state?.replace('_', ' ').toUpperCase() ?? 'LOADING'}
            status={isComplete ? 'success' : isRunning ? 'warning' : 'info'}
          />
          {session && (
            <Text style={[styles.questionText, { color: colors.onSurfaceVariant }]}>
              Q{session.currentQuestion} of {pkg.questionCount}
            </Text>
          )}
        </View>

        {/* Controls */}
        {!isComplete ? (
          <Animated.View entering={FadeInDown.delay(200).duration(400)} style={styles.controls}>
            {isRunning ? (
              <Button
                label="Pause Session"
                variant="outlined"
                icon={<Pause size={18} color={colors.primary} />}
                onPress={handlePause}
                style={{ marginBottom: 12 }}
              />
            ) : (
              <Button
                label="Resume Session"
                icon={<Play size={18} color={colors.onPrimary} />}
                onPress={handleResume}
                style={{ marginBottom: 12 }}
              />
            )}
            <Button
              label="Complete & Ready for Scanner"
              variant="secondary"
              icon={<CheckCircle size={18} color={colors.onSecondary} />}
              onPress={handleComplete}
              style={{ marginBottom: 12 }}
            />
            <TouchableOpacity
              onPress={() => router.push('/scanner')}
              style={[styles.scannerLink, { backgroundColor: colors.surfaceContainer, borderColor: colors.outline }]}
              accessibilityLabel="Go to scanner"
            >
              <Camera size={20} color={colors.primary} />
              <Text style={[styles.scannerLinkText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                Open Scanner (Phase M7)
              </Text>
              <ChevronRight size={16} color={colors.primary} />
            </TouchableOpacity>
          </Animated.View>
        ) : (
          <Animated.View entering={FadeInDown.delay(200)} style={styles.completedBanner}>
            <CheckCircle size={32} color={colors.success} />
            <Text style={[styles.completedText, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Session Complete & Locked
            </Text>
            <Text style={[styles.completedSub, { color: colors.onSurfaceVariant }]}>
              Ready for Phase M7 scanning
            </Text>
            <TouchableOpacity
              onPress={() => router.push('/scanner')}
              style={[styles.scannerLink, { backgroundColor: colors.surfaceContainer, borderColor: colors.outline, marginTop: 16 }]}
            >
              <Camera size={20} color={colors.primary} />
              <Text style={[styles.scannerLinkText, { color: colors.primary, fontFamily: FONT_FAMILY.medium }]}>
                Open Scanner (Phase M7)
              </Text>
              <ChevronRight size={16} color={colors.primary} />
            </TouchableOpacity>
          </Animated.View>
        )}

        {/* Session Notes Preview */}
        {session?.notes && (
          <Animated.View entering={FadeInDown.delay(300)}>
            <Text style={[styles.sectionTitle, { color: colors.onBackground, fontFamily: FONT_FAMILY.bold }]}>
              SESSION NOTES
            </Text>
            <Card style={styles.notesCard} outlined>
              <Text style={[styles.notesText, { color: colors.onSurface }]}>{session.notes}</Text>
            </Card>
          </Animated.View>
        )}
      </ScrollView>

      {/* Note Modal */}
      <Modal visible={showNoteModal} transparent animationType="slide" onRequestClose={() => setShowNoteModal(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.surfaceContainer }]}>
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Add Session Note
            </Text>
            {/* Category Selector */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catRow}>
              {NOTE_CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setNoteCategory(cat)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: noteCategory === cat ? colors.primary : colors.surfaceContainerHigh,
                      borderColor: noteCategory === cat ? colors.primary : colors.outline,
                    },
                  ]}
                >
                  <Text style={[styles.catChipText, { color: noteCategory === cat ? colors.onPrimary : colors.onSurface }]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TextInput
              style={[styles.noteInput, { borderColor: colors.outline, color: colors.onSurface }]}
              placeholder="Write your note here..."
              placeholderTextColor={colors.onSurfaceVariant}
              multiline
              numberOfLines={4}
              value={noteContent}
              onChangeText={setNoteContent}
            />
            <View style={styles.modalActions}>
              <Button label="Cancel" variant="outlined" onPress={() => setShowNoteModal(false)} style={{ flex: 1 }} />
              <Button label="Save Note" onPress={handleAddNote} style={{ flex: 1 }} />
            </View>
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
  noteBtn: { padding: 8 },
  content: { paddingHorizontal: 16 },
  infoCard: { padding: 20, alignItems: 'center', marginBottom: 16 },
  sessionAvatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  sessionAvatarText: { fontSize: 22 },
  studentName: { fontSize: TYPOGRAPHY.titleLarge.fontSize, marginBottom: 2 },
  studentMeta: { fontSize: 12, marginBottom: 12 },
  divider: { height: 1, width: '80%', marginVertical: 12 },
  packageTitle: { fontSize: TYPOGRAPHY.bodyLarge.fontSize, textAlign: 'center' },
  packageSub: { fontSize: 12, textAlign: 'center', marginTop: 2 },
  timerSection: { alignItems: 'center', marginVertical: 24 },
  timerRingOuter: { width: 180, height: 180, borderRadius: 90, borderWidth: 4, alignItems: 'center', justifyContent: 'center' },
  timerRingInner: { width: 160, height: 160, borderRadius: 80, alignItems: 'center', justifyContent: 'center', gap: 6 },
  timerDisplay: { fontSize: 32 },
  timerLabel: { fontSize: 10, letterSpacing: 1 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  questionText: { fontSize: 13 },
  controls: { gap: 0, marginBottom: 24 },
  scannerLink: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 16, borderRadius: RADIUS.md, borderWidth: 1.5,
  },
  scannerLinkText: { flex: 1, fontSize: TYPOGRAPHY.bodyMedium.fontSize },
  completedBanner: { alignItems: 'center', gap: 8, marginBottom: 24 },
  completedText: { fontSize: TYPOGRAPHY.titleMedium.fontSize },
  completedSub: { fontSize: TYPOGRAPHY.bodySmall.fontSize },
  sectionTitle: { fontSize: TYPOGRAPHY.labelSmall.fontSize, letterSpacing: 0.5, marginBottom: 8 },
  notesCard: { padding: 14, marginBottom: 24 },
  notesText: { fontSize: TYPOGRAPHY.bodySmall.fontSize, lineHeight: 20 },
  modalOverlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modalCard: { borderTopLeftRadius: RADIUS.xl, borderTopRightRadius: RADIUS.xl, padding: 20 },
  modalTitle: { fontSize: TYPOGRAPHY.titleMedium.fontSize, marginBottom: 16 },
  catRow: { marginBottom: 12 },
  catChip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: RADIUS.full, borderWidth: 1, marginRight: 8 },
  catChipText: { fontSize: 13, fontFamily: FONT_FAMILY.medium },
  noteInput: { borderWidth: 1, borderRadius: RADIUS.md, padding: 12, fontSize: 14, marginBottom: 16, minHeight: 100, textAlignVertical: 'top' },
  modalActions: { flexDirection: 'row', gap: 12 },
});
