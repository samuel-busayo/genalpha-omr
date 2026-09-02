// ============================================================
// ExamWorkspaceScreen — Exam Workspace & Examiner Notes Creator
// ============================================================

import React, { useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  Modal,
  FlatList,
  SafeAreaView,
} from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react-native';

import { useTheme } from '@/providers/ThemeProvider';
import { packageRepository } from '@/database/repositories/PackageRepository';
import { notesRepository } from '@/database/repositories/NotesRepository';
import { createNoteCommand } from '@/commands/CreateNoteCommand';
import { Card } from '@/components/core/Containers';
import { Button } from '@/components/core/Button';
import { TextInput } from '@/components/core/Inputs';
import { StatusChip } from '@/components/core/Badges';
import { RADIUS, TYPOGRAPHY, FONT_FAMILY } from '@/theme';
import type { PackageRecord, ExaminerNote, NoteType } from '@/types/workspace';
import { navigateCommand } from '@/commands/NavigateCommand';

type ExamTab = 'overview' | 'notes' | 'history';

const NOTE_TYPES: { type: NoteType; label: string }[] = [
  { type: 'absent', label: 'Absent Student' },
  { type: 'damaged', label: 'Damaged Sheet' },
  { type: 'replacement', label: 'Replacement Sheet' },
  { type: 'late', label: 'Late Submission' },
  { type: 'requires_review', label: 'Requires Review' },
  { type: 'general', label: 'General Examiner Note' },
];

export default function ExamWorkspaceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();

  const [pkg, setPkg] = useState<PackageRecord | null>(null);
  const [activeTab, setActiveTab] = useState<ExamTab>('overview');
  const [notes, setNotes] = useState<ExaminerNote[]>([]);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [selectedNoteType, setSelectedNoteType] = useState<NoteType>('general');
  const [noteContent, setNoteContent] = useState('');

  useEffect(() => {
    if (id) {
      packageRepository.getById(id).then((p) => {
        setPkg(p);
        if (p) {
          notesRepository.getByPackageId(id).then(setNotes);
        }
      });
    }
  }, [id]);

  const handleCreateNote = async () => {
    if (!noteContent.trim() || !id) return;
    const note = await createNoteCommand.execute({
      studentId: 'general-student',
      packageId: id,
      noteType: selectedNoteType,
      content: noteContent.trim(),
    });
    setNotes([note, ...notes]);
    setNoteContent('');
    setIsNoteModalOpen(false);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header Bar */}
      <View style={styles.topHeader}>
        <TouchableOpacity onPress={() => navigateCommand.execute('/packages')} style={styles.backBtn}>
          <ArrowLeft size={20} color={colors.onSurface} />
        </TouchableOpacity>
        <Text style={[styles.topHeaderTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
          EXAM WORKSPACE
        </Text>
      </View>

      {/* Breadcrumb Navigation */}
      <View style={[styles.breadcrumbRow, { backgroundColor: colors.surfaceContainer }]}>
        <Text style={[styles.crumbText, { color: colors.onSurfaceVariant }]}>Student</Text>
        <ChevronRight size={14} color={colors.onSurfaceVariant} />
        <Text style={[styles.crumbText, { color: colors.onSurfaceVariant }]}>Exam</Text>
        <ChevronRight size={14} color={colors.onSurfaceVariant} />
        <Text style={[styles.crumbActive, { color: colors.primary, fontFamily: FONT_FAMILY.bold }]}>
          Workspace
        </Text>
      </View>

      {/* Tab Switcher */}
      <View style={[styles.tabBar, { borderBottomColor: colors.outlineVariant }]}>
        {(['overview', 'notes', 'history'] as ExamTab[]).map((tab) => (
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

      {/* Content */}
      {activeTab === 'overview' && (
        <ScrollView style={styles.tabContent}>
          {pkg && (
            <Card style={styles.infoCard} outlined>
              <Text style={[styles.pkgTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
                {pkg.title}
              </Text>
              <Text style={[styles.pkgMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                Class: {pkg.className} • Subject: {pkg.subject} • Term: {pkg.term}
              </Text>
            </Card>
          )}

          <Button
            label="Add Examiner Note"
            icon={<Plus size={18} color={colors.onPrimary} />}
            onPress={() => setIsNoteModalOpen(true)}
            style={{ marginTop: 16 }}
          />
        </ScrollView>
      )}

      {activeTab === 'notes' && (
        <View style={styles.tabContent}>
          <Button
            label="Create New Note"
            icon={<Plus size={18} color={colors.onPrimary} />}
            onPress={() => setIsNoteModalOpen(true)}
            style={{ marginBottom: 16 }}
          />

          <FlatList
            data={notes}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <Card style={styles.noteCard} outlined>
                <StatusChip label={item.noteType.toUpperCase().replace('_', ' ')} status="info" />
                <Text style={[styles.noteContent, { color: colors.onSurface, fontFamily: FONT_FAMILY.regular }]}>
                  {item.content}
                </Text>
                <Text style={[styles.noteDate, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
                  {new Date(item.createdAt).toLocaleTimeString()}
                </Text>
              </Card>
            )}
          />
        </View>
      )}

      {activeTab === 'history' && (
        <ScrollView style={styles.tabContent}>
          <Card style={styles.infoCard} outlined>
            <Text style={[styles.pkgTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Workspace Audit Logs
            </Text>
            <Text style={[styles.pkgMeta, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.regular }]}>
              All examiner activities recorded locally.
            </Text>
          </Card>
        </ScrollView>
      )}

      {/* Add Note Modal */}
      <Modal visible={isNoteModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <Card style={styles.modalCard} outlined>
            <Text style={[styles.modalTitle, { color: colors.onSurface, fontFamily: FONT_FAMILY.bold }]}>
              Add Examiner Note
            </Text>

            <Text style={[styles.label, { color: colors.onSurfaceVariant, fontFamily: FONT_FAMILY.medium }]}>
              NOTE TYPE
            </Text>
            <View style={styles.typeGrid}>
              {NOTE_TYPES.map((nt) => (
                <TouchableOpacity
                  key={nt.type}
                  onPress={() => setSelectedNoteType(nt.type)}
                  style={[
                    styles.typeChip,
                    {
                      backgroundColor: selectedNoteType === nt.type ? colors.primaryContainer : colors.surface,
                      borderColor: selectedNoteType === nt.type ? colors.primary : colors.outline,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.typeChipText,
                      { color: selectedNoteType === nt.type ? colors.primary : colors.onSurface },
                    ]}
                  >
                    {nt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              label="NOTE DETAILS"
              placeholder="Enter examiner observation or reason for exception..."
              value={noteContent}
              onChangeText={setNoteContent}
              multiline
              numberOfLines={4}
              containerStyle={{ marginTop: 12 }}
            />

            <View style={styles.modalBtnRow}>
              <Button
                label="Cancel"
                variant="outlined"
                onPress={() => setIsNoteModalOpen(false)}
                style={{ flex: 1 }}
              />
              <Button
                label="Save Note"
                onPress={handleCreateNote}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </View>
      </Modal>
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
  breadcrumbRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  crumbText: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
  },
  crumbActive: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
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
  infoCard: {
    padding: 16,
  },
  pkgTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
  },
  pkgMeta: {
    fontSize: TYPOGRAPHY.bodySmall.fontSize,
    marginTop: 4,
  },
  noteCard: {
    padding: 14,
    marginBottom: 10,
  },
  noteContent: {
    fontSize: TYPOGRAPHY.bodyMedium.fontSize,
    marginTop: 8,
  },
  noteDate: {
    fontSize: 11,
    marginTop: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    padding: 20,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
  },
  modalTitle: {
    fontSize: TYPOGRAPHY.titleMedium.fontSize,
    marginBottom: 16,
  },
  label: {
    fontSize: TYPOGRAPHY.labelSmall.fontSize,
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  typeChip: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  typeChipText: {
    fontSize: 12,
    fontFamily: FONT_FAMILY.medium,
  },
  modalBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 20,
  },
});
