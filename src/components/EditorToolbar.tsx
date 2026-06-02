// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ToolbarButton {
  icon?: keyof typeof Ionicons.glyphMap;
  textOnly?: string;
  prefix: string;
  suffix: string;
}

const TOOLS: ToolbarButton[] = [
  { textOnly: 'H2', prefix: '## ', suffix: '' },
  { textOnly: 'H3', prefix: '### ', suffix: '' },
  { textOnly: 'B', prefix: '**', suffix: '**' },
  { textOnly: 'I', prefix: '_', suffix: '_' },
  { textOnly: 'S', prefix: '~~', suffix: '~~' },
  { icon: 'code-slash-outline', prefix: '`', suffix: '`' },
  { icon: 'code-working-outline', prefix: '\n```\n', suffix: '\n```\n' }, // code block
  { icon: 'link-outline', prefix: '[', suffix: ']()' },
  { icon: 'image-outline', prefix: '![', suffix: ']()' },
  { icon: 'chatbubble-ellipses-outline', prefix: '> ', suffix: '' },
  { icon: 'list-outline', prefix: '- ', suffix: '' },
  { icon: 'list-circle-outline', prefix: '1. ', suffix: '' },
  { icon: 'checkbox-outline', prefix: '- [ ] ', suffix: '' },
  { icon: 'remove-outline', prefix: '\n---\n', suffix: '' },
  { icon: 'grid-outline', prefix: '', suffix: '' }, // table handled separately
];

interface Props {
  onInsert: (prefix: string, suffix: string) => void;
  onTableInsert: () => void;
}

export function EditorToolbar({ onInsert, onTableInsert }: Props) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TOOLS.map((tool, i) => {
          const isTable = tool.icon === 'grid-outline';
          return (
            <TouchableOpacity
              key={i}
              style={styles.button}
              onPress={() => isTable ? onTableInsert() : onInsert(tool.prefix, tool.suffix)}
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
  buttonText: { fontSize: 12, fontWeight: '700', color: '#6b625a' },
});
