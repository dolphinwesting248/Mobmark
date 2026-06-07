// app/index.tsx
import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Text,
  StyleSheet,
  TextInput,
  Modal,
  ActivityIndicator,
  Animated,
  BackHandler,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../../src/context/AppContext';
import { useTheme } from '../../src/hooks/useTheme';
import { FileListItem } from '../../src/components/FileListItem';
import { FileContextMenu } from '../../src/components/FileContextMenu';
import { BulkContextMenu } from '../../src/components/BulkContextMenu';
import { EmptyState } from '../../src/components/EmptyState';
import { PromptModal } from '../../src/components/PromptModal';
import { SearchModal } from '../../src/components/SearchModal';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scanDirectory, readFile, createFile, createFolder, deleteFile, renameFile, importFile, moveFile, getShareableUri, ensureMobmarkDir, addRecentFile, removeRecentFile, clearRecentFiles, loadRecentFiles, updateRenamedFile } from '../../src/services/file.service';
import { MoveFileModal } from '../../src/components/MoveFileModal';
import { FileInfo, CurrentFile } from '../../src/types';
import { createWebDAVProvider } from '../../src/services/sync.webdav';
import { createRestProvider } from '../../src/services/sync.rest';
import { SyncProvider } from '../../src/services/sync.provider';

const PINNED_KEY = 'mobmark_pinned_files';
const SYNC_ENABLED_KEY = 'mobmark_sync_enabled';
const FILE_SORT_KEY = 'mobmark_file_sort';

type SortBy = 'name' | 'date' | 'size';
type SortOrder = 'asc' | 'desc';

export default function FileListScreen() {
  const { state, actions } = useApp();
  const { theme } = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const colors = {
    bg: theme.bgColor,
    text: theme.textColor,
    heading: theme.headingColor,
    accent: theme.accentColor,
    border: theme.borderColor,
    muted: theme.mutedColor,
    surface: theme.bgColor, // lighter surface
  };
  const [files, setFiles] = useState<FileInfo[]>([]);
  const [currentDir, setCurrentDir] = useState('');
  const mobmarkRootRef = useRef('');
  const currentDirRef = useRef('');
  currentDirRef.current = currentDir;
  const [newFileName, setNewFileName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewFileInput, setShowNewFileInput] = useState(false);
  const [showNewFolderInput, setShowNewFolderInput] = useState(false);
  const [renameTarget, setRenameTarget] = useState<FileInfo | null>(null);
  const [contextMenuTarget, setContextMenuTarget] = useState<FileInfo | null>(null);
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<FileInfo | null>(null);
  const [moveTarget, setMoveTarget] = useState<FileInfo | null>(null);
  const [bulkMoveUris, setBulkMoveUris] = useState<string[] | null>(null);
  const [prompt, setPrompt] = useState<{ title: string; message: string; level: 'info' | 'warning' | 'error' } | null>(null);
  const [searchVisible, setSearchVisible] = useState(false);
  const [recentVisible, setRecentVisible] = useState(false);

  // Reload recent files when modal opens
  useEffect(() => {
    if (recentVisible) { loadRecentFiles().then(setRecentFiles); }
  }, [recentVisible]);
  const [fabOpen, setFabOpen] = useState(false);
  const fabAnimY = useRef(new Animated.Value(40)).current;
  const fabAnimOpacity = useRef(new Animated.Value(0)).current;
  const [loadingFile, setLoadingFile] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [recentFiles, setRecentFiles] = useState<Array<{uri:string;name:string;time:number}>>([]);
  const [pinnedUris, setPinnedUris] = useState<Set<string>>(new Set());
  const [syncEnabledUris, setSyncEnabledUris] = useState<Set<string>>(new Set());
  const [sortBy, setSortBy] = useState<SortBy>('name');
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc');
  const [selecting, setSelecting] = useState(false);
  const [selectedUris, setSelectedUris] = useState<Set<string>>(new Set());
  const [bulkCtxMenuVisible, setBulkCtxMenuVisible] = useState(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fabAnimY, { toValue: fabOpen ? 0 : 40, duration: 200, useNativeDriver: true }),
      Animated.timing(fabAnimOpacity, { toValue: fabOpen ? 1 : 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [fabOpen]);

  // Fade-in on focus
  const screenFade = useRef(new Animated.Value(0)).current;
  const touchStartRef = useRef({ x: 0, y: 0 });
  useFocusEffect(useCallback(() => {
    screenFade.setValue(0);
    Animated.timing(screenFade, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    // Reload files when returning from editor
    const dir = currentDirRef.current;
    if (dir) {
      scanDirectory(dir).then(setFiles).catch(() => {});
    }
  }, []));

  // Breadcrumb path relative to mobmark root
  const breadcrumb = currentDir
    ? currentDir.replace(mobmarkRootRef.current, '').replace(/\/$/, '') || ''
    : '';

  useEffect(() => {
    (async () => {
      try {
        const dir = await ensureMobmarkDir();
        mobmarkRootRef.current = dir;
        setCurrentDir(dir);
        const entries = await scanDirectory(dir);
        setFiles(entries);
        const recents = await loadRecentFiles();
        setRecentFiles(recents);
      } catch {
        setPrompt({ title: 'Error', message: 'Cannot access file storage.', level: 'error' });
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
      setPrompt({ title: 'Error', message: 'Cannot read directory.', level: 'error' });
    }
  }, [currentDir]);

  const navigateToFolder = useCallback((dirUri: string) => {
    const dir = dirUri.endsWith('/') ? dirUri : dirUri + '/';
    scanDirectory(dir).then(entries => {
      setCurrentDir(dir);
      setFiles(entries);
    });
  }, []);

  const goToParent = useCallback(() => {
    const parent = currentDir.replace(/\/$/, '').replace(/\/[^/]+$/, '') + '/';
    if (parent.length < mobmarkRootRef.current.length) return;
    scanDirectory(parent).then(entries => {
      setCurrentDir(parent);
      setFiles(entries);
    });
  }, [currentDir]);

  const isRoot = currentDir === mobmarkRootRef.current;

  const selectingRef = useRef(selecting);
  selectingRef.current = selecting;

  // Hardware back → exit selecting → go to parent directory
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (selectingRef.current) { handleExitSelecting(); return true; }
      const rootLen = mobmarkRootRef.current.replace(/\/$/, '').length;
      const curLen = currentDir.replace(/\/$/, '').length;
      if (!currentDir || curLen <= rootLen) return false;
      goToParent();
      return true;
    });
    return () => sub.remove();
  }, [currentDir, goToParent]);

  const handleOpenFile = async (file: FileInfo) => {
    if (selecting) {
      toggleSelect(file.uri);
      return;
    }
    if (file.isDirectory) {
      navigateToFolder(file.uri);
      return;
    }
    setLoadingFile(true);
    try {
      const content = await readFile(file.uri);
      addRecentFile(file.uri, file.name);
      actions.openFile({ uri: file.uri, name: file.name, content });
      router.push('/editor');
    } catch (err: any) {
      if (err?.message === 'FILE_NOT_FOUND') {
        setPrompt({ title: 'File not found', message: 'This file has been deleted.', level: 'warning' });
        loadFiles();
      } else {
        setPrompt({ title: 'Error', message: 'Unsupported file encoding.', level: 'error' });
      }
    } finally {
      setLoadingFile(false);
    }
  };

  const loadPinned = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(PINNED_KEY);
      setPinnedUris(raw ? new Set(JSON.parse(raw)) : new Set());
    } catch { setPinnedUris(new Set()); }
  }, []);

  useEffect(() => { loadPinned(); loadSyncEnabled(); loadSortPref(); }, []);

  const loadSortPref = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(FILE_SORT_KEY);
      if (raw) {
        const { by, order } = JSON.parse(raw);
        if (by) setSortBy(by);
        if (order) setSortOrder(order);
      }
    } catch {}
  }, []);

  const saveSortPref = useCallback(async (by: SortBy, order: SortOrder) => {
    setSortBy(by);
    setSortOrder(order);
    await AsyncStorage.setItem(FILE_SORT_KEY, JSON.stringify({ by, order }));
  }, []);

  const loadSyncEnabled = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem(SYNC_ENABLED_KEY);
      setSyncEnabledUris(raw ? new Set(JSON.parse(raw)) : new Set());
    } catch { setSyncEnabledUris(new Set()); }
  }, []);

  const toggleSyncEnabled = useCallback(async (uri: string) => {
    const next = new Set(syncEnabledUris);
    if (next.has(uri)) next.delete(uri); else next.add(uri);
    setSyncEnabledUris(next);
    await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
  }, [syncEnabledUris]);

  const togglePin = useCallback(async (uri: string) => {
    const next = new Set(pinnedUris);
    if (next.has(uri)) next.delete(uri); else next.add(uri);
    setPinnedUris(next);
    await AsyncStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
  }, [pinnedUris]);

  const toggleSelect = useCallback((uri: string) => {
    const next = new Set(selectedUris);
    if (next.has(uri)) {
      next.delete(uri);
      if (next.size === 0) setSelecting(false);
    } else {
      next.add(uri);
      setSelecting(true);
    }
    setSelectedUris(next);
  }, [selectedUris]);

  const handleExitSelecting = useCallback(() => {
    setSelecting(false);
    setSelectedUris(new Set());
  }, []);

  const selectedAllFiles = [...selectedUris].every(uri => {
    const f = files.find(x => x.uri === uri);
    return f && !f.isDirectory;
  });

  const handleBulkDelete = useCallback(async () => {
    for (const uri of selectedUris) {
      removeRecentFile(uri);
      await deleteFile(uri);
      if (pinnedUris.has(uri)) togglePin(uri);
      if (syncEnabledUris.has(uri)) toggleSyncEnabled(uri);
    }
    setBulkCtxMenuVisible(false);
    setSelectedUris(new Set());
    setSelecting(false);
    loadFiles();
  }, [selectedUris]);

  const handleBulkToggleSync = useCallback(async () => {
    const next = new Set(syncEnabledUris);
    for (const uri of selectedUris) {
      if (!files.find(f => f.uri === uri)?.isDirectory) {
        if (next.has(uri)) next.delete(uri); else next.add(uri);
      }
    }
    setSyncEnabledUris(next);
    await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
    setBulkCtxMenuVisible(false);
    setSelectedUris(new Set());
    setSelecting(false);
  }, [selectedUris, files, syncEnabledUris]);

  const handleBulkMove = useCallback(() => {
    setBulkCtxMenuVisible(false);
    setBulkMoveUris([...selectedUris]);
  }, [selectedUris]);

  const handleBulkMoveExecute = useCallback(async (targetDir: string) => {
    const uris = bulkMoveUris;
    setBulkMoveUris(null);
    if (!uris || uris.length === 0) return;
    let ok = 0;
    let fail = 0;
    for (const uri of uris) {
      try {
        const name = uri.split('/').pop() || 'file';
        const newUri = targetDir.replace(/\/$/, '') + '/' + name;
        if (newUri === uri) { ok++; continue; }
        await moveFile(uri, targetDir);
        if (pinnedUris.has(uri)) {
          const next = new Set(pinnedUris); next.delete(uri); next.add(newUri);
          setPinnedUris(next);
          await AsyncStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
        }
        if (syncEnabledUris.has(uri)) {
          const next = new Set(syncEnabledUris); next.delete(uri); next.add(newUri);
          setSyncEnabledUris(next);
          await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
        }
        ok++;
      } catch { fail++; }
    }
    setSelectedUris(new Set());
    setSelecting(false);
    loadFiles();
    if (fail > 0) {
      setPrompt({ title: 'Move', message: `${ok} moved, ${fail} failed.`, level: 'warning' });
    }
  }, [bulkMoveUris, pinnedUris, syncEnabledUris]);

  const handleContextSelect = () => {
    const file = contextMenuTarget;
    setContextMenuTarget(null);
    if (file) {
      setSelecting(true);
      setSelectedUris(new Set([file.uri]));
    }
  };

  const handleLongPress = (file: FileInfo) => {
    if (selecting && selectedUris.has(file.uri)) {
      setBulkCtxMenuVisible(true);
    } else if (!selecting) {
      setContextMenuTarget(file);
    }
  };

  const handleContextRename = () => {
    const file = contextMenuTarget;
    setContextMenuTarget(null);
    if (file) {
      setNewFileName(file.isDirectory ? file.name : file.name.replace(/\.md$/, ''));
      setRenameTarget(file);
    }
  };

  const handleContextDelete = () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    setDeleteConfirmTarget(file);
  };

  const handleConfirmDelete = async () => {
    const file = deleteConfirmTarget;
    if (!file) return;
    setDeleteConfirmTarget(null);
    removeRecentFile(file.uri);
    await deleteFile(file.uri);
    // Clean up pinned/sync URIs
    if (pinnedUris.has(file.uri)) {
      const next = new Set(pinnedUris);
      next.delete(file.uri);
      setPinnedUris(next);
      await AsyncStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
    }
    if (syncEnabledUris.has(file.uri)) {
      const next = new Set(syncEnabledUris);
      next.delete(file.uri);
      setSyncEnabledUris(next);
      await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
    }
    loadFiles();
  };

  const handleContextMove = () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    setMoveTarget(file);
  };

  const handleMoveFile = async (targetDir: string) => {
    const file = moveTarget;
    if (!file) return;
    const oldUri = file.uri;
    const newUri = targetDir.replace(/\/$/, '') + '/' + file.name;
    setMoveTarget(null);
    try {
      await moveFile(file.uri, targetDir);
      // Update pinned/sync URIs to new location
      if (pinnedUris.has(oldUri)) {
        const next = new Set(pinnedUris); next.delete(oldUri); next.add(newUri);
        setPinnedUris(next);
        await AsyncStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
      }
      if (syncEnabledUris.has(oldUri)) {
        const next = new Set(syncEnabledUris); next.delete(oldUri); next.add(newUri);
        setSyncEnabledUris(next);
        await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
      }
      loadFiles();
    } catch (err: any) {
      if (err?.message === 'FILE_EXISTS') setPrompt({ title: 'Error', message: 'A file with this name already exists in the target folder.', level: 'error' });
      else setPrompt({ title: 'Error', message: 'Failed to move.', level: 'error' });
    }
  };

  const handleContextPin = () => {
    const file = contextMenuTarget;
    if (!file) return;
    togglePin(file.uri);
    setContextMenuTarget(null);
  };

  const handleContextSyncToggle = () => {
    const file = contextMenuTarget;
    if (!file) return;
    toggleSyncEnabled(file.uri);
    setContextMenuTarget(null);
  };

  const buildProvider = useCallback((): SyncProvider | null => {
    const prefs = state.preferences;
    if (prefs.syncProviderType === 'rest') {
      if (!prefs.restConfig?.url || !prefs.restConfig?.token) return null;
      return createRestProvider(prefs.restConfig);
    }
    if (!prefs.webdavConfig?.url || !prefs.webdavConfig?.username || !prefs.webdavConfig?.password) return null;
    return createWebDAVProvider(prefs.webdavConfig);
  }, [state.preferences]);

  const handleContextSyncNow = useCallback(async () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    const provider = buildProvider();
    if (!provider) {
      setPrompt({ title: 'Sync', message: 'No sync provider configured. Set up cloud sync in Settings first.', level: 'warning' });
      return;
    }
    const root = mobmarkRootRef.current;
    const rp = file.uri.replace(root, '').replace(/^\//, '');
    setLoadingFile(true);
    try {
      const ok = await provider.uploadFile(file.uri, rp);
      if (ok) {
        setPrompt({ title: 'Sync', message: `"${file.name}" uploaded.`, level: 'info' });
      } else {
        setPrompt({ title: 'Sync failed', message: `Could not upload "${file.name}".`, level: 'error' });
      }
    } catch {
      setPrompt({ title: 'Sync failed', message: `Upload error for "${file.name}".`, level: 'error' });
    } finally {
      setLoadingFile(false);
    }
  }, [contextMenuTarget, buildProvider]);

  const handleBulkSyncNow = useCallback(async () => {
    const provider = buildProvider();
    if (!provider) {
      setPrompt({ title: 'Sync', message: 'No sync provider configured. Set up cloud sync in Settings first.', level: 'warning' });
      setBulkCtxMenuVisible(false);
      return;
    }
    setBulkCtxMenuVisible(false);
    const uris = [...selectedUris].filter(uri => {
      const f = files.find(x => x.uri === uri);
      return f && !f.isDirectory;
    });
    if (uris.length === 0) return;
    const root = mobmarkRootRef.current;
    setLoadingFile(true);
    let ok = 0;
    let fail = 0;
    for (const uri of uris) {
      const rp = uri.replace(root, '').replace(/^\//, '');
      try {
        const uploaded = await provider.uploadFile(uri, rp);
        if (uploaded) ok++; else fail++;
      } catch { fail++; }
    }
    setLoadingFile(false);
    setSelectedUris(new Set());
    setSelecting(false);
    if (fail === 0) {
      setPrompt({ title: 'Sync', message: `${ok} file(s) uploaded.`, level: 'info' });
    } else {
      setPrompt({ title: 'Sync', message: `${ok} uploaded, ${fail} failed.`, level: 'warning' });
    }
  }, [selectedUris, files, buildProvider]);

  const handleContextShare = async () => {
    const file = contextMenuTarget;
    if (!file) return;
    setContextMenuTarget(null);
    try {
      const shareUri = await getShareableUri(file.uri);
      await Sharing.shareAsync(shareUri, { mimeType: 'text/markdown', dialogTitle: file.name });
    } catch {
      setPrompt({ title: 'Error', message: 'Failed to share file.', level: 'error' });
    }
  };

  // Sort: pinned → unpinned, folders → files, then by sortBy/sortOrder
  const dir = sortOrder === 'asc' ? 1 : -1;
  const sortedFiles = [...files].sort((a, b) => {
    const aPin = pinnedUris.has(a.uri) ? 0 : 1;
    const bPin = pinnedUris.has(b.uri) ? 0 : 1;
    if (aPin !== bPin) return aPin - bPin;
    if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
    if (sortBy === 'date') return (a.lastModified - b.lastModified) * dir;
    if (sortBy === 'size') return (a.size - b.size) * dir;
    return a.name.localeCompare(b.name) * dir;
  });
  const pinnedItems = sortedFiles.filter(f => pinnedUris.has(f.uri));
  const unpinnedItems = sortedFiles.filter(f => !pinnedUris.has(f.uri));

  const handleSelectAll = useCallback(() => {
    if (selectedUris.size === sortedFiles.length) {
      setSelectedUris(new Set());
      setSelecting(false);
    } else {
      setSelectedUris(new Set(sortedFiles.map(f => f.uri)));
      setSelecting(true);
    }
  }, [selectedUris, sortedFiles]);

  const handleImport = async () => {
    setFabOpen(false);
    try {
      const pickerResult = await DocumentPicker.getDocumentAsync({ type: '*/*', multiple: true });
      if (pickerResult.canceled || !pickerResult.assets?.length) return;
      let imported = 0;
      for (const asset of pickerResult.assets) {
        if (!asset.name.toLowerCase().endsWith('.md')) continue;
        try { await importFile(asset.uri, currentDir, asset.name); imported++; } catch {}
      }
      if (imported > 0) await loadFiles();
    } catch (e: any) {
      setPrompt({ title: 'Error', message: `Import failed: ${e?.message || String(e)}`, level: 'error' });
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
      if (err?.message === 'FILE_EXISTS') setPrompt({ title: 'Error', message: 'A file with this name already exists.', level: 'error' });
    }
  };

  const handleCreateFolder = async () => {
    const name = newFolderName.trim();
    if (!name) return;
    try {
      await createFolder(currentDir, name);
      setNewFolderName('');
      setShowNewFolderInput(false);
      loadFiles();
    } catch (err: any) {
      if (err?.message === 'FILE_EXISTS') setPrompt({ title: 'Error', message: 'A folder with this name already exists.', level: 'error' });
    }
  };

  const handleRename = async () => {
    if (!renameTarget) return;
    const newName = newFileName.trim();
    if (!newName) return;
    try {
      const updated = await renameFile(renameTarget.uri, newName, renameTarget.isDirectory);
      updateRenamedFile(renameTarget.uri, updated.uri, updated.name);
      // Update pinned/sync URIs
      if (pinnedUris.has(renameTarget.uri)) {
        const next = new Set(pinnedUris); next.delete(renameTarget.uri); next.add(updated.uri);
        setPinnedUris(next);
        await AsyncStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
      }
      if (syncEnabledUris.has(renameTarget.uri)) {
        const next = new Set(syncEnabledUris); next.delete(renameTarget.uri); next.add(updated.uri);
        setSyncEnabledUris(next);
        await AsyncStorage.setItem(SYNC_ENABLED_KEY, JSON.stringify([...next]));
      }
      if (state.currentFile && state.currentFile.uri === renameTarget.uri) {
        actions.openFile({ ...state.currentFile, name: updated.name, uri: updated.uri });
      }
      setNewFileName('');
      setRenameTarget(null);
      loadFiles();
    } catch (err: any) {
      if (err?.message === 'FILE_EXISTS') setPrompt({ title: 'Error', message: 'A file with this name already exists.', level: 'error' });
    }
  };

  if (initializing) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: colors.bg }]}>
        <Text style={[styles.promptText, { color: colors.text }]}>Loading...</Text>
      </View>
    );
  }

  return (
    <Animated.View style={{ flex: 1, opacity: screenFade }}>
    <View
      style={{ flex: 1 }}
      onTouchStart={e => {
        if (e.nativeEvent.touches.length === 1) {
          touchStartRef.current = { x: e.nativeEvent.touches[0].pageX, y: e.nativeEvent.touches[0].pageY };
        }
      }}
      onTouchEnd={e => {
        const dx = e.nativeEvent.changedTouches[0].pageX - touchStartRef.current.x;
        const dy = e.nativeEvent.changedTouches[0].pageY - touchStartRef.current.y;
        if (Math.abs(dx) > Math.abs(dy) && dx > 60 && !isRoot) goToParent();
      }}
    >
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <View style={[styles.dirBar, { paddingTop: insets.top + 8, backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {selecting ? (
          <>
            <TouchableOpacity onPress={handleExitSelecting} style={{ marginRight: 12 }}>
              <Ionicons name="close" size={22} color={colors.accent} />
            </TouchableOpacity>
            <Text style={[styles.dirText, { color: colors.heading, flex: 1 }]}>
              {selectedUris.size} selected
            </Text>
            <TouchableOpacity onPress={handleSelectAll} style={{ paddingHorizontal: 8 }}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.accent }}>
                {selectedUris.size === sortedFiles.length ? 'Deselect' : 'Select all'}
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            {!isRoot && (
              <TouchableOpacity onPress={goToParent} style={{ marginRight: 8 }}>
                <Ionicons name="chevron-back" size={20} color={colors.accent} />
              </TouchableOpacity>
            )}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="folder-outline" size={18} color={colors.heading} style={{ marginRight: 6 }} />
                <Text style={[styles.dirText, { color: colors.heading }]}>
                  Mobmark{breadcrumb ? ` / ${breadcrumb.replace(/\//g, ' / ')}` : ''}
                </Text>
              </View>
            </ScrollView>
            <TouchableOpacity
              onPress={() => {
                const next: SortBy = sortBy === 'name' ? 'date' : sortBy === 'date' ? 'size' : 'name';
                saveSortPref(next, sortOrder);
              }}
              onLongPress={() => {
                const nextOrder: SortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
                saveSortPref(sortBy, nextOrder);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', marginRight: 14 }}
            >
              <Ionicons name={sortOrder === 'asc' ? 'arrow-up' : 'arrow-down'} size={14} color={colors.muted} />
              <Text style={{ fontSize: 12, color: colors.muted, marginLeft: 2, fontWeight: '600' }}>
                {sortBy === 'name' ? 'Name' : sortBy === 'date' ? 'Date' : 'Size'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setRecentVisible(true)} style={{ marginRight: 14 }}>
              <Ionicons name="time-outline" size={20} color={colors.muted} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setSearchVisible(true)}>
              <Ionicons name="search-outline" size={20} color={colors.muted} />
            </TouchableOpacity>
          </>
        )}
      </View>

      <ScrollView
        contentContainerStyle={sortedFiles.length === 0 ? { flexGrow: 1 } : { paddingHorizontal: 16, paddingBottom: insets.bottom + 80 }}
      >
        {sortedFiles.length === 0 ? (
          <EmptyState />
        ) : (
          <>
            {pinnedItems.length > 0 && (
              <>
                <Text style={[styles.sectionHeader, { color: colors.muted }]}>PINNED</Text>
                <View style={[styles.sectionCard, { borderColor: colors.border }]}>
                  {pinnedItems.map((item) => (
                    <FileListItem
                      key={item.uri}
                      file={item}
                      isPinned={true}
                      syncEnabled={syncEnabledUris.has(item.uri)}
                      selecting={selecting}
                      isSelected={selectedUris.has(item.uri)}
                      onPress={() => handleOpenFile(item)}
                      onLongPress={() => handleLongPress(item)}
                    />
                  ))}
                </View>
              </>
            )}
            {unpinnedItems.length > 0 && (
              <>
                <Text style={[styles.sectionHeader, { color: colors.muted, marginTop: pinnedItems.length > 0 ? 22 : 0 }]}>FILES</Text>
                <View style={[styles.sectionCard, { borderColor: colors.border }]}>
                  {unpinnedItems.map((item) => (
                    <FileListItem
                      key={item.uri}
                      file={item}
                      isPinned={false}
                      syncEnabled={syncEnabledUris.has(item.uri)}
                      selecting={selecting}
                      isSelected={selectedUris.has(item.uri)}
                      onPress={() => handleOpenFile(item)}
                      onLongPress={() => handleLongPress(item)}
                    />
                  ))}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Speed Dial FAB */}
      {!selecting && <>
        <Animated.View pointerEvents={fabOpen ? 'auto' : 'none'} style={[styles.fabOverlay, { opacity: fabAnimOpacity }]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setFabOpen(false)} />
        </Animated.View>
        <Animated.View
          pointerEvents={fabOpen ? 'auto' : 'none'}
          style={[styles.fabGroup, { bottom: insets.bottom + 140 }, { opacity: fabAnimOpacity, transform: [{ translateY: fabAnimY }] }]}
        >
          <TouchableOpacity style={[styles.fabMini, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => { setFabOpen(false); setShowNewFileInput(true); }}>
            <Ionicons name="document-text-outline" size={22} color={colors.muted} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.fabMini, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={() => { setFabOpen(false); setShowNewFolderInput(true); }}>
            <Ionicons name="folder-open-outline" size={22} color={colors.muted} />
          </TouchableOpacity>
          <TouchableOpacity style={[styles.fabMini, { backgroundColor: colors.surface, borderColor: colors.border }]} onPress={handleImport}>
            <Ionicons name="download-outline" size={22} color={colors.muted} />
          </TouchableOpacity>
        </Animated.View>
        <TouchableOpacity style={[styles.fab, { bottom: insets.bottom + 76, backgroundColor: colors.accent }]} onPress={() => setFabOpen(!fabOpen)}>
          <Ionicons name={fabOpen ? 'close' : 'add'} size={28} color="#fff" />
        </TouchableOpacity>
      </>}

      <Modal visible={loadingFile} transparent animationType="fade">
        <View style={styles.loaderOverlay}>
          <View style={[styles.loaderBox, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={[styles.loaderText, { color: colors.text }]}>Loading...</Text>
          </View>
        </View>
      </Modal>

      {/* Recent files modal */}
      <Modal visible={recentVisible} transparent animationType="fade" onRequestClose={() => setRecentVisible(false)}>
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setRecentVisible(false)}>
          <View style={[styles.modalCard, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.border }]}>
              <Text style={[styles.modalTitleText, { color: colors.heading }]}>Recent files</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                {recentFiles.length > 0 && (
                  <TouchableOpacity onPress={() => { clearRecentFiles(); setRecentFiles([]); }}>
                    <Text style={{ fontSize: 14, color: colors.muted }}>Clear</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setRecentVisible(false)}>
                  <Ionicons name="close" size={22} color={colors.muted} />
                </TouchableOpacity>
              </View>
            </View>
            {recentFiles.length === 0 ? (
              <Text style={{ textAlign: 'center', color: colors.muted, paddingVertical: 32, fontSize: 14 }}>No recent files</Text>
            ) : (
              <FlatList
                data={recentFiles.slice(0, 15)}
                keyExtractor={item => item.uri}
                renderItem={({ item }) => (
                  <TouchableOpacity
                    style={[styles.recentRow, { borderBottomColor: colors.border }]}
                    onPress={() => {
                      setRecentVisible(false);
                      readFile(item.uri).then(content => {
                        addRecentFile(item.uri, item.name);
                        actions.openFile({ uri: item.uri, name: item.name, content });
                        router.push('/editor');
                      }).catch(() => {});
                    }}
                  >
                    <Ionicons name="document-text-outline" size={20} color={colors.muted} style={{ marginRight: 12 }} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.recentName, { color: colors.heading }]} numberOfLines={1}>{item.name}</Text>
                      <Text style={{ fontSize: 11, color: colors.muted, marginTop: 2 }} numberOfLines={1}>{item.uri.replace(mobmarkRootRef.current, '') || item.name}</Text>
                    </View>
                  </TouchableOpacity>
                )}
                style={{ maxHeight: 360 }}
              />
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      <SearchModal
        visible={searchVisible}
        onNavigate={(dir) => { navigateToFolder(dir); }}
        onClose={() => setSearchVisible(false)}
      />

      <PromptModal
        visible={!!prompt}
        level={prompt?.level ?? 'info'}
        title={prompt?.title ?? ''}
        message={prompt?.message ?? ''}
        onClose={() => setPrompt(null)}
      />

      <MoveFileModal
        visible={!!moveTarget}
        sourceUri={moveTarget?.uri ?? ''}
        sourceName={moveTarget?.name ?? ''}
        onMove={handleMoveFile}
        onClose={() => setMoveTarget(null)}
      />

      <MoveFileModal
        visible={!!bulkMoveUris}
        sourceUri={bulkMoveUris?.[0] ?? ''}
        sourceName=""
        bulkCount={bulkMoveUris?.length ?? 0}
        bulkUris={bulkMoveUris ?? undefined}
        onMove={handleBulkMoveExecute}
        onClose={() => setBulkMoveUris(null)}
      />

      <FileContextMenu
        visible={!!contextMenuTarget}
        fileName={contextMenuTarget?.name ?? ''}
        isDirectory={contextMenuTarget?.isDirectory}
        isPinned={contextMenuTarget ? pinnedUris.has(contextMenuTarget.uri) : false}
        syncEnabled={contextMenuTarget ? syncEnabledUris.has(contextMenuTarget.uri) : false}
        onRename={handleContextRename}
        onMove={handleContextMove}
        onShare={handleContextShare}
        onDelete={handleContextDelete}
        onTogglePin={handleContextPin}
        onToggleSync={handleContextSyncToggle}
        onSyncNow={handleContextSyncNow}
        onSelect={handleContextSelect}
        onClose={() => setContextMenuTarget(null)}
      />

      <BulkContextMenu
        visible={bulkCtxMenuVisible}
        count={selectedUris.size}
        allFiles={selectedAllFiles}
        onToggleSync={handleBulkToggleSync}
        onSyncNow={handleBulkSyncNow}
        onDelete={handleBulkDelete}
        onMove={handleBulkMove}
        onClose={() => setBulkCtxMenuVisible(false)}
      />

      {/* New file / rename modal */}
      <Modal visible={showNewFileInput || !!renameTarget} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.heading }]}>{renameTarget ? 'Rename' : 'New file'}</Text>
            <TextInput style={[styles.modalInput, { borderColor: colors.border, color: colors.heading }]} placeholder={renameTarget ? undefined : 'filename.md'} value={newFileName} onChangeText={setNewFileName} autoFocus placeholderTextColor={colors.muted} onSubmitEditing={renameTarget ? handleRename : handleCreateFile} />
            <View style={styles.modalButtons}>
              <TouchableOpacity onPress={() => { setShowNewFileInput(false); setRenameTarget(null); setNewFileName(''); }}>
                <Text style={[styles.modalCancel, { color: colors.muted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={renameTarget ? handleRename : handleCreateFile}>
                <Text style={[styles.modalOk, { color: colors.accent }]}>{renameTarget ? 'Rename' : 'Create'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* New folder modal */}
      <Modal visible={showNewFolderInput} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.heading }]}>New folder</Text>
            <TextInput style={[styles.modalInput, { borderColor: colors.border, color: colors.heading }]} placeholder="folder name" placeholderTextColor={colors.muted} value={newFolderName} onChangeText={setNewFolderName} autoFocus onSubmitEditing={handleCreateFolder} />
            <View style={styles.modalButtons}>
              <TouchableOpacity onPress={() => { setShowNewFolderInput(false); setNewFolderName(''); }}>
                <Text style={[styles.modalCancel, { color: colors.muted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCreateFolder}>
                <Text style={[styles.modalOk, { color: colors.accent }]}>Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal visible={!!deleteConfirmTarget} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.bg, borderColor: colors.border }]}>
            <Text style={[styles.modalTitle, { color: colors.heading }]}>Delete</Text>
            <Text style={[styles.deleteConfirmText, { color: colors.text }]}>"{deleteConfirmTarget?.name}" will be permanently deleted.</Text>
            <View style={styles.modalButtons}>
              <TouchableOpacity onPress={() => setDeleteConfirmTarget(null)}>
                <Text style={[styles.modalCancel, { color: colors.muted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleConfirmDelete}>
                <Text style={[styles.modalDelete, { color: '#c0392b' }]}>Delete</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
    </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loaderOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.25)' },
  loaderBox: { backgroundColor: '#fcfaf7', borderRadius: 14, paddingVertical: 28, paddingHorizontal: 40, alignItems: 'center', borderWidth: 1, borderColor: '#ddd5ca', elevation: 8 },
  loaderText: { marginTop: 14, fontSize: 15, color: '#6b625a' },
  container: { flex: 1, backgroundColor: '#faf9f5' },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#faf9f5', paddingHorizontal: 40 },
  promptText: { fontSize: 18, color: '#6b625a' },
  dirBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 10, backgroundColor: '#f5f2ec', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#ddd5ca' },
  dirText: { fontSize: 14, color: '#1c1815', fontWeight: '600', flexShrink: 1 },
  dirPath: { fontSize: 12, color: '#72695e', marginLeft: 8 },
  fabOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.15)', zIndex: 1 },
  fabGroup: { position: 'absolute', right: 30, zIndex: 2, alignItems: 'flex-end', gap: 10 },
  fabMini: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', borderWidth: 1, elevation: 3 },
  fab: { position: 'absolute', right: 24, width: 56, height: 56, borderRadius: 28, backgroundColor: '#bc6a3a', justifyContent: 'center', alignItems: 'center', elevation: 4, zIndex: 2 },
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.4)' },
  modalContent: { backgroundColor: '#fff', borderRadius: 12, padding: 24, width: '80%', maxWidth: 340 },
  modalTitle: { fontSize: 18, fontWeight: '600', color: '#1c1815', marginBottom: 16 },
  modalInput: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 16 },
  modalButtons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 20 },
  modalCancel: { fontSize: 16, color: '#999' },
  modalOk: { fontSize: 16, color: '#bc6a3a', fontWeight: '600' },
  deleteConfirmText: { fontSize: 15, color: '#6b625a', marginBottom: 20, lineHeight: 22 },
  modalDelete: { fontSize: 16, color: '#c0392b', fontWeight: '600' },
  sectionHeader: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', marginBottom: 6, paddingHorizontal: 4 },
  sectionCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 12, overflow: 'hidden' },
  selectBar: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20 },
  selectAction: { alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4 },
  recentRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  recentName: { fontSize: 15 },
  modalCard: { width: 320, maxHeight: '65%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  modalTitleText: { fontSize: 17, fontWeight: '600' },
});
