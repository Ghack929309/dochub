import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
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
import { Colors } from '@/constants/Colors';
import { MOCK_DOCS } from '@/constants/MockData';

const DOC_META: Record<string, { grid: {label:string;value:string}[]; entities: {icon:string;label:string}[] }> = {
  '1':  { grid: [{ label:'CATEGORY', value:'Tax' },{ label:'DOCUMENT DATE', value:'Mar 15, 2023' },{ label:'AMOUNTS', value:'$52,000.00' },{ label:'ISSUING ORG', value:'Canada Revenue Agency' },{ label:'DOCUMENT TYPE', value:'Tax Slip T4' },{ label:'SOURCE', value:'Gmail Import' }], entities: [{ icon:'🏢', label:'Organization'},{ icon:'📅', label:'Date'},{ icon:'💲', label:'Currency'},{ icon:'📝', label:'Tax Year'}] },
  '2':  { grid: [{ label:'CATEGORY', value:'Banking' },{ label:'STATEMENT DATE', value:'Jan 31, 2024' },{ label:'BALANCE', value:'$4,230.58' },{ label:'INSTITUTION', value:'Chase Bank' },{ label:'ACCOUNT TYPE', value:'Chequing' },{ label:'SOURCE', value:'Gmail Import' }], entities: [{ icon:'🏦', label:'Bank'},{ icon:'💳', label:'Account'},{ icon:'💰', label:'Balance'},{ icon:'📅', label:'Date'}] },
  '3':  { grid: [{ label:'CATEGORY', value:'Legal' },{ label:'START DATE', value:'Feb 1, 2024' },{ label:'MONTHLY RENT', value:'$2,400.00' },{ label:'LANDLORD', value:'Properties Inc.' },{ label:'DOCUMENT TYPE', value:'Lease Agreement' },{ label:'SOURCE', value:'Cloud Upload' }], entities: [{ icon:'👤', label:'Parties'},{ icon:'📅', label:'Dates'},{ icon:'💲', label:'Amounts'},{ icon:'📋', label:'Terms'}] },
  default: { grid: [{ label:'CATEGORY', value:'General' },{ label:'DATE', value:'Jan 1, 2024' },{ label:'TYPE', value:'Document' },{ label:'SOURCE', value:'Upload' },{ label:'SIZE', value:'1.2 MB' },{ label:'STATUS', value:'Ready' }], entities: [{ icon:'📄', label:'Document'},{ icon:'📅', label:'Date'}] },
};

const ENTITIES = [
  { icon: '🏢', label: 'Organization' },
  { icon: '📅', label: 'Date' },
  { icon: '💲', label: 'Currency' },
  { icon: '📝', label: 'Tax Year' },
];

function DocumentPreview() {
  return (
    <View style={styles.previewArea}>
      <View style={styles.previewLines}>
        {[80, 60, 70, 50, 65, 40, 55, 75].map((w, i) => (
          <View key={i} style={[styles.previewLine, { width: `${w}%` }]} />
        ))}
      </View>
      <TouchableOpacity style={styles.expandIcon} activeOpacity={0.8}>
        <Ionicons name="expand-outline" size={16} color={Colors.textSec} />
      </TouchableOpacity>
    </View>
  );
}

export default function DocumentDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const doc = MOCK_DOCS.find((d) => d.id === id) ?? MOCK_DOCS[0];
  const meta = DOC_META[id ?? ''] ?? DOC_META['default'];
  const INFO_GRID = meta.grid;
  const ENTITIES = meta.entities;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <StatusBar style="light" />
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.navButton} onPress={() => router.back()} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.navTitle} numberOfLines={1}>{doc.title}</Text>
        <TouchableOpacity style={styles.navButton} activeOpacity={0.7}>
          <Ionicons name="ellipsis-horizontal" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <DocumentPreview />

        <View style={styles.aiSection}>
          <View style={styles.aiHeader}>
            <Text style={styles.aiTitle}>AI Analysis</Text>
            <View style={styles.aiBadge}>
              <Ionicons name="sparkles" size={12} color={Colors.accent} />
              <Text style={styles.aiBadgeText}>Powered by AI</Text>
            </View>
          </View>

          <View style={styles.infoGrid}>
            {INFO_GRID.map((item) => (
              <View key={item.label} style={styles.infoCell}>
                <Text style={styles.infoLabel}>{item.label}</Text>
                <Text style={styles.infoValue}>{item.value}</Text>
              </View>
            ))}
          </View>

          <View style={styles.feedbackRow}>
            <Text style={styles.feedbackQuestion}>Is this categorization correct?</Text>
            <View style={styles.feedbackButtons}>
              <TouchableOpacity style={styles.feedbackBtn} activeOpacity={0.7}>
                <Text style={styles.feedbackEmoji}>👍</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.feedbackBtn} activeOpacity={0.7}>
                <Text style={styles.feedbackEmoji}>👎</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.entitiesSection}>
          <Text style={styles.sectionTitle}>Detected Entities</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.entitiesRow}
          >
            {ENTITIES.map((e) => (
              <View key={e.label} style={styles.entityChip}>
                <Text style={styles.entityEmoji}>{e.icon}</Text>
                <Text style={styles.entityLabel}>{e.label}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        <View style={styles.docInfoSection}>
          <Text style={styles.sectionTitle}>Document Info</Text>
          <View style={styles.metaRow}>
            <Ionicons name="calendar-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.metaLabel}>Added</Text>
            <Text style={styles.metaValue}>March 15, 2024</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="document-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.metaLabel}>File size</Text>
            <Text style={styles.metaValue}>1.2 MB</Text>
          </View>
          <View style={styles.metaRow}>
            <Ionicons name="cloud-outline" size={15} color={Colors.textMuted} />
            <Text style={styles.metaLabel}>Source</Text>
            <Text style={styles.metaValue}>Gmail</Text>
          </View>
        </View>

        <View style={styles.bottomPad} />
      </ScrollView>

      <SafeAreaView edges={['bottom']} style={styles.actionBar}>
        <TouchableOpacity style={styles.actionButtonOutline} activeOpacity={0.8}>
          <Text style={styles.actionButtonOutlineText}>View Document</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.actionButtonFill} activeOpacity={0.85}>
          <Ionicons name="download-outline" size={18} color={Colors.textPrimary} />
          <Text style={styles.actionButtonFillText}>Download</Text>
        </TouchableOpacity>
      </SafeAreaView>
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
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  navButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  previewArea: {
    height: 280,
    backgroundColor: Colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    padding: 32,
  },
  previewLines: {
    width: '100%',
    gap: 10,
  },
  previewLine: {
    height: 8,
    backgroundColor: Colors.border,
    borderRadius: 4,
  },
  expandIcon: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: Colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiSection: {
    padding: 20,
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  aiTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  aiBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#6366F110',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
    borderColor: '#6366F130',
  },
  aiBadgeText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.accent,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 0,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 16,
  },
  infoCell: {
    width: '50%',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    borderRightWidth: 1,
    borderRightColor: Colors.border,
  },
  infoLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  feedbackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  feedbackQuestion: {
    fontSize: 14,
    color: Colors.textSec,
    fontWeight: '500',
    flex: 1,
  },
  feedbackButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  feedbackBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: Colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  feedbackEmoji: {
    fontSize: 16,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.border,
    marginHorizontal: 20,
  },
  entitiesSection: {
    padding: 20,
    paddingBottom: 0,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.2,
    marginBottom: 12,
  },
  entitiesRow: {
    gap: 8,
    paddingBottom: 4,
  },
  entityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  entityEmoji: {
    fontSize: 14,
  },
  entityLabel: {
    fontSize: 13,
    fontWeight: '500',
    color: Colors.textSec,
  },
  docInfoSection: {
    padding: 20,
    gap: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  metaLabel: {
    fontSize: 14,
    color: Colors.textMuted,
    flex: 1,
  },
  metaValue: {
    fontSize: 14,
    fontWeight: '500',
    color: Colors.textPrimary,
  },
  bottomPad: {
    height: 20,
  },
  actionBar: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.bg,
  },
  actionButtonOutline: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonOutlineText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  actionButtonFill: {
    flex: 1,
    height: 52,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionButtonFillText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
});
