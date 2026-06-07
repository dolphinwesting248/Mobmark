// app/_layout.tsx

import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, useApp } from '../src/context/AppContext';
import { useTheme } from '../src/hooks/useTheme';
import { View, Text, TouchableOpacity, Modal, ActivityIndicator, StyleSheet } from 'react-native';

function RootNavigator() {
  const { state, cachePrompt, cacheDownloading, cacheProgress, onDownloadCaches, onSkipCaches } = useApp();
  const { theme } = useTheme();

  if (state.themes.length === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bgColor }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.bgColor },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
        <Stack.Screen name="editor" options={{ animation: 'slide_from_right' }} />
      </Stack>

      {/* Cache download prompt */}
      <Modal visible={cachePrompt} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={[styles.card, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
            <Text style={[styles.title, { color: theme.headingColor }]}>Offline resources</Text>
            <Text style={[styles.body, { color: theme.textColor }]}>
              Mermaid (flowcharts) and KaTeX (math) need ~2MB of resources for offline use.{'\n\n'}
              Download now over Wi-Fi, or skip to load on-demand from the internet.
            </Text>
            {cacheDownloading ? (
              <View style={styles.progressSection}>
                <View style={[styles.progressBar, { backgroundColor: theme.borderColor }]}>
                  <View style={[styles.progressFill, { backgroundColor: theme.accentColor, flex: cacheProgress.done }]} />
                  <View style={{ flex: Math.max(cacheProgress.total - cacheProgress.done, 0.01) }} />
                </View>
                <Text style={[styles.progressText, { color: theme.mutedColor }]}>
                  {cacheProgress.done}/{cacheProgress.total} files
                </Text>
              </View>
            ) : (
              <View style={styles.buttons}>
                <TouchableOpacity onPress={onSkipCaches} style={styles.skipBtn}>
                  <Text style={[styles.skipText, { color: theme.mutedColor }]}>Skip</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={onDownloadCaches} style={[styles.downloadBtn, { backgroundColor: theme.accentColor }]}>
                  <Text style={styles.downloadText}>Download</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.45)', padding: 28 },
  card: { width: '100%', maxWidth: 320, borderRadius: 16, padding: 24, borderWidth: 1 },
  title: { fontSize: 18, fontWeight: '700', marginBottom: 12 },
  body: { fontSize: 14, lineHeight: 21 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 12 },
  skipBtn: { paddingVertical: 10, paddingHorizontal: 18 },
  skipText: { fontSize: 15, fontWeight: '600' },
  downloadBtn: { paddingVertical: 10, paddingHorizontal: 22, borderRadius: 10 },
  downloadText: { fontSize: 15, fontWeight: '700', color: '#fff' },
  progressSection: { marginTop: 20 },
  progressBar: { height: 6, borderRadius: 3, overflow: 'hidden', flexDirection: 'row' },
  progressFill: { height: '100%', borderRadius: 3 },
  progressText: { fontSize: 12, textAlign: 'center', marginTop: 8 },
});

export default function RootLayout() {
  return (
    <AppProvider>
      <RootNavigator />
    </AppProvider>
  );
}
