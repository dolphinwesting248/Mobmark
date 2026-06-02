// src/components/SearchModal.tsx

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, StyleSheet, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SearchEntry, searchItems, ensureMobmarkDir } from '../services/file.service';
import { useTheme } from '../hooks/useTheme';

interface Props { visible: boolean; onNavigate: (dirUri: string) => void; onClose: () => void; }

const ITEM_HEIGHT = 48;

export function SearchModal({ visible, onNavigate, onClose }: Props) {
  const { theme } = useTheme();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchEntry[]>([]);
  const [searching, setSearching] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!visible) { setQuery(''); setResults([]); return; }
  }, [visible]);

  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const root = await ensureMobmarkDir();
        setResults(await searchItems(root, root, query.trim()));
      } catch {} finally {
        setSearching(false);
      }
    }, 250);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [query]);

  const handleSelect = useCallback((item: SearchEntry) => {
    onClose();
    setTimeout(() => onNavigate(item.parentDir), 100);
  }, [onNavigate, onClose]);

  const getItemLayout = useCallback(
    (_: any, index: number) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }),
    [],
  );

  const renderItem = useCallback(({ item }: { item: SearchEntry }) => (
    <TouchableOpacity style={[styles.row, { borderBottomColor: theme.borderColor }]} onPress={() => handleSelect(item)}>
      <Ionicons
        name={item.isDirectory ? 'folder-outline' : 'document-text-outline'}
        size={20}
        color={item.isDirectory ? theme.accentColor : theme.mutedColor}
        style={{ marginRight: 12 }}
      />
      <View style={{ flex: 1 }}>
        <Text style={[styles.itemName, { color: theme.headingColor }]} numberOfLines={1}>{item.name}</Text>
        <Text style={[styles.itemPath, { color: theme.mutedColor }]} numberOfLines={1}>{item.path}</Text>
      </View>
    </TouchableOpacity>
  ), [handleSelect, theme]);

  const listContent = query.trim() ? (
    searching ? (
      <Text style={[styles.status, { color: theme.mutedColor }]}>Searching...</Text>
    ) : results.length === 0 ? (
      <Text style={[styles.status, { color: theme.mutedColor }]}>No results</Text>
    ) : (
      <FlatList
        data={results}
        keyExtractor={item => item.uri}
        renderItem={renderItem}
        getItemLayout={getItemLayout}
        keyboardShouldPersistTaps="handled"
        removeClippedSubviews
        windowSize={7}
        style={styles.list}
      />
    )
  ) : null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={[styles.card, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
          <View style={[styles.header, { borderBottomColor: theme.borderColor }]}>
            <Ionicons name="search-outline" size={20} color={theme.mutedColor} style={{ marginRight: 10 }} />
            <TextInput
              style={[styles.input, { color: theme.headingColor }]}
              placeholder="Search..."
              placeholderTextColor={theme.mutedColor}
              value={query}
              onChangeText={setQuery}
              autoFocus
              returnKeyType="search"
            />
            <TouchableOpacity onPress={onClose} style={{ paddingLeft: 8 }}>
              <Text style={[styles.cancel, { color: theme.accentColor }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
          {listContent}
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
  card: {
    width: 320,
    maxHeight: '65%',
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 10,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: '#1c1815',
    paddingVertical: 4,
  },
  cancel: { fontSize: 16, color: '#bc6a3a', fontWeight: '600' },
  status: { textAlign: 'center', color: '#999', paddingVertical: 32, fontSize: 14 },
  list: { maxHeight: 320 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    height: ITEM_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e8e0d5',
  },
  itemName: { fontSize: 15, color: '#1c1815', fontWeight: '500' },
  itemPath: { fontSize: 11, color: '#999', marginTop: 2 },
});
