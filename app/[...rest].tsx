import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as FileSystem from 'expo-file-system/legacy';
import { useApp } from '../src/context/AppContext';
import { ensureMobmarkDir, addRecentFile } from '../src/services/file.service';

export default function CatchAllRoute() {
  const params = useLocalSearchParams<{ rest: string[] }>();
  const { actions } = useApp();
  const router = useRouter();

  useEffect(() => {
    const path = (params.rest || []).join('/');
    if (!path || !path.endsWith('.md')) {
      router.replace('/');
      return;
    }

    (async () => {
      try {
        const uri = 'content://' + path;
        const name = decodeURIComponent(path.split('/').pop() || 'imported.md');
        let content: string;
        if (uri.startsWith('content://')) {
          const tmpUri = FileSystem.cacheDirectory + 'ext-' + Date.now() + '.md';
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
        router.replace('/editor');
      } catch {
        router.replace('/');
      }
    })();
  }, []);

  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" />
    </View>
  );
}
