// src/components/MoveFileModal.tsx

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FolderEntry, scanFoldersRecursive, ensureMobmarkDir } from '../services/file.service';
import { useTheme } from '../hooks/useTheme';

interface Props {
  visible: boolean;
  sourceUri: string;
  sourceName: string;
  bulkCount?: number;       // >0 = bulk mode, show "Move N files"
  bulkUris?: string[];      // excluded from folder filter in bulk mode
  onMove: (targetDir: string) => void;
  onClose: () => void;
}

const ITEM_HEIGHT = 46;

export function MoveFileModal({ visible, sourceUri, sourceName, bulkCount, bulkUris, onMove, onClose }: Props) {
  const { theme } = useTheme();
  const [folders, setFolders] = useState<FolderEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    (async () => {
      try {
        const root = await ensureMobmarkDir();
        const all = await scanFoldersRecursive(root, root);
        const isBulk = bulkCount && bulkCount > 1;
        const srcSet = isBulk && bulkUris ? new Set(bulkUris.map(u => u.replace(/\/$/, ''))) : null;
        const src = sourceUri.replace(/\/$/, '');
        const filtered = all.filter(f => {
          const fNorm = f.uri.replace(/\/$/, '');
          if (isBulk && srcSet) {
            // Bulk: exclude selected files' own directories and subdirectories
            if (srcSet.has(fNorm)) return false;
            if ([...srcSet].some(s => fNorm.startsWith(s + '/'))) return false;
            // Also exclude if any selected file is inside this folder (nonsensical move)
            return true;
          }
          if (fNorm === src) return false;
          if (fNorm.startsWith(src + '/')) return false;
          return true;
        });
        // Prepend root directory so user can move to top level
        const rootEntry: FolderEntry = { uri: root, name: 'Mobmark', path: '' };
        setFolders([rootEntry, ...filtered]);
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, [visible]);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }),
    [],
  );

  const renderItem = useCallback(({ item }: { item: FolderEntry }) => {
    const depth = item.path ? item.path.split('/').filter(Boolean).length : 0;
    return (
      <TouchableOpacity
        style={[styles.folderRow, { paddingLeft: 20 + depth * 20, height: ITEM_HEIGHT }]}
        onPress={() => onMove(item.uri)}
      >
        <Ionicons name="folder-outline" size={20} color={theme.accentColor} style={{ marginRight: 12 }} />
        <Text style={[styles.folderName, { color: theme.textColor }]} numberOfLines={1}>{item.name}</Text>
      </TouchableOpacity>
    );
  }, [onMove, theme]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={[styles.menu, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
          <View style={[styles.header, { borderBottomColor: theme.borderColor }]}>
            <Text style={[styles.title, { color: theme.headingColor }]}>{(bulkCount && bulkCount > 1) ? `Move ${bulkCount} files` : `Move "${sourceName}"`}</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={[styles.close, { color: theme.mutedColor }]}>✕</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <Text style={[styles.loading, { color: theme.mutedColor }]}>Loading...</Text>
          ) : (
            <FlatList
              data={folders}
              keyExtractor={item => item.uri}
              renderItem={renderItem}
              getItemLayout={getItemLayout}
              style={styles.list}
              ListEmptyComponent={<Text style={[styles.empty, { color: theme.mutedColor }]}>No folders available</Text>}
              removeClippedSubviews
              windowSize={7}
            />
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menu: {
    width: 300,
    maxHeight: '65%',
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  title: { fontSize: 16, fontWeight: '600', color: '#1c1815', flex: 1 },
  close: { fontSize: 20, color: '#999', padding: 4, paddingLeft: 12 },
  list: { flexGrow: 0, maxHeight: 320 },
  loading: { textAlign: 'center', color: '#999', paddingVertical: 32, fontSize: 14 },
  empty: { textAlign: 'center', color: '#999', paddingVertical: 32, fontSize: 14 },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 20,
  },
  folderName: { fontSize: 15, color: '#6b625a' },
});
