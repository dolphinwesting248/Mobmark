// app/settings.tsx

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { ThemeList } from '../../src/components/ThemeList';
import { PromptModal } from '../../src/components/PromptModal';
import { validateCSS, generateThemeId } from '../../src/services/theme.service';
import { Theme } from '../../src/types';

export default function SettingsScreen() {
  const { state, actions } = useApp();
  const insets = useSafeAreaInsets();
  const [importing, setImporting] = useState(false);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);

  const handleImportCSS = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'text/css',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        setImporting(false);
        return;
      }

      const asset = result.assets[0];
      const cssContent = await FileSystem.readAsStringAsync(asset.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      const { valid, missingVars } = validateCSS(cssContent);
      if (!valid) {
        setPrompt({ title: 'Invalid theme CSS', message: `Missing required CSS variables:\n${missingVars.join('\n')}`, level: 'error' });
        setImporting(false);
        return;
      }

      const theme: Theme = {
        id: generateThemeId(),
        name: asset.name.replace(/\.css$/i, ''),
        cssContent,
        isPreset: false,
      };

      await actions.addTheme(theme);
      setPrompt({ title: 'Theme imported', message: `"${theme.name}" added successfully.`, level: 'info' });
    } catch {
      setPrompt({ title: 'Error', message: 'Failed to import CSS file.', level: 'error' });
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
    <PromptModal visible={!!prompt} level={prompt?.level ?? 'info'} title={prompt?.title ?? ''} message={prompt?.message ?? ''} onClose={() => setPrompt(null)} />
    <ScrollView style={styles.container} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
      {/* Theme Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Themes</Text>
        <ThemeList />
        <TouchableOpacity
          style={styles.importButton}
          onPress={handleImportCSS}
          disabled={importing}
        >
          <Text style={styles.importButtonText}>
            {importing ? 'Importing...' : 'Import CSS theme'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Editor Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Editor</Text>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Font size</Text>
          <View style={styles.fontSizeControl}>
            <TouchableOpacity
              style={styles.fsButton}
              onPress={() => {
                const newSize = Math.max(10, state.preferences.fontSize - 1);
                actions.updatePreferences({ fontSize: newSize });
              }}
            >
              <Text style={styles.fsButtonText}>−</Text>
            </TouchableOpacity>
            <Text style={styles.fsValue}>{state.preferences.fontSize}px</Text>
            <TouchableOpacity
              style={styles.fsButton}
              onPress={() => {
                const newSize = Math.min(24, state.preferences.fontSize + 1);
                actions.updatePreferences({ fontSize: newSize });
              }}
            >
              <Text style={styles.fsButtonText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* About */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>About</Text>
        <Text style={styles.aboutText}>Mobmark MVP — Typora-style Markdown editor for Android</Text>
      </View>
    </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#faf9f5' },
  section: {
    marginTop: 24,
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  importButton: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#bc6a3a',
    borderRadius: 8,
    alignItems: 'center',
  },
  importButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
  rowLabel: { fontSize: 16, color: '#1c1815' },
  fontSizeControl: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fsButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f0ede8',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  fsButtonText: { fontSize: 20, color: '#6b625a', lineHeight: 22 },
  fsValue: { fontSize: 16, fontWeight: '600', color: '#1c1815', minWidth: 40, textAlign: 'center' },
  aboutText: { fontSize: 14, color: '#999', paddingVertical: 12 },
});
