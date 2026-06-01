// src/components/OutlineModal.tsx

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
  ScrollView,
} from 'react-native';
import { HeadingItem } from '../services/markdown.service';

interface Props {
  visible: boolean;
  headings: HeadingItem[];
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function OutlineModal({ visible, headings, onSelect, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} />
      <View style={styles.panel}>
        <View style={styles.header}>
          <Text style={styles.title}>Outline</Text>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>
        <ScrollView style={styles.list}>
          {headings.length === 0 && (
            <Text style={styles.empty}>No headings found</Text>
          )}
          {headings.map((h, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.item, { paddingLeft: 16 + (h.level - 1) * 16 }]}
              onPress={() => { onSelect(h.id); onClose(); }}
            >
              <Text style={[styles.itemText, h.level <= 2 && styles.itemBold]} numberOfLines={1}>
                {h.text}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: 280,
    backgroundColor: '#fcfaf7',
    borderLeftWidth: 1,
    borderLeftColor: '#ddd5ca',
    shadowColor: '#000',
    shadowOffset: { width: -2, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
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
  title: { fontSize: 17, fontWeight: '600', color: '#1c1815' },
  close: { fontSize: 20, color: '#999', padding: 4 },
  list: { flex: 1, paddingTop: 8 },
  empty: { textAlign: 'center', color: '#999', marginTop: 40, fontSize: 14 },
  item: {
    paddingVertical: 12,
    paddingRight: 20,
  },
  itemText: { fontSize: 14, color: '#6b625a', lineHeight: 20 },
  itemBold: { fontWeight: '600', color: '#1c1815' },
});
