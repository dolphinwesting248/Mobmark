// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ToolbarButton {
  icon?: keyof typeof Ionicons.glyphMap;
  textOnly?: string;
  prefix: string;
  suffix: string;
  selectionAware?: boolean; // only highlight when hasSelection
}

const TOOLS: ToolbarButton[] = [
  { textOnly: 'H2', prefix: '## ', suffix: '', selectionAware: true },
  { textOnly: 'H3', prefix: '### ', suffix: '', selectionAware: true },
  { textOnly: 'B', prefix: '**', suffix: '**', selectionAware: true },
  { textOnly: 'I', prefix: '_', suffix: '_', selectionAware: true },
  { textOnly: 'S', prefix: '~~', suffix: '~~', selectionAware: true },
  { icon: 'code-slash-outline', prefix: '`', suffix: '`', selectionAware: true },
  { icon: 'code-working-outline', prefix: '\n```\n', suffix: '\n```\n', selectionAware: true },
  { icon: 'chatbubble-ellipses-outline', prefix: '> ', suffix: '', selectionAware: true },
  { icon: 'link-outline', prefix: '[', suffix: ']()' },
  { icon: 'image-outline', prefix: '![', suffix: ']()' },
  { icon: 'list-outline', prefix: '- ', suffix: '' },
  { icon: 'list-circle-outline', prefix: '1. ', suffix: '' },
  { icon: 'checkbox-outline', prefix: '- [ ] ', suffix: '' },
  { icon: 'remove-outline', prefix: '\n---\n', suffix: '' },
  { icon: 'grid-outline', prefix: '', suffix: '' },
];

interface Props {
  onInsert: (prefix: string, suffix: string) => void;
  onTableInsert: () => void;
  onImageInsert: () => void;
  hasSelection: boolean;
}

export function EditorToolbar({ onInsert, onTableInsert, onImageInsert, hasSelection }: Props) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TOOLS.map((tool, i) => {
          const isTable = tool.icon === 'grid-outline';
          const isImage = tool.icon === 'image-outline';
          return (
            <TouchableOpacity
              key={i}
              style={[styles.button, hasSelection && tool.selectionAware && styles.buttonActive]}
              onPress={() => {
                if (isTable) onTableInsert();
                else if (isImage) onImageInsert();
                else onInsert(tool.prefix, tool.suffix);
              }}
            >
              {tool.textOnly ? (
                <Text style={styles.buttonText}>{tool.textOnly}</Text>
              ) : (
                <Ionicons name={tool.icon!} size={18} color="#6b625a" />
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e0e0e0',
    backgroundColor: '#faf9f5',
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 2,
    backgroundColor: '#f0ede8',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  buttonActive: {
    backgroundColor: 'rgba(188,106,58,0.12)',
    borderColor: '#bc6a3a',
  },
  buttonText: { fontSize: 12, fontWeight: '700', color: '#6b625a' },
});
