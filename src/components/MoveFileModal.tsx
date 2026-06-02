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

interface Props {
  visible: boolean;
  sourceUri: string;
  sourceName: string;
  currentDir: string;
  onMove: (targetDir: string) => void;
  onClose: () => void;
}

export function MoveFileModal({ visible, sourceUri, sourceName, currentDir, onMove, onClose }: Props) {
  const [folders, setFolders] = useState<FolderEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!visible) return;
    setLoading(true);
    (async () => {
      try {
        const root = await ensureMobmarkDir();
        const all = await scanFoldersRecursive(root, root);
        // Exclude source itself and subfolders of source (can't move into self/child)
        const src = sourceUri.replace(/\/$/, '');
        const filtered = all.filter(f => {
          if (f.uri.replace(/\/$/, '') === src) return false; // same folder
          if (f.uri.startsWith(src + '/')) return false;     // subfolder of source
          return true;
        });
        setFolders(filtered);
      } catch {} finally {
        setLoading(false);
      }
    })();
  }, [visible]);

  const renderItem = useCallback(({ item }: { item: FolderEntry }) => {
    const depth = item.path ? item.path.split('/').filter(Boolean).length : 0;
    return (
      <TouchableOpacity
        style={[styles.folderRow, { paddingLeft: 20 + depth * 20 }]}
        onPress={() => onMove(item.uri)}
      >
        <Ionicons name="folder-outline" size={20} color="#bc6a3a" style={{ marginRight: 12 }} />
        <Text style={styles.folderName} numberOfLines={1}>{item.name}</Text>
      </TouchableOpacity>
    );
  }, [onMove]);

  // "Move here" option for current directory (keep in same folder)
  const isSameDir = sourceUri.replace(/\/[^/]+$/, '') === currentDir ||
    (sourceUri.endsWith('/') && currentDir === sourceUri);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.panel}>
          <View style={styles.header}>
            <Text style={styles.title}>Move "{sourceName}"</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.close}>✕</Text>
            </TouchableOpacity>
          </View>

          {!isSameDir && (
            <TouchableOpacity style={styles.moveHere} onPress={() => onMove(currentDir)}>
              <Ionicons name="arrow-down-circle-outline" size={22} color="#bc6a3a" style={{ marginRight: 12 }} />
              <Text style={styles.moveHereText}>Move to current folder</Text>
            </TouchableOpacity>
          )}

          <Text style={styles.sectionTitle}>Folders</Text>
          {loading ? (
            <Text style={styles.loading}>Loading...</Text>
          ) : (
            <FlatList
              data={folders}
              keyExtractor={item => item.uri}
              renderItem={renderItem}
              style={styles.list}
              ListEmptyComponent={<Text style={styles.empty}>No folders available</Text>}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'flex-end',
  },
  panel: {
    maxHeight: '70%',
    backgroundColor: '#fcfaf7',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    borderTopWidth: 1,
    borderColor: '#ddd5ca',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#1c1815' },
  close: { fontSize: 20, color: '#999', padding: 4 },
  moveHere: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
    backgroundColor: 'rgba(188,106,58,0.06)',
  },
  moveHereText: { fontSize: 16, color: '#bc6a3a', fontWeight: '600' },
  sectionTitle: {
    fontSize: 13, fontWeight: '700', color: '#999', textTransform: 'uppercase',
    letterSpacing: 0.5, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6,
  },
  list: { flexGrow: 0 },
  loading: { textAlign: 'center', color: '#999', marginTop: 24, fontSize: 14 },
  empty: { textAlign: 'center', color: '#999', marginTop: 24, fontSize: 14 },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingRight: 20,
  },
  folderName: { fontSize: 15, color: '#6b625a' },
});
