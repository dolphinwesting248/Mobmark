// app/index.tsx

import React, { useState, useCallback } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  Text,
  StyleSheet,
  Alert,
  TextInput,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { useApp } from '../src/context/AppContext';
import { FileListItem } from '../src/components/FileListItem';
import { EmptyState } from '../src/components/EmptyState';
import { scanDirectory, readFile, createFile, deleteFile, renameFile } from '../src/services/file.service';
import { FileInfo, CurrentFile } from '../src/types';

export default function FileListScreen() {
  const { state, actions } = useApp();
  const router = useRouter();
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [currentDir, setCurrentDir] = useState(state.preferences.defaultDir);
  const [refreshing, setRefreshing] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileInfo | null>(null);

  const loadFiles = useCallback(async () => {
    try {
      const dir = currentDir || '';
      if (!dir) return;
      const entries = await scanDirectory(dir);
      setFiles(entries);
    } catch {
      Alert.alert('Error', 'Cannot read directory. Check storage permissions.');
    }
  }, [currentDir]);

  React.useEffect(() => {
    if (currentDir) loadFiles();
  }, [currentDir, loadFiles]);

  const handlePickDirectory = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: '*/*',
        copyToCacheDirectory: false,
      });
      if (!result.canceled && result.assets?.[0]) {
        const uri = result.assets[0].uri;
        const dirUri = uri.substring(0, uri.lastIndexOf('/') + 1);
        setCurrentDir(dirUri);
        actions.updatePreferences({ defaultDir: dirUri });
      }
    } catch {
      Alert.alert('Error', 'Cannot open file picker.');
    }
  };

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
    Alert.alert(file.name, '', [
      { text: 'Rename', onPress: () => setRenameTarget(file) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Delete', `Delete "${file.name}"?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                await deleteFile(file.uri);
                loadFiles();
              },
            },
          ]);
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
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

  React.useEffect(() => {
    if (!currentDir && state.preferences.defaultDir) {
      setCurrentDir(state.preferences.defaultDir);
    }
  }, [state.preferences.defaultDir]);

  if (!currentDir) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.promptText}>Select a folder to get started</Text>
        <TouchableOpacity style={styles.pickButton} onPress={handlePickDirectory}>
          <Text style={styles.pickButtonText}>Choose folder</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.dirBar}>
        <Text style={styles.dirText} numberOfLines={1}>
          📁 {currentDir}
        </Text>
        <TouchableOpacity onPress={handlePickDirectory}>
          <Text style={styles.changeDirBtn}>Change</Text>
        </TouchableOpacity>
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

      <TouchableOpacity
        style={styles.fab}
        onPress={() => setShowNewFileInput(true)}
      >
        <Text style={styles.fabText}>+</Text>
      </TouchableOpacity>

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
  promptText: { fontSize: 18, color: '#1c1815', marginBottom: 20, textAlign: 'center' },
  pickButton: {
    backgroundColor: '#bc6a3a',
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 8,
  },
  pickButtonText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  dirBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#f5f2ec',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  dirText: { flex: 1, fontSize: 12, color: '#72695e' },
  changeDirBtn: { fontSize: 14, color: '#bc6a3a', fontWeight: '600' },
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
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
  },
  fabText: { fontSize: 28, color: '#fff', lineHeight: 30 },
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
