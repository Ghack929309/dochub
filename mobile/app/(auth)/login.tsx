import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors } from '@/constants/Colors';

type Tab = 'login' | 'signup';

function InputField({
  icon,
  placeholder,
  secureTextEntry,
  keyboardType,
  showEye,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  placeholder: string;
  secureTextEntry?: boolean;
  keyboardType?: 'email-address' | 'default';
  showEye?: boolean;
}) {
  const [eyeVisible, setEyeVisible] = useState(false);

  return (
    <View style={styles.field}>
      <Ionicons name={icon} size={20} color={Colors.textMuted} style={styles.fieldIcon} />
      <TextInput
        style={styles.input}
        placeholder={placeholder}
        placeholderTextColor={Colors.textMuted}
        secureTextEntry={secureTextEntry && !eyeVisible}
        keyboardType={keyboardType ?? 'default'}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {showEye && (
        <TouchableOpacity onPress={() => setEyeVisible((v) => !v)} activeOpacity={0.7}>
          <Ionicons
            name={eyeVisible ? 'eye-outline' : 'eye-off-outline'}
            size={20}
            color={Colors.textMuted}
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function LoginScreen() {
  const [activeTab, setActiveTab] = useState<Tab>('login');

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.logoArea}>
            <View style={styles.logoIcon}>
              <Ionicons name="document-text" size={24} color={Colors.textPrimary} />
            </View>
            <Text style={styles.logoText}>DocSavvy</Text>
          </View>

          <View style={styles.tabSwitcher}>
            <TouchableOpacity
              style={styles.tabItem}
              onPress={() => setActiveTab('login')}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabLabel, activeTab === 'login' && styles.tabLabelActive]}>
                Log In
              </Text>
              {activeTab === 'login' && <View style={styles.tabUnderline} />}
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.tabItem}
              onPress={() => setActiveTab('signup')}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabLabel, activeTab === 'signup' && styles.tabLabelActive]}>
                Sign Up
              </Text>
              {activeTab === 'signup' && <View style={styles.tabUnderline} />}
            </TouchableOpacity>
          </View>

          <View style={styles.form}>
            {activeTab === 'signup' && (
              <InputField icon="person-outline" placeholder="Full Name" />
            )}
            <InputField
              icon="mail-outline"
              placeholder="Email Address"
              keyboardType="email-address"
            />
            <InputField
              icon="lock-closed-outline"
              placeholder="Password"
              secureTextEntry
              showEye
            />
            {activeTab === 'login' && (
              <TouchableOpacity style={styles.forgotWrapper} activeOpacity={0.7}>
                <Text style={styles.forgotText}>Forgot password?</Text>
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={styles.continueButton}
            activeOpacity={0.85}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={styles.continueText}>Continue</Text>
          </TouchableOpacity>

          <View style={styles.divider}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or continue with</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.oauthRow}>
            <TouchableOpacity style={styles.oauthButton} activeOpacity={0.8}>
              <Ionicons name="logo-google" size={20} color={Colors.textPrimary} />
              <Text style={styles.oauthLabel}>Google</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.oauthButton} activeOpacity={0.8}>
              <Ionicons name="logo-windows" size={20} color={Colors.textPrimary} />
              <Text style={styles.oauthLabel}>Microsoft</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>
            By continuing, you agree to our{' '}
            <Text style={styles.footerLink}>Terms of Service</Text> and{' '}
            <Text style={styles.footerLink}>Privacy Policy</Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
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
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  logoArea: {
    alignItems: 'center',
    paddingTop: 32,
    paddingBottom: 36,
    gap: 10,
  },
  logoIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    fontSize: 20,
    fontWeight: '600',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  tabSwitcher: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    marginBottom: 28,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 12,
    position: 'relative',
  },
  tabLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  tabLabelActive: {
    color: Colors.textPrimary,
  },
  tabUnderline: {
    position: 'absolute',
    bottom: -1,
    left: '25%',
    right: '25%',
    height: 2,
    backgroundColor: Colors.accent,
    borderRadius: 1,
  },
  form: {
    gap: 12,
    marginBottom: 8,
  },
  field: {
    height: 56,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  fieldIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: Colors.textPrimary,
  },
  forgotWrapper: {
    alignSelf: 'flex-end',
    marginTop: 4,
  },
  forgotText: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.accent,
  },
  continueButton: {
    height: 56,
    backgroundColor: Colors.accent,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginBottom: 24,
  },
  continueText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.2,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.border,
  },
  dividerText: {
    fontSize: 13,
    color: Colors.textMuted,
  },
  oauthRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 28,
  },
  oauthButton: {
    flex: 1,
    height: 56,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  oauthLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  footer: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
  },
  footerLink: {
    color: Colors.accent,
    fontWeight: '600',
  },
});
