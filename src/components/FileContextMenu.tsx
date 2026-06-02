// src/components/FileContextMenu.tsx

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedModal } from './AnimatedModal';

interface Props {
  visible: boolean;
  fileName: string;
  isDirectory?: boolean;
  onRename: () => void;
  onShare: () => void;
  onDelete: () => void;
  onClose: () => void;
}

export function FileContextMenu({ visible, fileName, isDirectory, onRename, onShare, onDelete, onClose }: Props) {
  return (
    <AnimatedModal visible={visible} onClose={onClose}>
      <View style={styles.menu}>
        <Text style={styles.fileName} numberOfLines={1}>
          {fileName}
        </Text>

        <TouchableOpacity style={styles.row} onPress={onRename}>
          <Ionicons name="pencil-outline" size={20} color="#6b625a" style={styles.icon} />
          <Text style={styles.rowText}>Rename</Text>
        </TouchableOpacity>

        {!isDirectory && (
          <TouchableOpacity style={styles.row} onPress={onShare}>
            <Ionicons name="share-outline" size={20} color="#6b625a" style={styles.icon} />
            <Text style={styles.rowText}>Share</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity style={styles.row} onPress={onDelete}>
          <Ionicons name="trash-outline" size={20} color="#c0392b" style={styles.icon} />
          <Text style={[styles.rowText, styles.deleteText]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </AnimatedModal>
  );
}

const styles = StyleSheet.create({
  menu: {
    width: 280,
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    paddingTop: 20,
    paddingBottom: 12,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  fileName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1c1815',
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 8,
    marginHorizontal: 4,
  },
  icon: { marginRight: 14 },
  rowText: { fontSize: 16, color: '#6b625a' },
  deleteText: { color: '#c0392b' },
});
