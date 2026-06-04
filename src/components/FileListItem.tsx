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
  onPress: () => void;
  onLongPress: () => void;
}

export function FileListItem({ file, isPinned, onPress, onLongPress }: Props) {
  const { theme } = useTheme();

  return (
    <TouchableOpacity
      style={[styles.container, { borderBottomColor: theme.borderColor, backgroundColor: isPinned ? (theme.accentColor + '0c') : 'transparent' }]}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
    >
      <Ionicons
        name={file.isDirectory ? 'folder-outline' : 'document-text-outline'}
        size={24}
        color={file.isDirectory ? theme.accentColor : theme.mutedColor}
        style={styles.icon}
      />
      <View style={styles.info}>
        <Text style={[styles.name, { color: theme.headingColor }]} numberOfLines={1}>
          {file.name}
        </Text>
        {file.isDirectory ? (
          <Text style={[styles.meta, { color: theme.mutedColor }]}>Folder</Text>
        ) : (
          <Text style={[styles.meta, { color: theme.mutedColor }]}>
            {formatRelativeTime(file.lastModified)} · {formatFileSize(file.size)}
          </Text>
        )}
      </View>
      {isPinned && (
        <Ionicons name="pin" size={14} color={theme.accentColor} style={{ marginLeft: 8 }} />
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  icon: { marginRight: 14 },
  info: { flex: 1 },
  name: { fontSize: 16, marginBottom: 3 },
  meta: { fontSize: 12 },
});
