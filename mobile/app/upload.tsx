import { Ionicons } from '@expo/vector-icons';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Colors } from '@/constants/Colors';

export default function UploadScreen() {
  const [fileSelected, setFileSelected] = useState(false);

  return (
    <View style={styles.overlay}>
      <Stack.Screen options={{ headerShown: false, presentation: 'modal' }} />
      <StatusBar style="light" />
      <TouchableOpacity
        style={styles.backdrop}
        onPress={() => router.back()}
        activeOpacity={1}
      />
      <View style={styles.sheet}>
        <View style={styles.dragHandle} />

        <Text style={styles.sheetTitle}>Upload Document</Text>

        {!fileSelected ? (
          <TouchableOpacity
            style={styles.dropZone}
            onPress={() => setFileSelected(true)}
            activeOpacity={0.75}
          >
            <Ionicons name="cloud-upload-outline" size={48} color={Colors.accent} />
            <Text style={styles.dropZoneLabel}>Tap to select a file</Text>
            <Text style={styles.dropZoneHint}>PDF, DOCX, JPG, PNG — up to 50MB</Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.selectedFile}>
            <View style={styles.fileIconWrap}>
              <Ionicons name="document-text-outline" size={20} color={Colors.accent} />
            </View>
            <View style={styles.fileInfo}>
              <Text style={styles.fileName}>Contract_2024.pdf</Text>
              <Text style={styles.fileSize}>2.4 MB</Text>
            </View>
            <TouchableOpacity
              onPress={() => setFileSelected(false)}
              activeOpacity={0.7}
              style={styles.fileRemove}
            >
              <Ionicons name="close" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity style={styles.uploadButton} activeOpacity={0.85}>
          <Text style={styles.uploadButtonText}>Upload</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.addAnotherLink} activeOpacity={0.7}>
          <Text style={styles.addAnotherText}>+ Add another file</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#00000080',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 24,
    paddingTop: 12,
  },
  dragHandle: {
    width: 32,
    height: 4,
    backgroundColor: Colors.border,
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 20,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
    marginBottom: 20,
  },
  dropZone: {
    height: 120,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 20,
  },
  dropZoneLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textSec,
    marginTop: 4,
  },
  dropZoneHint: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  selectedFile: {
    backgroundColor: Colors.surface2,
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  fileIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#6366F115',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fileInfo: {
    flex: 1,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  fileSize: {
    fontSize: 12,
    color: Colors.textMuted,
  },
  fileRemove: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadButton: {
    height: 56,
    backgroundColor: Colors.accent,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  uploadButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: 0.2,
  },
  addAnotherLink: {
    alignItems: 'center',
    paddingVertical: 8,
    marginBottom: 8,
  },
  addAnotherText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.accent,
  },
});
