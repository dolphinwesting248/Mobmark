// src/components/FileListItem.tsx

import React from 'react';
import { TouchableOpacity, Text, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FileInfo } from '../types';
import { formatFileSize, formatRelativeTime } from '../services/file.service';
import { useTheme } from '../hooks/useTheme';

interface Props {
  file: FileInfo;
  isPinned?: boolean;
  syncEnabled?: boolean;
  selecting?: boolean;
  isSelected?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}

export function FileListItem({ file, isPinned, syncEnabled, selecting, isSelected, onPress, onLongPress }: Props) {
  const { theme } = useTheme();
  const isFolder = file.isDirectory;

  return (
    <TouchableOpacity
      style={[styles.container, { borderBottomColor: theme.borderColor }, isSelected && { backgroundColor: theme.accentColor + '20', borderLeftWidth: 4, borderLeftColor: theme.accentColor }]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={selecting ? 200 : 500}
    >
      {selecting ? (
        <Ionicons
          name={isSelected ? 'checkbox' : 'square-outline'}
          size={24}
          color={isSelected ? theme.accentColor : theme.borderColor}
          style={[styles.icon, isSelected && { opacity: 1 }]}
        />
      ) : (
        <Ionicons
          name={isFolder ? 'folder-outline' : 'document-text-outline'}
          size={22}
          color={isFolder ? theme.accentColor : theme.mutedColor}
          style={styles.icon}
        />
      )}
      <View style={styles.info}>
        <View style={styles.nameRow}>
          {isPinned && !selecting && (
            <Ionicons name="pin" size={11} color={theme.accentColor} style={{ marginRight: 4 }} />
          )}
          <Text style={[styles.name, { color: theme.headingColor }]} numberOfLines={1}>
            {file.name}
          </Text>
        </View>
        <Text style={[styles.meta, { color: theme.mutedColor }]}>
          {isFolder ? 'Folder' : `${formatRelativeTime(file.lastModified)} · ${formatFileSize(file.size)}`}
        </Text>
      </View>
      {syncEnabled && !selecting && (
        <Ionicons name="cloud-done" size={14} color={theme.accentColor} style={{ marginRight: 4 }} />
      )}
      {!selecting && (
        <Ionicons name="chevron-forward" size={17} color={theme.mutedColor} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: { marginRight: 12 },
  info: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center' },
  name: { fontSize: 15, fontWeight: '500' },
  meta: { fontSize: 12, marginTop: 2 },
});
