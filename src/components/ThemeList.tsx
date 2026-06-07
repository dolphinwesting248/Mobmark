// src/components/ThemeList.tsx

import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Theme } from '../types';
import { useApp } from '../context/AppContext';
import { useTheme } from '../hooks/useTheme';
import { PromptModal } from './PromptModal';

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function ThemeList() {
  const { state, actions } = useApp();
  const { theme } = useTheme();
  const [deleteTarget, setDeleteTarget] = useState<Theme | null>(null);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);

  const handleLongPress = (t: Theme) => {
    if (t.isPreset) {
      setPrompt({ title: 'Cannot delete', message: 'The default preset theme cannot be deleted.', level: 'warning' });
      return;
    }
    if (t.id === state.activeThemeId) {
      setPrompt({ title: 'Cannot delete', message: 'This theme is currently active. Switch to another theme first.', level: 'warning' });
      return;
    }
    setDeleteTarget(t);
  };

  const handleConfirmDelete = () => {
    if (deleteTarget) actions.deleteTheme(deleteTarget.id);
    setDeleteTarget(null);
  };

  return (
    <>
      <PromptModal visible={!!prompt} level={prompt?.level ?? 'info'} title={prompt?.title ?? ''} message={prompt?.message ?? ''} onClose={() => setPrompt(null)} />
      <PromptModal
        visible={!!deleteTarget}
        level="warning"
        title="Delete theme"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />

      <View style={styles.container}>
        {state.themes.map((t) => (
          <TouchableOpacity
            key={t.id}
            style={[styles.row, { borderBottomColor: theme.borderColor }, t.id === state.activeThemeId && { backgroundColor: hexToRgba(theme.accentColor, 0.08) }]}
            onPress={() => actions.selectTheme(t.id)}
            onLongPress={() => handleLongPress(t)}
          >
            <View style={styles.colorPreview}>
              <View style={[styles.colorDot, { backgroundColor: getPreviewBg(t.cssContent), borderColor: theme.borderColor }]} />
            </View>
            <Text style={[styles.name, { color: theme.headingColor }]}>{t.name}</Text>
            {t.isPreset && (
              <Text style={[styles.badge, { color: theme.accentColor, backgroundColor: hexToRgba(theme.accentColor, 0.12) }]}>PRESET</Text>
            )}
            {t.id === state.activeThemeId && <Text style={[styles.check, { color: theme.accentColor }]}>✓</Text>}
          </TouchableOpacity>
        ))}
      </View>
    </>
  );
}

function getPreviewBg(css: string): string {
  for (const name of ['--bg-color', '--background-color', '--background']) {
    const m = css.match(new RegExp(name + '\\s*:\\s*([^;]+);'));
    if (m) return m[1].trim();
  }
  return '#ffffff';
}

const styles = StyleSheet.create({
  container: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  colorPreview: { marginRight: 14 },
  colorDot: { width: 28, height: 28, borderRadius: 14, borderWidth: 1 },
  name: { flex: 1, fontSize: 16 },
  badge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4, overflow: 'hidden', marginRight: 8 },
  check: { fontSize: 18, fontWeight: '600' },
});
