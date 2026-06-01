// app/index.tsx

import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  Pressable,
  Text,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../src/context/AppContext';
import { FileListItem } from '../src/components/FileListItem';
import { FileContextMenu } from '../src/components/FileContextMenu';
import { EmptyState } from '../src/components/EmptyState';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { scanDirectory, readFile, createFile, deleteFile, renameFile, importFile, getShareableUri, ensureMobmarkDir } from '../src/services/file.service';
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
  const fabAnimY = useRef(new Animated.Value(40)).current;
  const fabAnimOpacity = useRef(new Animated.Value(0)).current;
  const [loadingFile, setLoadingFile] = useState(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fabAnimY, { toValue: fabOpen ? 0 : 40, duration: 200, useNativeDriver: true }),
      Animated.timing(fabAnimOpacity, { toValue: fabOpen ? 1 : 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [fabOpen]);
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
    setLoadingFile(true);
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
    } finally {
      setLoadingFile(false);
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

  const handleContextShare = async () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    try {
      const shareUri = await getShareableUri(file.uri);
      await Sharing.shareAsync(shareUri, { mimeType: 'text/markdown', dialogTitle: file.name });
    } catch {
      Alert.alert('Error', 'Failed to share file.');
    }
  };

  const handleImport = async () => {
    setFabOpen(false);
    try {
      const pickerResult = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        multiple: true,
      });

      if (pickerResult.canceled) return;
      if (!pickerResult.assets?.length) {
        Alert.alert('Warning', 'No files selected.');
        return;
      }

      let imported = 0;
      for (const asset of pickerResult.assets) {
        if (!asset.name.toLowerCase().endsWith('.md')) continue;
        try {
          await importFile(asset.uri, currentDir, asset.name);
          imported++;
        } catch (e: any) {
          Alert.alert('Import error', `Failed: ${asset.name}\n${e?.message || String(e)}`);
        }
      }

      if (imported > 0) {
        await loadFiles();
      } else {
        Alert.alert('Warning', 'No .md files were imported. Only .md files are supported.');
      }
    } catch (e: any) {
      Alert.alert('Error', `Import failed: ${e?.message || String(e)}`);
    }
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
      if (err?.message === 'FILE_EXISTS') {
        Alert.alert('Error', 'A file with this name already exists.');
      }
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

      {/* Speed Dial FAB */}
      <Animated.View
        pointerEvents={fabOpen ? 'auto' : 'none'}
        style={[styles.fabOverlay, { opacity: fabAnimOpacity }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setFabOpen(false)} />
      </Animated.View>
      <Animated.View
        pointerEvents={fabOpen ? 'auto' : 'none'}
        style={[
          styles.fabGroup,
          { bottom: insets.bottom + 88 },
          { opacity: fabAnimOpacity, transform: [{ translateY: fabAnimY }] },
        ]}
      >
        <TouchableOpacity
          style={styles.fabMini}
          onPress={() => { setFabOpen(false); setShowNewFileInput(true); }}
        >
          <Ionicons name="document-text-outline" size={22} color="#6b625a" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.fabMini} onPress={handleImport}>
          <Ionicons name="download-outline" size={22} color="#6b625a" />
        </TouchableOpacity>
      </Animated.View>
      <TouchableOpacity
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
        onPress={() => setFabOpen(!fabOpen)}
      >
        <Ionicons name={fabOpen ? 'close' : 'add'} size={28} color="#fff" />
      </TouchableOpacity>

      <Modal visible={loadingFile} transparent animationType="fade">
        <View style={styles.loaderOverlay}>
          <View style={styles.loaderBox}>
            <ActivityIndicator size="large" color="#bc6a3a" />
            <Text style={styles.loaderText}>Loading...</Text>
          </View>
        </View>
      </Modal>

      <FileContextMenu
        visible={!!contextMenuTarget}
        fileName={contextMenuTarget?.name ?? ''}
        onRename={handleContextRename}
        onShare={handleContextShare}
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
  loaderOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  loaderBox: {
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    paddingVertical: 28,
    paddingHorizontal: 40,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  loaderText: { marginTop: 14, fontSize: 15, color: '#6b625a' },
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
  fabOverlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.15)',
    zIndex: 1,
  },
  fabGroup: {
    position: 'absolute',
    right: 30, // mini buttons centered under main FAB (56px - 44px) / 2 offset
    zIndex: 2,
    alignItems: 'flex-end',
    gap: 10,
  },
  fabMini: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fcfaf7',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  fab: {
    position: 'absolute',
    right: 24,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#bc6a3a',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    zIndex: 2,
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
