// app/index.tsx

import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  Text,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { FileListItem } from '../src/components/FileListItem';
import { FileContextMenu } from '../src/components/FileContextMenu';
import { EmptyState } from '../src/components/EmptyState';
import { scanDirectory, readFile, createFile, deleteFile, renameFile, ensureMobmarkDir, importFile } from '../src/services/file.service';
import * as DocumentPicker from 'expo-document-picker';
import { FileInfo, CurrentFile } from '../src/types';

export default function FileListScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [currentDir, setCurrentDir] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileInfo | null>(null);
  const [contextMenuTarget, setContextMenuTarget] = useState<FileInfo | null>(null);
  const [fabOpen, setFabOpen] = useState(false);
  const [initializing, setInitializing] = useState(true);

  // On mount, ensure and use the default mobmark directory
  useEffect(() => {
    (async () => {
      try {
        const dir = await ensureMobmarkDir();
        setCurrentDir(dir);
        const entries = await scanDirectory(dir);
        setFiles(entries);
      } catch {
        Alert.alert('Error', 'Cannot access file storage.');
      } finally {
        setInitializing(false);
      }
    })();
  }, []);

  const loadFiles = useCallback(async () => {
    if (!currentDir) return;
    try {
      const entries = await scanDirectory(currentDir);
      setFiles(entries);
    } catch {
      Alert.alert('Error', 'Cannot read directory. Check storage permissions.');
    }
  }, [currentDir]);

  const handleOpenFile = async (file: FileInfo) => {
    try {
      const content = await readFile(file.uri);
      const currentFile: CurrentFile = {
        uri: file.uri,
        name: file.name,
        content,
      };
      actions.openFile(currentFile);
      router.push('/editor');
    } catch (err: any) {
      if (err?.message === 'FILE_NOT_FOUND') {
        Alert.alert('File not found', 'This file has been deleted.');
        loadFiles();
      } else {
        Alert.alert('Error', 'Unsupported file encoding.');
      }
    }
  };

  const handleLongPress = (file: FileInfo) => {
    setContextMenuTarget(file);
  };

  const handleContextRename = () => {
    const file = contextMenuTarget;
    setContextMenuTarget(null);
    if (file) setRenameTarget(file);
  };

  const handleContextDelete = () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    deleteFile(file.uri).then(() => loadFiles());
  };

  const handleCreateFile = async () => {
    const name = newFileName.trim();
    if (!name) return;
    try {
      await createFile(currentDir, name);
      setNewFileName('');
      setShowNewFileInput(false);
      loadFiles();
    } catch (err: any) {
      Alert.alert('Error', 'Cannot create file.');
    }
  };

  const handleImport = async () => {
    setFabOpen(false);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['text/markdown', 'text/*', '*/*'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      await importFile(asset.uri, asset.name);
      loadFiles();
    } catch {
      Alert.alert('Error', 'Cannot import file.');
    }
  };

  const handleRename = async () => {
    if (!renameTarget) return;
    const newName = newFileName.trim();
    if (!newName) return;
    try {
      const updated = await renameFile(renameTarget.uri, newName);
      if (state.currentFile && state.currentFile.uri === renameTarget.uri) {
        actions.openFile({ ...state.currentFile, name: updated.name, uri: updated.uri });
      }
      setNewFileName('');
      setRenameTarget(null);
      loadFiles();
    } catch (err: any) {
      if (err?.message === 'FILE_EXISTS') {
        Alert.alert('Error', 'A file with this name already exists.');
      }
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadFiles();
    setRefreshing(false);
  };

  if (initializing) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.promptText}>Loading...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={[styles.dirBar, { paddingTop: insets.top + 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="folder-outline" size={18} color="#1c1815" style={{ marginRight: 6 }} />
          <Text style={styles.dirText}>Mobmark</Text>
        </View>
        <Text style={styles.dirPath}>{files.length} files</Text>
      </View>

      <FlatList
        data={files}
        keyExtractor={(item) => item.uri}
        renderItem={({ item }) => (
          <FileListItem
            file={item}
            onPress={() => handleOpenFile(item)}
            onLongPress={() => handleLongPress(item)}
          />
        )}
        ListEmptyComponent={<EmptyState />}
        refreshing={refreshing}
        onRefresh={onRefresh}
        contentContainerStyle={files.length === 0 ? { flex: 1 } : undefined}
      />

      {/* FAB group with overlay */}
      {fabOpen && (
        <Pressable style={styles.fabOverlay} onPress={() => setFabOpen(false)}>
          <View />
        </Pressable>
      )}
      {fabOpen && (
        <>
          <TouchableOpacity
            style={[styles.fabMini, { bottom: insets.bottom + 96 }]}
            onPress={() => { setFabOpen(false); setShowNewFileInput(true); }}
          >
            <Ionicons name="add-outline" size={22} color="#6b625a" />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.fabMini, { bottom: insets.bottom + 152 }]}
            onPress={handleImport}
          >
            <Ionicons name="download-outline" size={22} color="#6b625a" />
          </TouchableOpacity>
        </>
      )}
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
        onPress={() => setFabOpen(!fabOpen)}
      >
        <Ionicons name={fabOpen ? 'close' : 'add'} size={28} color="#fff" />
      </TouchableOpacity>

      <FileContextMenu
        visible={!!contextMenuTarget}
        fileName={contextMenuTarget?.name ?? ''}
        onRename={handleContextRename}
        onDelete={handleContextDelete}
        onClose={() => setContextMenuTarget(null)}
      />

      <Modal visible={showNewFileInput || !!renameTarget} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>
              {renameTarget ? 'Rename file' : 'New file'}
            </Text>
            <TextInput
              style={styles.modalInput}
              placeholder={renameTarget ? renameTarget.name : 'filename.md'}
              value={newFileName}
              onChangeText={setNewFileName}
              autoFocus
              onSubmitEditing={renameTarget ? handleRename : handleCreateFile}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                onPress={() => {
                  setShowNewFileInput(false);
                  setRenameTarget(null);
                  setNewFileName('');
                }}
              >
                <Text style={styles.modalCancel}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={renameTarget ? handleRename : handleCreateFile}>
                <Text style={styles.modalOk}>
                  {renameTarget ? 'Rename' : 'Create'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#faf9f5' },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#faf9f5',
    paddingHorizontal: 40,
  },
  promptText: { fontSize: 18, color: '#6b625a' },
  dirBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#f5f2ec',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  dirText: { fontSize: 14, color: '#1c1815', fontWeight: '600' },
  dirPath: { fontSize: 12, color: '#72695e' },
  fab: {
    position: 'absolute',
    bottom: 24,
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#bc6a3a',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
  },
  fabOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  fabMini: {
    position: 'absolute',
    right: 32,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fcfaf7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd5ca',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 24,
    width: '80%',
    maxWidth: 340,
  },
  modalTitle: { fontSize: 18, fontWeight: '600', color: '#1c1815', marginBottom: 16 },
  modalInput: {
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    marginBottom: 16,
  },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 20 },
  modalCancel: { fontSize: 16, color: '#999' },
  modalOk: { fontSize: 16, color: '#bc6a3a', fontWeight: '600' },
});
