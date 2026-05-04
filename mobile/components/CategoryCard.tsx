import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { CAT_COLORS, CategoryName, Colors } from '@/constants/Colors';

type Props = {
  name: string;
  count: number;
  onPress?: () => void;
};

export function CategoryCard({ name, count, onPress }: Props) {
  const meta = CAT_COLORS[name as CategoryName];
  const color = meta?.color ?? '#94A3B8';
  const bg = meta?.bg ?? '#94A3B820';
  const icon = (meta?.icon ?? 'folder') as keyof typeof Ionicons.glyphMap;

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      activeOpacity={0.75}
    >
      <View style={[styles.iconContainer, { backgroundColor: bg }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <Text style={styles.name}>{name}</Text>
      <Text style={styles.count}>{count} docs</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: 16,
    padding: 16,
    margin: 4,
    minHeight: 100,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  name: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 3,
  },
  count: {
    fontSize: 12,
    color: Colors.textMuted,
  },
});
