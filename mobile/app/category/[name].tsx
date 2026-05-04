import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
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
import { CAT_COLORS, Colors } from '@/constants/Colors';

const DOCS = [
  { title: 'T4 Statement 2023', date: 'Feb 28, 2024', size: '1.2 MB' },
  { title: 'Notice of Assessment', date: 'Apr 15, 2024', size: '845 KB' },
  { title: 'Property Tax Receipt', date: 'Jan 12, 2024', size: '2.1 MB' },
  { title: 'RRSP Contribution', date: 'Mar 1, 2024', size: '560 KB' },
  { title: 'Charitable Donation', date: 'Dec 28, 2023', size: '390 KB' },
  { title: 'Tax Return 2022', date: 'Apr 30, 2023', size: '3.4 MB' },
];

export default function CategoryDetailScreen() {
  const [isGridView, setIsGridView] = useState(false);
  const categoryName = 'Tax';
  const meta = CAT_COLORS[categoryName as keyof typeof CAT_COLORS] ?? CAT_COLORS['Tax'];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.navButton} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.navSpacer} />
        <TouchableOpacity style={styles.navButton} activeOpacity={0.7}>
          <Ionicons name="ellipsis-horizontal" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <View style={styles.hero}>
        <View style={[styles.heroIcon, { backgroundColor: meta.bg }]}>
          <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={28} color={meta.color} />
        </View>
        <Text style={styles.heroTitle}>Tax Documents</Text>
        <Text style={styles.heroCount}>23 documents</Text>
      </View>

      <View style={styles.toolbar}>
        <TouchableOpacity
          style={styles.toolbarButton}
          onPress={() => setIsGridView((v) => !v)}
          activeOpacity={0.7}
        >
          <Ionicons
            name={isGridView ? 'list' : 'grid-outline'}
            size={18}
            color={Colors.textSec}
          />
        </TouchableOpacity>
        <TouchableOpacity style={styles.sortButton} activeOpacity={0.7}>
          <Ionicons name="swap-vertical-outline" size={16} color={Colors.textSec} />
          <Text style={styles.sortText}>Date Added</Text>
          <Ionicons name="chevron-down" size={14} color={Colors.textMuted} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {DOCS.map((doc, index) => (
          <TouchableOpacity
            key={doc.title}
            style={[styles.docRow, index === DOCS.length - 1 && styles.docRowLast]}
            activeOpacity={0.75}
          >
            <View style={[styles.docIcon, { backgroundColor: meta.bg }]}>
              <Ionicons name={meta.icon as keyof typeof Ionicons.glyphMap} size={18} color={meta.color} />
            </View>
            <View style={styles.docInfo}>
              <Text style={styles.docTitle} numberOfLines={1}>{doc.title}</Text>
              <View style={styles.docMeta}>
                <Text style={styles.docDate}>{doc.date}</Text>
                <Text style={styles.docDot}>·</Text>
                <Text style={styles.docSize}>{doc.size}</Text>
              </View>
            </View>
            <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
          </TouchableOpacity>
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
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  navButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navSpacer: {
    flex: 1,
  },
  hero: {
    alignItems: 'center',
    paddingVertical: 24,
    paddingHorizontal: 20,
  },
  heroIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.4,
    marginBottom: 4,
  },
  heroCount: {
    fontSize: 14,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: 4,
  },
  toolbarButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sortButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 36,
  },
  sortText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSec,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    gap: 12,
  },
  docRowLast: {
    borderBottomWidth: 0,
  },
  docIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  docInfo: {
    flex: 1,
    gap: 4,
  },
  docTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.1,
  },
  docMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  docDate: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  docDot: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  docSize: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  bottomPad: {
    height: 80,
  },
});
