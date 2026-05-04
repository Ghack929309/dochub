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
import { Colors } from '@/constants/Colors';

type SourceStatus = 'Connected' | 'Connect' | 'Syncing';

type SettingsRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor: string;
  label: string;
  rightElement?: React.ReactNode;
  showChevron?: boolean;
  onPress?: () => void;
};

function SettingsRow({
  icon,
  iconColor,
  label,
  rightElement,
  showChevron = true,
  onPress,
}: SettingsRowProps) {
  return (
    <TouchableOpacity style={styles.settingsRow} onPress={onPress} activeOpacity={0.75}>
      <Ionicons name={icon} size={20} color={iconColor} style={styles.rowIcon} />
      <Text style={styles.rowLabel}>{label}</Text>
      {rightElement ? <View style={styles.rowRight}>{rightElement}</View> : null}
      {showChevron && (
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      )}
    </TouchableOpacity>
  );
}

function SectionLabel({ title }: { title: string }) {
  return <Text style={styles.sectionLabel}>{title}</Text>;
}

function StatusPill({ status }: { status: SourceStatus }) {
  const colorMap: Record<SourceStatus, { text: string; bg: string; border: string }> = {
    Connected: { text: Colors.success, bg: '#34D39915', border: Colors.success },
    Connect: { text: Colors.textMuted, bg: 'transparent', border: Colors.border },
    Syncing: { text: Colors.warning, bg: '#FBBF2415', border: Colors.warning },
  };
  const c = colorMap[status];
  return (
    <View style={[styles.pill, { backgroundColor: c.bg, borderColor: c.border }]}>
      <Text style={[styles.pillText, { color: c.text }]}>{status}</Text>
    </View>
  );
}

export default function SettingsScreen() {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.profileSection}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarText}>AJ</Text>
          </View>
          <Text style={styles.profileName}>Alex Johnson</Text>
          <Text style={styles.profileEmail}>alex@example.com</Text>
        </View>

        <SectionLabel title="ACCOUNT" />
        <View style={styles.section}>
          <SettingsRow
            icon="person-circle-outline"
            iconColor={Colors.accent}
            label="Profile & Security"
          />
          <SettingsRow
            icon="notifications-outline"
            iconColor={Colors.accentLight}
            label="Notification Preferences"
          />
          <SettingsRow
            icon="cloud-outline"
            iconColor={Colors.success}
            label="Storage Usage"
            rightElement={
              <View style={styles.storageRight}>
                <Text style={styles.storageText}>2.4 GB / 10 GB</Text>
                <View style={styles.storageTrack}>
                  <View style={styles.storageFill} />
                </View>
              </View>
            }
          />
        </View>

        <SectionLabel title="CONNECTED SOURCES" />
        <View style={styles.section}>
          <SettingsRow
            icon="mail-outline"
            iconColor="#EA4335"
            label="Gmail"
            rightElement={<StatusPill status="Connected" />}
          />
          <SettingsRow
            icon="mail-outline"
            iconColor="#0078D4"
            label="Outlook"
            rightElement={<StatusPill status="Connect" />}
          />
          <SettingsRow
            icon="logo-dropbox"
            iconColor="#0061FF"
            label="Dropbox"
            rightElement={<StatusPill status="Syncing" />}
          />
          <SettingsRow
            icon="cloud-outline"
            iconColor="#0078D4"
            label="OneDrive"
            rightElement={<StatusPill status="Connected" />}
          />
        </View>

        <SectionLabel title="PREFERENCES" />
        <View style={styles.section}>
          <SettingsRow
            icon="moon-outline"
            iconColor={Colors.accentLight}
            label="Appearance"
          />
          <SettingsRow
            icon="language-outline"
            iconColor={Colors.textSec}
            label="Language & Region"
          />
          <SettingsRow
            icon="shield-checkmark-outline"
            iconColor={Colors.success}
            label="Privacy & Data"
          />
          <SettingsRow
            icon="help-circle-outline"
            iconColor={Colors.textMuted}
            label="Help & Support"
          />
          <SettingsRow
            icon="information-circle-outline"
            iconColor={Colors.textMuted}
            label="About DocSavvy"
          />
        </View>

        <TouchableOpacity style={styles.signOutButton} activeOpacity={0.8} onPress={() => router.replace('/(auth)/login')}>
          <Ionicons name="log-out-outline" size={18} color={Colors.danger} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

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
  scrollContent: {
    paddingHorizontal: 20,
  },
  profileSection: {
    alignItems: 'center',
    paddingVertical: 28,
  },
  avatarLarge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  profileName: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  profileEmail: {
    fontSize: 14,
    color: Colors.textMuted,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 1.2,
    marginBottom: 8,
    marginTop: 20,
  },
  section: {
    backgroundColor: Colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  settingsRow: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  rowIcon: {
    marginRight: 12,
  },
  rowLabel: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: '500',
  },
  rowRight: {
    marginRight: 8,
  },
  storageRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  storageText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  storageTrack: {
    width: 64,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
  },
  storageFill: {
    width: '24%',
    height: '100%',
    backgroundColor: Colors.accent,
    borderRadius: 2,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 100,
    borderWidth: 1,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 28,
    height: 52,
    backgroundColor: '#F8717115',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F8717130',
  },
  signOutText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.danger,
  },
  bottomPad: {
    height: 80,
  },
});
