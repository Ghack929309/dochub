import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  ListRenderItemInfo,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

type Slide = {
  key: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  desc: string;
};

const slides: Slide[] = [
  {
    key: '1',
    icon: 'cloud-upload',
    title: 'Store everything safely',
    desc: 'All your documents in one secure place, always accessible.',
  },
  {
    key: '2',
    icon: 'search',
    title: 'Find anything, instantly',
    desc: 'Powerful AI search that understands your documents. Find what you need in seconds, not hours.',
  },
  {
    key: '3',
    icon: 'sparkles',
    title: 'AI-powered insights',
    desc: 'Your documents work for you — get summaries, extract data, and spot patterns automatically.',
  },
];

function SlideItem({ item }: { item: Slide }) {
  return (
    <View style={[styles.slide, { width: SCREEN_WIDTH }]}>
      <View style={styles.illustrationContainer}>
        <Ionicons name={item.icon} size={80} color={Colors.accent} />
        <View style={styles.floatCard1}>
          <Ionicons name="document-text-outline" size={12} color={Colors.textMuted} />
          <Text style={styles.floatCardText}>T4_2023.pdf</Text>
        </View>
        <View style={styles.floatCard2}>
          <Ionicons name="document-outline" size={12} color={Colors.textMuted} />
          <Text style={styles.floatCardText}>Invoice_Q4.pdf</Text>
        </View>
      </View>
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.desc}>{item.desc}</Text>
    </View>
  );
}

export default function OnboardingScreen() {
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef<FlatList<Slide>>(null);
  const isLast = activeIndex === slides.length - 1;

  const handleNext = () => {
    if (isLast) {
      router.replace('/(auth)/login');
    } else {
      const next = activeIndex + 1;
      flatListRef.current?.scrollToIndex({ index: next, animated: true });
      setActiveIndex(next);
    }
  };

  const handleScroll = (e: { nativeEvent: { contentOffset: { x: number } } }) => {
    const index = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
    setActiveIndex(index);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      {!isLast && (
        <TouchableOpacity style={styles.skipButton} onPress={() => router.replace('/(auth)/login')} activeOpacity={0.7}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>
      )}
      <FlatList<Slide>
        ref={flatListRef}
        data={slides}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        renderItem={({ item }: ListRenderItemInfo<Slide>) => <SlideItem item={item} />}
      />
      <View style={styles.bottom}>
        <View style={styles.dots}>
          {slides.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i === activeIndex ? styles.dotActive : styles.dotInactive]}
            />
          ))}
        </View>
        <TouchableOpacity style={styles.button} onPress={handleNext} activeOpacity={0.85}>
          <Text style={styles.buttonText}>{isLast ? 'Get Started' : 'Next'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  skipButton: {
    position: 'absolute',
    top: 56,
    right: 24,
    zIndex: 10,
  },
  skipText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textSec,
  },
  slide: {
    paddingHorizontal: 32,
    paddingTop: 80,
    alignItems: 'center',
  },
  illustrationContainer: {
    width: 240,
    height: 240,
    backgroundColor: Colors.surface,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 48,
    position: 'relative',
  },
  floatCard1: {
    position: 'absolute',
    top: 20,
    right: -16,
    backgroundColor: Colors.surface2,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  floatCard2: {
    position: 'absolute',
    bottom: 24,
    left: -20,
    backgroundColor: Colors.surface2,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  floatCardText: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '500',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.4,
    marginBottom: 14,
  },
  desc: {
    fontSize: 16,
    color: Colors.textSec,
    textAlign: 'center',
    lineHeight: 24,
  },
  bottom: {
    paddingHorizontal: 24,
    paddingBottom: 32,
    gap: 24,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: Colors.accent,
    width: 24,
  },
  dotInactive: {
    backgroundColor: Colors.border,
  },
  button: {
    height: 56,
    backgroundColor: Colors.accent,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.2,
  },
});
