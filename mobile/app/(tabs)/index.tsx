import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CategoryCard } from '@/components/CategoryCard';
import { DocRow } from '@/components/DocRow';
import { SectionHeader } from '@/components/SectionHeader';
import { Colors } from '@/constants/Colors';
import { MOCK_DOCS } from '@/constants/MockData';

const recentDocs = MOCK_DOCS.slice(0, 4);

const categories = [
  { name: 'Tax',        count: 24 },
  { name: 'Banking',    count: 31 },
  { name: 'Legal',      count: 18 },
  { name: 'Medical',    count: 12 },
];

function StatCard({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={18} color={Colors.accent} style={styles.statIcon} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

export default function HomeScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>A</Text>
            </View>
            <View>
              <Text style={styles.greeting}>Good morning, Alex</Text>
              <Text style={styles.subGreeting}>Have a productive day</Text>
            </View>
          </View>
          <TouchableOpacity
            style={styles.bellButton}
            activeOpacity={0.7}
            onPress={() => router.push('/(tabs)/activity')}
          >
            <Ionicons name="notifications-outline" size={22} color={Colors.textSec} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={styles.searchBar} activeOpacity={0.8} onPress={() => router.push('/(tabs)/search')}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} style={styles.searchIcon} />
          <Text style={styles.searchPlaceholder}>Ask anything...</Text>
          <Ionicons name="sparkles" size={18} color={Colors.accent} />
        </TouchableOpacity>

        <View style={styles.statsRow}>
          <StatCard icon="documents-outline" value="142" label="Documents" />
          <StatCard icon="grid-outline" value="8" label="Categories" />
          <StatCard icon="cloud-outline" value="3" label="Sources" />
        </View>

        <SectionHeader title="Recently Added" action="See All" onAction={() => router.push('/(tabs)/documents')} />
        {recentDocs.map((doc) => (
          <DocRow
            key={doc.id}
            title={doc.title}
            category={doc.category}
            date={doc.date}
            onPress={() => router.push(`/document/${doc.id}`)}
          />
        ))}

        <SectionHeader title="Categories" action="See All" onAction={() => router.push('/(tabs)/documents')} />
        <View style={styles.categoryGrid}>
          <View style={styles.categoryRow}>
            <CategoryCard name={categories[0].name} count={categories[0].count} onPress={() => router.push(`/category/${categories[0].name}`)} />
            <CategoryCard name={categories[1].name} count={categories[1].count} onPress={() => router.push(`/category/${categories[1].name}`)} />
          </View>
          <View style={styles.categoryRow}>
            <CategoryCard name={categories[2].name} count={categories[2].count} onPress={() => router.push(`/category/${categories[2].name}`)} />
            <CategoryCard name={categories[3].name} count={categories[3].count} onPress={() => router.push(`/category/${categories[3].name}`)} />
          </View>
        </View>

        <View style={styles.bottomPad} />
      </ScrollView>

      <TouchableOpacity style={styles.fab} activeOpacity={0.85} onPress={() => router.push('/upload')}>
        <Ionicons name="add" size={24} color={Colors.textPrimary} />
      </TouchableOpacity>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  greeting: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  subGreeting: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  bellButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchBar: {
    height: 48,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 100,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginBottom: 20,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchPlaceholder: {
    flex: 1,
    fontSize: 15,
    color: Colors.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 28,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'flex-start',
  },
  statIcon: {
    marginBottom: 8,
  },
  statValue: {
    fontSize: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  statLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  categoryGrid: {
    gap: 0,
  },
  categoryRow: {
    flexDirection: 'row',
  },
  bottomPad: {
    height: 100,
  },
  fab: {
    position: 'absolute',
    bottom: 100,
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
});
