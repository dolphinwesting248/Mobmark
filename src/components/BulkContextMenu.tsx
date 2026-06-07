// src/components/BulkContextMenu.tsx

import React from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

interface Props {
  visible: boolean;
  count: number;
  allFiles: boolean; // true = no folders in selection
  onToggleSync: () => void;
  onSyncNow: () => void;
  onDelete: () => void;
  onMove: () => void;
  onClose: () => void;
}

export function BulkContextMenu({ visible, count, allFiles, onToggleSync, onSyncNow, onDelete, onMove, onClose }: Props) {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.overlay, { backgroundColor: 'rgba(0,0,0,0.35)' }]} onPress={onClose}>
        <View style={[styles.menu, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
          <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
            {count} selected
          </Text>

          {allFiles && (
            <>
              <TouchableOpacity style={styles.row} onPress={onToggleSync}>
                <Ionicons name="cloud-outline" size={20} color={theme.mutedColor} style={styles.icon} />
                <Text style={[styles.rowText, { color: theme.textColor }]}>Toggle Sync</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.row} onPress={onSyncNow}>
                <Ionicons name="cloud-upload-outline" size={20} color={theme.mutedColor} style={styles.icon} />
                <Text style={[styles.rowText, { color: theme.textColor }]}>Sync now</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.row} onPress={onMove}>
                <Ionicons name="move-outline" size={20} color={theme.mutedColor} style={styles.icon} />
                <Text style={[styles.rowText, { color: theme.textColor }]}>Move</Text>
              </TouchableOpacity>
            </>
          )}

          <TouchableOpacity style={styles.row} onPress={onDelete}>
            <Ionicons name="trash-outline" size={20} color="#c0392b" style={styles.icon} />
            <Text style={[styles.rowText, styles.deleteText]}>Delete</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  menu: { width: 280, borderRadius: 14, paddingTop: 20, paddingBottom: 12, paddingHorizontal: 4, borderWidth: 1, elevation: 8 },
  fileName: { fontSize: 15, fontWeight: '600', paddingHorizontal: 20, paddingBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, paddingHorizontal: 20, borderRadius: 8, marginHorizontal: 4 },
  icon: { marginRight: 14 },
  rowText: { fontSize: 16 },
  deleteText: { color: '#c0392b' },
});
