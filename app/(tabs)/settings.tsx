// app/settings.tsx

import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, ScrollView, TextInput } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/hooks/useTheme';
import { ThemeList } from '../../src/components/ThemeList';
import { PromptModal } from '../../src/components/PromptModal';
import { generateThemeId, filterImportedCSS } from '../../src/services/theme.service';
import { Theme } from '../../src/types';
import { loadTranslateConfig, saveTranslateConfig } from '../../src/services/translate.service';

const LANGUAGES: Array<{ code: string; name: string }> = [
  { code: 'en', name: 'English' },
  { code: 'zh', name: 'Chinese' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'ru', name: 'Russian' },
  { code: 'ar', name: 'Arabic' },
];

export default function SettingsScreen() {
  const { state, actions } = useApp();
  const { theme, themeName } = useTheme();
  const insets = useSafeAreaInsets();
  const [importing, setImporting] = useState(false);
  const [themePickerVisible, setThemePickerVisible] = useState(false);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);
  const [translateEndpoint, setTranslateEndpoint] = useState('');
  const [translateApiKey, setTranslateApiKey] = useState('');
  const [translateTargetLang, setTranslateTargetLang] = useState('en');
  const [translateModel, setTranslateModel] = useState('');
  const [langPickerVisible, setLangPickerVisible] = useState(false);

  useEffect(() => {
    loadTranslateConfig().then(c => {
      if (c) { setTranslateEndpoint(c.endpoint); setTranslateApiKey(c.apiKey); setTranslateTargetLang(c.targetLang); setTranslateModel(c.model); }
    });
  }, []);

  const handleSaveTranslate = async () => {
    const endpoint = translateEndpoint.trim();
    const key = translateApiKey.trim();
    const lang = translateTargetLang.trim();
    const model = translateModel.trim();
    if (!endpoint || !key || !lang || !model) {
      setPrompt({ title: 'Error', message: 'All fields are required.', level: 'error' });
      return;
    }
    await saveTranslateConfig({ endpoint, apiKey: key, targetLang: lang, model });
    setPrompt({ title: 'Saved', message: 'Translation config updated.', level: 'info' });
  };

  const handleImportCSS = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true });
      if (result.canceled || !result.assets?.[0]) { setImporting(false); return; }
      const asset = result.assets[0];
      const response = await fetch(asset.uri);
      const rawCSS = await response.text();
      const cssContent = filterImportedCSS(rawCSS);
      const t: Theme = { id: generateThemeId(), name: asset.name.replace(/\.css$/i, ''), cssContent, isPreset: false };
      await actions.addTheme(t);
      setPrompt({ title: 'Theme imported', message: `"${t.name}" added successfully.`, level: 'info' });
    } catch {
      setPrompt({ title: 'Error', message: 'Failed to import CSS file.', level: 'error' });
    } finally {
      setImporting(false);
    }
  };

  const activeTheme = state.themes.find(t => t.id === state.activeThemeId);
  const langName = LANGUAGES.find(l => l.code === translateTargetLang)?.name ?? translateTargetLang;

  return (
    <>
      <PromptModal visible={!!prompt} level={prompt?.level ?? 'info'} title={prompt?.title ?? ''} message={prompt?.message ?? ''} onClose={() => setPrompt(null)} />

      <ScrollView style={[styles.container, { backgroundColor: theme.bgColor }]} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        {/* THEME section */}
        <Text style={[styles.sectionTitle, { color: theme.mutedColor }]}>Theme</Text>
        <TouchableOpacity style={[styles.sectionCard, { borderColor: theme.borderColor, flexDirection: 'row', alignItems: 'center' }]} onPress={() => setThemePickerVisible(true)}>
          <View style={[styles.themeDot, { backgroundColor: getThemeBg(activeTheme?.cssContent ?? ''), borderColor: theme.borderColor }]} />
          <Text style={[styles.themeName, { color: theme.headingColor, flex: 1 }]}>{themeName}</Text>
          <Ionicons name="chevron-forward" size={20} color={theme.mutedColor} />
        </TouchableOpacity>

        {/* TRANSLATION section */}
        <Text style={[styles.sectionTitle, { color: theme.mutedColor, marginTop: 20 }]}>Translation</Text>
        <View style={[styles.sectionCard, { borderColor: theme.borderColor }]}>
          <View style={styles.fieldRow}>
            <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>API Endpoint</Text>
            <TextInput
              style={[styles.fieldInput, { color: theme.textColor, borderColor: theme.borderColor }]}
              value={translateEndpoint}
              onChangeText={setTranslateEndpoint}
              placeholder="https://api.openai.com/v1/chat/completions"
              placeholderTextColor={theme.mutedColor}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.fieldRow}>
            <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>API Key</Text>
            <TextInput
              style={[styles.fieldInput, { color: theme.textColor, borderColor: theme.borderColor }]}
              value={translateApiKey}
              onChangeText={setTranslateApiKey}
              placeholder="sk-..."
              placeholderTextColor={theme.mutedColor}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.fieldRow}>
            <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>Model</Text>
            <TextInput
              style={[styles.fieldInput, { color: theme.textColor, borderColor: theme.borderColor }]}
              value={translateModel}
              onChangeText={setTranslateModel}
              placeholder="gpt-4o-mini"
              placeholderTextColor={theme.mutedColor}
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <View style={styles.fieldRow}>
            <Text style={[styles.fieldLabel, { color: theme.mutedColor }]}>Target Language</Text>
            <TouchableOpacity
              style={[styles.fieldInput, styles.langPicker, { borderColor: theme.borderColor }]}
              onPress={() => setLangPickerVisible(true)}
            >
              <Text style={{ color: theme.textColor, fontSize: 15 }}>{langName} ({translateTargetLang})</Text>
              <Ionicons name="chevron-down" size={16} color={theme.mutedColor} />
            </TouchableOpacity>
          </View>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.accentColor }]} onPress={handleSaveTranslate}>
            <Text style={styles.saveBtnText}>Save</Text>
          </TouchableOpacity>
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

      {/* Language picker modal */}
      <Modal visible={langPickerVisible} transparent animationType="fade" onRequestClose={() => setLangPickerVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.langModalCard, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.borderColor }]}>
              <Text style={[styles.modalTitle, { color: theme.headingColor }]}>Target Language</Text>
              <TouchableOpacity onPress={() => setLangPickerVisible(false)}>
                <Text style={[styles.modalClose, { color: theme.mutedColor }]}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 320 }}>
              {LANGUAGES.map(l => (
                <TouchableOpacity
                  key={l.code}
                  style={[styles.langOption, { borderBottomColor: theme.borderColor }]}
                  onPress={() => { setTranslateTargetLang(l.code); setLangPickerVisible(false); }}
                >
                  <Text style={[styles.langName, { color: theme.textColor }]}>{l.name}</Text>
                  <Text style={[styles.langCode, { color: theme.mutedColor }]}>{l.code}</Text>
                  {translateTargetLang === l.code && <Ionicons name="checkmark" size={20} color={theme.accentColor} />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function getThemeBg(css: string): string {
  const match = css.match(/--bg-color\s*:\s*([^;]+);/);
  return match ? match[1].trim() : '#ffffff';
}

const styles = StyleSheet.create({
  container: { flex: 1, paddingHorizontal: 20, paddingTop: 12 },
  sectionTitle: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase', marginBottom: 8 },
  sectionCard: { borderWidth: 1, borderRadius: 10, padding: 14 },
  themeRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16,
    borderWidth: 1, borderRadius: 10,
  },
  themeDot: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, marginRight: 14 },
  themeName: { fontSize: 16, fontWeight: '600' },
  importButton: { margin: 12, marginTop: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 8, alignItems: 'center' },
  importButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center' },
  modalCard: { width: 320, maxHeight: '70%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitle: { fontSize: 17, fontWeight: '600' },
  modalClose: { fontSize: 20, padding: 4 },
  fieldRow: { marginBottom: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  fieldInput: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  langPicker: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  saveBtn: { paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginTop: 4 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  langModalCard: { width: 280, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  langOption: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  langName: { flex: 1, fontSize: 16 },
  langCode: { fontSize: 13, marginRight: 12 },
});
