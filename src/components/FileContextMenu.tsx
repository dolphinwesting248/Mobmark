// src/components/FileContextMenu.tsx

import React from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

interface Props {
  visible: boolean;
  fileName: string;
  isDirectory?: boolean;
  isPinned?: boolean;
  syncEnabled?: boolean;
  onRename: () => void;
  onMove: () => void;
  onShare: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onToggleSync: () => void;
  onSyncNow: () => void;
  onSelect: () => void;
  onClose: () => void;
}

export function FileContextMenu({ visible, fileName, isDirectory, isPinned, syncEnabled, onRename, onMove, onShare, onDelete, onTogglePin, onToggleSync, onSyncNow, onSelect, onClose }: Props) {
  const { theme } = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={[styles.overlay, { backgroundColor: 'rgba(0,0,0,0.35)' }]} onPress={onClose}>
        <View style={[styles.menu, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
          <Text style={[styles.fileName, { color: theme.headingColor }]} numberOfLines={1}>
            {fileName}
          </Text>

          <TouchableOpacity style={styles.row} onPress={onSelect}>
            <Ionicons name="checkbox-outline" size={20} color={theme.mutedColor} style={styles.icon} />
            <Text style={[styles.rowText, { color: theme.textColor }]}>Select</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.row} onPress={onTogglePin}>
            <Ionicons name={isPinned ? 'pin' : 'pin-outline'} size={20} color={isPinned ? theme.accentColor : theme.mutedColor} style={styles.icon} />
            <Text style={[styles.rowText, { color: isPinned ? theme.accentColor : theme.textColor }]}>{isPinned ? 'Unpin' : 'Pin to top'}</Text>
          </TouchableOpacity>

          {!isDirectory && (
            <TouchableOpacity style={styles.row} onPress={onToggleSync}>
              <Ionicons name={syncEnabled ? 'cloud-done' : 'cloud-outline'} size={20} color={syncEnabled ? theme.accentColor : theme.mutedColor} style={styles.icon} />
              <Text style={[styles.rowText, { color: syncEnabled ? theme.accentColor : theme.textColor }]}>{syncEnabled ? 'Syncing' : 'Enable sync'}</Text>
            </TouchableOpacity>
          )}

          {!isDirectory && (
            <TouchableOpacity style={styles.row} onPress={onSyncNow}>
              <Ionicons name="cloud-upload-outline" size={20} color={theme.mutedColor} style={styles.icon} />
              <Text style={[styles.rowText, { color: theme.textColor }]}>Sync now</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.row} onPress={onRename}>
            <Ionicons name="pencil-outline" size={20} color={theme.mutedColor} style={styles.icon} />
            <Text style={[styles.rowText, { color: theme.textColor }]}>Rename</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.row} onPress={onMove}>
            <Ionicons name="move-outline" size={20} color={theme.mutedColor} style={styles.icon} />
            <Text style={[styles.rowText, { color: theme.textColor }]}>Move</Text>
          </TouchableOpacity>

          {!isDirectory && (
            <TouchableOpacity style={styles.row} onPress={onShare}>
              <Ionicons name="share-outline" size={20} color={theme.mutedColor} style={styles.icon} />
              <Text style={[styles.rowText, { color: theme.textColor }]}>Share</Text>
            </TouchableOpacity>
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
