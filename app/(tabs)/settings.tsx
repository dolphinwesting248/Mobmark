// app/settings.tsx

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, ScrollView, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/hooks/useTheme';
import { ThemeList } from '../../src/components/ThemeList';
import { PromptModal } from '../../src/components/PromptModal';
import { generateThemeId } from '../../src/services/theme.service';
import { Theme } from '../../src/types';

export default function SettingsScreen() {
  const { state, actions } = useApp();
  const { theme, themeName } = useTheme();
  const insets = useSafeAreaInsets();
  const [importing, setImporting] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);

  const activeTheme = state.themes.find(t => t.id === state.activeThemeId);

  // Font size: use stored pref if user has changed it, otherwise read from theme CSS, default 13
  const themeFontSize = parseThemeFontSize(activeTheme?.cssContent ?? '') || 13;
  const effectiveFontSize = state.preferences.fontSize !== 15
    ? state.preferences.fontSize   // user-set override
    : themeFontSize;               // theme default

  const handleImportCSS = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.[0]) { setImporting(false); return; }
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const cssContent = await response.text();
      const t: Theme = { id: generateThemeId(), name: asset.name.replace(/\.css$/i, ''), cssContent, isPreset: false };
      await actions.addTheme(t);
      setPrompt({ title: 'Theme imported', message: `"${t.name}" added successfully.`, level: 'info' });
    } catch {
      setPrompt({ title: 'Error', message: 'Failed to import CSS file.', level: 'error' });
    } finally {
      setImporting(false);
    }
  };

  return (
    <>
      <PromptModal visible={!!prompt} level={prompt?.level ?? 'info'} title={prompt?.title ?? ''} message={prompt?.message ?? ''} onClose={() => setPrompt(null)} />

      <ScrollView style={[styles.container, { backgroundColor: theme.bgColor }]} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        {/* Active theme display */}
        <TouchableOpacity style={[styles.themeRow, { borderColor: theme.borderColor }]} onPress={() => setThemePickerVisible(true)}>
          <View style={[styles.themeDot, { backgroundColor: getThemeBg(activeTheme?.cssContent ?? ''), borderColor: theme.borderColor }]} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.themeLabel, { color: theme.mutedColor }]}>Theme</Text>
            <Text style={[styles.themeName, { color: theme.headingColor }]}>{themeName}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedColor} />
        </TouchableOpacity>

        {/* Style adjustments */}
        <Text style={[styles.sectionLabel, { color: theme.mutedColor }]}>Style</Text>
        <View style={[styles.adjRow, { borderColor: theme.borderColor }]}>
          <Text style={[styles.adjLabel, { color: theme.headingColor }]}>Font size</Text>
          <View style={styles.adjControl}>
            <TouchableOpacity style={[styles.adjBtn, { borderColor: theme.borderColor, backgroundColor: theme.bgColor }]} onPress={() => actions.updatePreferences({ fontSize: Math.max(10, effectiveFontSize - 1) })}>
              <Text style={[styles.adjBtnText, { color: theme.textColor }]}>−</Text>
            </TouchableOpacity>
            <Text style={[styles.adjValue, { color: theme.headingColor }]}>{effectiveFontSize}px</Text>
            <TouchableOpacity style={[styles.adjBtn, { borderColor: theme.borderColor, backgroundColor: theme.bgColor }]} onPress={() => actions.updatePreferences({ fontSize: Math.min(24, effectiveFontSize + 1) })}>
              <Text style={[styles.adjBtnText, { color: theme.textColor }]}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

      </ScrollView>

      {/* Theme picker modal */}
      <Modal visible={themePickerVisible} transparent animationType="fade" onRequestClose={() => setThemePickerVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.borderColor }]}>
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>Choose theme</Text>
              <TouchableOpacity onPress={() => setThemePickerVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>✕</Text>
              </TouchableOpacity>
            </View>
            <ThemeList />
            <TouchableOpacity style={[styles.importButton, { backgroundColor: theme.accentColor }]} onPress={handleImportCSS} disabled={importing}>
              <Text style={styles.importButtonText}>{importing ? 'Importing...' : 'Import CSS theme'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

function parseThemeFontSize(css: string): number | null {
  const match = css.match(/html\s*\{[^}]*font-size\s*:\s*(\d+)px/);
  if (match) return parseInt(match[1], 10);
  return null;
}

function getThemeBg(css: string): string {
  const match = css.match(/--bg-color\s*:\s*([^;]+);/);
  return match ? match[1].trim() : '#ffffff';
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  themeRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16,
    borderWidth: 1, borderRadius: 10,
  },
  themeDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, marginRight: 14 },
  themeLabel: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', marginBottom: 2 },
  themeName: { fontSize: 16, fontWeight: '600' },
  importButton: { margin: 12, marginTop: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center' },
  importButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { width: 320, maxHeight: '70%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontSize: 17, fontWeight: '600' },
  modalClose: { fontSize: 20, padding: 4 },
  sectionLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginTop: 24, marginBottom: 8 },
  adjRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 16, borderWidth: 1, borderRadius: 10 },
  adjLabel: { fontSize: 15 },
  adjControl: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  adjBtn: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  adjBtnText: { fontSize: 18, lineHeight: 20 },
  adjValue: { fontSize: 15, fontWeight: '600', minWidth: 36, textAlign: 'center' },
});
