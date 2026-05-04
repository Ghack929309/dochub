import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DocRow } from '@/components/DocRow';
import { Colors } from '@/constants/Colors';

type CategoryFilter = 'All' | 'Tax' | 'Banking' | 'Legal' | 'Medical' | 'Employment';

const FILTERS: CategoryFilter[] = ['All', 'Tax', 'Banking', 'Legal', 'Medical', 'Employment'];

const DOCS = [
  { title: 'T4 Statement 2023', category: 'Tax', date: 'Feb 28, 2024', source: 'mail' as const },
  { title: 'Chase Statement Jan', category: 'Banking', date: 'Jan 31, 2024', source: 'cloud' as const },
  { title: 'Lease Agreement', category: 'Legal', date: 'Jan 15, 2024', source: 'cloud' as const },
  { title: 'Medical Report', category: 'Medical', date: 'Dec 12, 2023', source: 'phone' as const },
  { title: 'Notice of Assessment', category: 'Tax', date: 'Apr 15, 2024', source: 'mail' as const },
  { title: 'Employment Contract', category: 'Employment', date: 'Mar 1, 2024', source: 'cloud' as const },
  { title: 'Property Tax Receipt', category: 'Tax', date: 'Jan 12, 2024', source: 'mail' as const },
];

export default function DocumentsScreen() {
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('All');
  const [isGridView, setIsGridView] = useState(false);

  const filtered = activeFilter === 'All' ? DOCS : DOCS.filter((d) => d.category === activeFilter);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Documents</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => setIsGridView((v) => !v)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={isGridView ? 'list' : 'grid-outline'}
              size={20}
              color={Colors.textSec}
            />
          </TouchableOpacity>
          <TouchableOpacity style={styles.iconButton} activeOpacity={0.7}>
            <Ionicons name="options-outline" size={20} color={Colors.textSec} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.subtitleRow}>
        <Text style={styles.subtitle}>142 documents</Text>
        <TouchableOpacity style={styles.sortButton} activeOpacity={0.7}>
          <Text style={styles.sortText}>Recently Added</Text>
          <Ionicons name="chevron-down" size={14} color={Colors.textSec} />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsContainer}
        style={styles.chipsScroll}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.chip, activeFilter === f && styles.chipActive]}
            onPress={() => setActiveFilter(f)}
            activeOpacity={0.75}
          >
            <Text style={[styles.chipText, activeFilter === f && styles.chipTextActive]}>
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {filtered.map((doc) => (
          <DocRow
            key={doc.title}
            title={doc.title}
            category={doc.category}
            date={doc.date}
            source={doc.source}
          />
        ))}
        <View style={styles.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    marginBottom: 4,
  },
  heading: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 14,
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sortText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSec,
  },
  chipsScroll: {
    flexGrow: 0,
    marginBottom: 16,
  },
  chipsContainer: {
    paddingHorizontal: 20,
    gap: 8,
  },
  chip: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  chipTextActive: {
    color: Colors.textPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
  },
  bottomPad: {
    height: 80,
  },
});
