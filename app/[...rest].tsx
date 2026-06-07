import { useEffect } from 'react';
import { View, ActivityIndicator, Text, Alert } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { useApp } from '../src/context/AppContext';
import { ensureMobmarkDir, addRecentFile } from '../src/services/file.service';

export default function CatchAllRoute() {
  const params = useLocalSearchParams();
  const { actions } = useApp();
  const router = useRouter();

  useEffect(() => {
    const restRaw = params.rest;
    const path = Array.isArray(restRaw) ? restRaw.join('/') : (String(restRaw || ''));
    console.log('[catch-all] raw:', restRaw, 'path:', path);

    if (!path) {
      router.replace('/');
      return;
    }

    (async () => {
      try {
        const uri = 'content://' + path;
        console.log('[catch-all] trying content URI:', uri);
        const tmpUri = FileSystem.cacheDirectory + 'external-' + Date.now() + '.md';
        await FileSystem.copyAsync({ from: uri, to: tmpUri });
        const content = await FileSystem.readAsStringAsync(tmpUri, { encoding: FileSystem.EncodingType.UTF8 });
        await FileSystem.deleteAsync(tmpUri, { idempotent: true });

        // Derive filename from content — if not markdown, abort
        if (!content || !content.trim()) throw new Error('Empty file');

        const docId = path.split('/').pop() || 'imported';
        const name = docId + '.md';
        console.log('[catch-all] content length:', content.length);
        const root = await ensureMobmarkDir();
        const destUri = root.replace(/\/$/, '') + '/' + name;
        await FileSystem.writeAsStringAsync(destUri, content, { encoding: FileSystem.EncodingType.UTF8 });
        addRecentFile(destUri, name);
        actions.openFile({ uri: destUri, name, content });
        router.replace('/editor');
      } catch (e: any) {
        console.log('[catch-all] error:', e?.message);
        Alert.alert('Import failed', e?.message || 'Unknown error');
        router.replace('/');
      }
    })();
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40 }}>
      <ActivityIndicator size="large" />
      <Text style={{ marginTop: 16 }}>Importing file...</Text>
    </View>
  );
}
