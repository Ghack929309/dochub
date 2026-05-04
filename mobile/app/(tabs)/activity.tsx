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
import { Colors } from '@/constants/Colors';

type FilterType = 'All' | 'Processing' | 'Sync' | 'Insights';

const FILTERS: FilterType[] = ['All', 'Processing', 'Sync', 'Insights'];

type Notification = {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  iconBg: string;
  title: string;
  description: string;
  time: string;
  hasUnread: boolean;
};

const NOTIFICATIONS: Notification[] = [
  {
    id: '1',
    icon: 'checkmark-circle',
    iconColor: Colors.success,
    iconBg: '#34D39920',
    title: 'Document categorized',
    description: 'T4 Statement 2023 has been categorized as Tax',
    time: '2m ago',
    hasUnread: true,
  },
  {
    id: '2',
    icon: 'hourglass-outline',
    iconColor: Colors.warning,
    iconBg: '#FBBF2420',
    title: 'Processing document',
    description: 'Invoice_Q4_2023.pdf is being analyzed by AI',
    time: '5m ago',
    hasUnread: true,
  },
  {
    id: '3',
    icon: 'mail',
    iconColor: '#60A5FA',
    iconBg: '#60A5FA20',
    title: 'Gmail sync complete',
    description: '3 new documents imported from Gmail',
    time: '15m ago',
    hasUnread: false,
  },
  {
    id: '4',
    icon: 'close-circle',
    iconColor: Colors.danger,
    iconBg: '#F8717120',
    title: 'Upload failed',
    description: 'Contract_Draft.pdf exceeded 25MB file limit',
    time: '1h ago',
    hasUnread: true,
  },
  {
    id: '5',
    icon: 'checkmark-done-circle',
    iconColor: Colors.success,
    iconBg: '#34D39920',
    title: 'Batch analysis complete',
    description: '12 documents have been categorized successfully',
    time: '3h ago',
    hasUnread: false,
  },
  {
    id: '6',
    icon: 'sparkles',
    iconColor: Colors.accent,
    iconBg: '#6366F120',
    title: 'New insight available',
    description: 'You spent $2,400 more on utilities this quarter',
    time: '5h ago',
    hasUnread: false,
  },
];

export default function ActivityScreen() {
  const [activeFilter, setActiveFilter] = useState<FilterType>('All');

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.headerRow}>
        <Text style={styles.heading}>Notifications</Text>
        <TouchableOpacity activeOpacity={0.7}>
          <Text style={styles.markAllRead}>Mark all read</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.processingBanner}>
        <View style={styles.bannerContent}>
          <View style={styles.bannerIconWrap}>
            <Ionicons name="document-text-outline" size={20} color={Colors.accent} />
          </View>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>AI is analyzing your document...</Text>
            <Text style={styles.bannerFilename}>Invoice_Q4_2023.pdf</Text>
          </View>
        </View>
        <View style={styles.progressTrack}>
          <View style={styles.progressFill} />
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filtersContainer}
        style={styles.filtersScroll}
      >
        {FILTERS.map((f) => (
          <TouchableOpacity
            key={f}
            style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
            onPress={() => setActiveFilter(f)}
            activeOpacity={0.75}
          >
            <Text style={[styles.filterText, activeFilter === f && styles.filterTextActive]}>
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
        {NOTIFICATIONS.map((n) => (
          <TouchableOpacity
            key={n.id}
            style={styles.notifRow}
            activeOpacity={0.75}
            onPress={() => n.id === '1' || n.id === '2' ? router.push('/document/1') : undefined}
          >
            <View style={[styles.notifIcon, { backgroundColor: n.iconBg }]}>
              <Ionicons name={n.icon} size={18} color={n.iconColor} />
            </View>
            <View style={styles.notifContent}>
              <Text style={styles.notifTitle}>{n.title}</Text>
              <Text style={styles.notifDesc} numberOfLines={2}>{n.description}</Text>
            </View>
            <View style={styles.notifRight}>
              <Text style={styles.notifTime}>{n.time}</Text>
              {n.hasUnread && <View style={styles.unreadDot} />}
            </View>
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 8,
    marginBottom: 16,
  },
  heading: {
    fontSize: 28,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  markAllRead: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.accent,
  },
  processingBanner: {
    marginHorizontal: 20,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  bannerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#6366F120',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    flex: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  bannerFilename: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  progressTrack: {
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
  },
  progressFill: {
    width: '60%',
    height: '100%',
    backgroundColor: Colors.accent,
    borderRadius: 2,
  },
  filtersScroll: {
    flexGrow: 0,
    marginBottom: 12,
  },
  filtersContainer: {
    paddingHorizontal: 20,
    gap: 8,
  },
  filterChip: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  filterText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  filterTextActive: {
    color: Colors.textPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
  },
  notifRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 72,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  notifIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  notifContent: {
    flex: 1,
    gap: 3,
  },
  notifTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.1,
  },
  notifDesc: {
    fontSize: 13,
    color: Colors.textSec,
    lineHeight: 18,
  },
  notifRight: {
    alignItems: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  notifTime: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#60A5FA',
  },
  bottomPad: {
    height: 80,
  },
});
