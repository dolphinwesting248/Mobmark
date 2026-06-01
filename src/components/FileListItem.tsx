// src/components/FileListItem.tsx

import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FileInfo } from '../types';
import { formatFileSize, formatRelativeTime } from '../services/file.service';

interface Props {
  file: FileInfo;
  onPress: () => void;
  onLongPress: () => void;
}

export function FileListItem({ file, onPress, onLongPress }: Props) {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
    >
      <Ionicons
        name={file.isDirectory ? 'folder-outline' : 'document-text-outline'}
        size={24}
        color={file.isDirectory ? '#bc6a3a' : '#6b625a'}
        style={styles.icon}
      />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {file.name}
        </Text>
        {file.isDirectory ? (
          <Text style={styles.meta}>Folder</Text>
        ) : (
          <Text style={styles.meta}>
            {formatRelativeTime(file.lastModified)} · {formatFileSize(file.size)}
          </Text>
        )}
      </View>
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
    borderBottomColor: '#e0e0e0',
  },
  icon: { marginRight: 14 },
  info: { flex: 1 },
  name: { fontSize: 16, color: '#1c1815', marginBottom: 3 },
  meta: { fontSize: 12, color: '#999' },
});
