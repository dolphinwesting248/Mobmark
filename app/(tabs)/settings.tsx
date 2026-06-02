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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/hooks/useTheme';
import { ThemeList } from '../../src/components/ThemeList';
import { PromptModal } from '../../src/components/PromptModal';
import { generateThemeId } from '../../src/services/theme.service';
import { Theme } from '../../src/types';

export default function SettingsScreen() {
  const { state, actions } = useApp();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [importing, setImporting] = useState(false);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);

  const handleImportCSS = async () => {
    setImporting(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: true,
      });

      if (result.canceled || !result.assets?.[0]) {
        setImporting(false);
        return;
      }

      const asset = result.assets[0];
      // Use fetch to read content URIs that expo-file-system/legacy cannot touch
      const response = await fetch(asset.uri);
      const cssContent = await response.text();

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
      <ScrollView style={[styles.container, { backgroundColor: theme.bgColor }]} contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        <ThemeList />
        <TouchableOpacity
          style={[styles.importButton, { backgroundColor: theme.accentColor }]}
          onPress={handleImportCSS}
          disabled={importing}
        >
          <Text style={styles.importButtonText}>
            {importing ? 'Importing...' : 'Import CSS theme'}
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#faf9f5', paddingHorizontal: 20, paddingTop: 12 },
  importButton: {
    marginTop: 16,
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: '#bc6a3a',
    borderRadius: 8,
    alignItems: 'center',
  },
  importButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
