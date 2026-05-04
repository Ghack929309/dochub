import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CAT_COLORS, CategoryName, Colors } from '@/constants/Colors';

type Props = {
  title: string;
  category: string;
  date: string;
  size?: string;
  source?: 'cloud' | 'mail' | 'phone' | 'scan';
  onPress?: () => void;
};

export function DocRow({ title, category, date, size, source, onPress }: Props) {
  const meta = CAT_COLORS[category as CategoryName];
  const color = meta?.color ?? '#94A3B8';
  const bg = meta?.bg ?? '#94A3B820';
  const icon = (meta?.icon ?? 'document-text') as keyof typeof Ionicons.glyphMap;

  const sourceIcon = (): keyof typeof Ionicons.glyphMap => {
    if (source === 'mail') return 'mail-outline';
    if (source === 'phone') return 'phone-portrait-outline';
    if (source === 'scan') return 'scan-outline';
    return 'cloud-outline';
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[styles.iconContainer, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={18} color={color} />
      </View>
      <View style={styles.content}>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        <View style={styles.meta}>
          <View style={[styles.tag, { backgroundColor: bg }]}>
            <Text style={[styles.tagText, { color }]}>{category}</Text>
          </View>
          <Text style={styles.date}>{date}</Text>
          {size ? <Text style={styles.size}>{size}</Text> : null}
        </View>
      </View>
      <View style={styles.right}>
        {source ? (
          <Ionicons name={sourceIcon()} size={14} color={Colors.textMuted} style={styles.sourceIcon} />
        ) : null}
        <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 72,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  title: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.1,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tag: {
    borderRadius: 100,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '600',
  },
  date: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  size: {
    fontSize: 11,
    color: Colors.textMuted,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
  },
  sourceIcon: {
    marginRight: 2,
  },
});
