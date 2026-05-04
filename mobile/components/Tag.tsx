import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CAT_COLORS, CategoryName } from '@/constants/Colors';

type Props = {
  label: string;
  category: string;
};

export function Tag({ label, category }: Props) {
  const meta = CAT_COLORS[category as CategoryName];
  const color = meta?.color ?? '#94A3B8';
  const bg = meta?.bg ?? '#94A3B820';

  return (
    <View style={[styles.container, { backgroundColor: bg }]}>
      <Text style={[styles.text, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 100,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
});
