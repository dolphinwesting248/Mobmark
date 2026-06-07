// app/_layout.tsx

import React, { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as FileSystem from 'expo-file-system/legacy';
import { AppProvider, useApp } from '../src/context/AppContext';
import { useTheme } from '../src/hooks/useTheme';
import { ensureMobmarkDir, addRecentFile } from '../src/services/file.service';
import { View, ActivityIndicator } from 'react-native';

async function importAndOpen(rawUrl: string, actions: any, router: any) {
  try {
    // Convert mobmark:// → content:// or file:// (Expo Router link-intent transformation)
    let uri = rawUrl;
    if (uri.startsWith('mobmark://')) {
      uri = 'content://' + uri.slice('mobmark://'.length);
    }

    const name = decodeURIComponent(uri.split('/').pop() || 'imported.md');
    if (!name.endsWith('.md')) return;

    let content: string;
    if (uri.startsWith('content://')) {
      const tmpUri = FileSystem.cacheDirectory + 'external-' + Date.now() + '.md';
      await FileSystem.copyAsync({ from: uri, to: tmpUri });
      content = await FileSystem.readAsStringAsync(tmpUri, { encoding: FileSystem.EncodingType.UTF8 });
      await FileSystem.deleteAsync(tmpUri, { idempotent: true });
    } else {
      content = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });
    }

    const root = await ensureMobmarkDir();
    const destUri = root.replace(/\/$/, '') + '/' + name;
    await FileSystem.writeAsStringAsync(destUri, content, { encoding: FileSystem.EncodingType.UTF8 });
    addRecentFile(destUri, name);
    actions.openFile({ uri: destUri, name, content });
    router.push('/editor');
  } catch {}
}

function RootNavigator() {
  const { state, actions } = useApp();
  const { theme } = useTheme();
  const router = useRouter();
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    // Handle warm start (app already open, another file opened)
    const sub = Linking.addEventListener('url', (event) => {
      if (event.url) importAndOpen(event.url, actionsRef.current, routerRef.current);
    });
    return () => sub.remove();
  }, []);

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
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppProvider>
      <RootNavigator />
    </AppProvider>
  );
}
