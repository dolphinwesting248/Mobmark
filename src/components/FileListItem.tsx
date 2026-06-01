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

/** Strip timestamp suffix from display name */
function displayName(name: string): string {
  return name.replace(/_\d{8}_\d{6}(?=\.md$)/, '');
}

export function FileListItem({ file, onPress, onLongPress }: Props) {
  return (
    <TouchableOpacity
      style={styles.container}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={500}
    >
      <Ionicons name="document-text-outline" size={24} color="#6b625a" style={styles.icon} />
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>
          {displayName(file.name)}
        </Text>
        <Text style={styles.meta}>
          {formatFileSize(file.size)} · {formatRelativeTime(file.lastModified)}
        </Text>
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
