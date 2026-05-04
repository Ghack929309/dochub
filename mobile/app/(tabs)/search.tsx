import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DocRow } from '@/components/DocRow';
import { Colors } from '@/constants/Colors';
import { MOCK_DOCS } from '@/constants/MockData';

const RECENT_SEARCHES = [
  'T4 forms 2023',
  'Lease agreement',
  'Medical receipts',
  'Bank statements Q4',
];

const SUGGESTIONS = [
  'Show all my T4 forms',
  'Receipts from 2024',
  'Find anything from Revenu Québec',
  'Contracts expiring soon',
  'Invoices over $1,000',
  'Documents added this week',
];

export default function SearchScreen() {
  const [query, setQuery] = useState('');

  const results = query.trim().length > 1
    ? MOCK_DOCS.filter((d) =>
        d.title.toLowerCase().includes(query.toLowerCase()) ||
        d.category.toLowerCase().includes(query.toLowerCase()),
      )
    : [];

  const showResults = query.trim().length > 1;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <View style={styles.searchBar}>
        <TouchableOpacity onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={Colors.textSec} />
        </TouchableOpacity>
        <TextInput
          style={styles.input}
          placeholder="Search your documents..."
          placeholderTextColor={Colors.textMuted}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <TouchableOpacity onPress={() => setQuery('')} activeOpacity={0.7}>
            <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
          </TouchableOpacity>
        ) : (
          <Ionicons name="sparkles" size={20} color={Colors.accent} />
        )}
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {showResults ? (
          <>
            <Text style={styles.sectionLabel}>
              {results.length} RESULT{results.length !== 1 ? 'S' : ''} FOR "{query.toUpperCase()}"
            </Text>
            {results.length > 0 ? (
              results.map((doc) => (
                <DocRow
                  key={doc.id}
                  title={doc.title}
                  category={doc.category}
                  date={doc.date}
                  size={doc.size}
                  source={doc.source}
                  onPress={() => router.push(`/document/${doc.id}`)}
                />
              ))
            ) : (
              <View style={styles.emptyState}>
                <Ionicons name="search-outline" size={40} color={Colors.textMuted} />
                <Text style={styles.emptyTitle}>No documents found</Text>
                <Text style={styles.emptyDesc}>Try different keywords or browse by category</Text>
              </View>
            )}
          </>
        ) : (
          <>
            <Text style={styles.sectionLabel}>RECENT SEARCHES</Text>
            <View style={styles.recentList}>
              {RECENT_SEARCHES.map((q, i) => (
                <TouchableOpacity
                  key={q}
                  style={[styles.recentRow, i === RECENT_SEARCHES.length - 1 && styles.recentRowLast]}
                  onPress={() => setQuery(q)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="time-outline" size={18} color={Colors.textMuted} />
                  <Text style={styles.recentText}>{q}</Text>
                  <Ionicons name="arrow-forward-outline" size={16} color={Colors.textMuted} />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.sectionLabel}>TRY ASKING...</Text>
            <View style={styles.suggestionsGrid}>
              {SUGGESTIONS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={styles.suggestionChip}
                  onPress={() => setQuery(s)}
                  activeOpacity={0.75}
                >
                  <Ionicons name="sparkles" size={14} color={Colors.accent} style={styles.chipIcon} />
                  <Text style={styles.suggestionText}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        <View style={styles.bottomPad} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: 8,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: Colors.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: 20,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginTop: 16,
  },
  recentList: {
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  recentRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  recentRowLast: {
    borderBottomWidth: 0,
  },
  recentText: {
    flex: 1,
    fontSize: 15,
    color: Colors.textSec,
  },
  suggestionsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  suggestionChip: {
    width: '47%',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  chipIcon: {
    marginTop: 1,
  },
  suggestionText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSec,
    lineHeight: 18,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
    gap: 12,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: Colors.textSec,
  },
  emptyDesc: {
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  bottomPad: { height: 80 },
});
