// src/components/EmptyState.tsx

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

export function EmptyState() {
  const { theme } = useTheme();
  return (
    <View style={styles.container}>
      <Ionicons name="folder-open-outline" size={48} color={theme.mutedColor} style={styles.icon} />
      <Text style={[styles.title, { color: theme.headingColor }]}>No markdown files</Text>
      <Text style={[styles.subtitle, { color: theme.mutedColor }]}>Tap + to create a new file</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 },
  icon: { marginBottom: 16 },
  title: { fontSize: 18, fontWeight: '600', marginBottom: 8 },
  subtitle: { fontSize: 14 },
});
