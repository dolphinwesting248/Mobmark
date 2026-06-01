// src/components/ThemeList.tsx

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { Theme } from '../types';
import { useApp } from '../context/AppContext';

export function ThemeList() {
  const { state, actions } = useApp();

  const handleDelete = (theme: Theme) => {
    if (theme.isPreset) return;
    if (theme.id === state.activeThemeId) {
      Alert.alert('Cannot delete', 'This theme is currently active. Switch to another first.');
      return;
    }
    Alert.alert('Delete theme', `Delete "${theme.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => actions.deleteTheme(theme.id),
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {state.themes.map((theme) => (
        <TouchableOpacity
          key={theme.id}
          style={[
            styles.row,
            theme.id === state.activeThemeId && styles.activeRow,
          ]}
          onPress={() => actions.selectTheme(theme.id)}
          onLongPress={() => handleDelete(theme)}
        >
          <View style={styles.colorPreview}>
            <View
              style={[styles.colorDot, { backgroundColor: getPreviewBg(theme.cssContent) }]}
            />
          </View>
          <Text style={styles.name}>{theme.name}</Text>
          {theme.isPreset && <Text style={styles.badge}>PRESET</Text>}
          {theme.id === state.activeThemeId && <Text style={styles.check}>✓</Text>}
        </TouchableOpacity>
      ))}
    </View>
  );
}

function getPreviewBg(css: string): string {
  const match = css.match(/--bg-color\s*:\s*([^;]+);/);
  return match ? match[1].trim() : '#ffffff';
}

const styles = StyleSheet.create({
  container: { marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e0e0e0',
  },
  activeRow: { backgroundColor: 'rgba(188, 106, 58, 0.08)' },
  colorPreview: { marginRight: 14 },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ddd',
  },
  name: { flex: 1, fontSize: 16, color: '#1c1815' },
  badge: {
    fontSize: 10,
    fontWeight: '700',
    color: '#bc6a3a',
    backgroundColor: 'rgba(188, 106, 58, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: 'hidden',
    marginRight: 8,
  },
  check: { fontSize: 18, color: '#bc6a3a', fontWeight: '600' },
});
