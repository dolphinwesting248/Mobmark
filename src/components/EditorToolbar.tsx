// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';

interface ToolbarButton {
  label: string;
  snippet: string;
  cursorOffset: number; // chars from insert start to place cursor
}

const TOOLS: ToolbarButton[] = [
  { label: 'H2', snippet: '## ', cursorOffset: 3 },
  { label: 'H3', snippet: '### ', cursorOffset: 4 },
  { label: 'B', snippet: '****', cursorOffset: 2 },
  { label: 'I', snippet: '__', cursorOffset: 1 },
  { label: 'S', snippet: '~~~~', cursorOffset: 2 },
  { label: '`', snippet: '``', cursorOffset: 1 },
  { label: 'LNK', snippet: '[]()', cursorOffset: 1 },
  { label: 'IMG', snippet: '![]()', cursorOffset: 1 },
  { label: '>', snippet: '> ', cursorOffset: 2 },
  { label: '-', snippet: '- ', cursorOffset: 2 },
  { label: '1.', snippet: '1. ', cursorOffset: 3 },
  { label: '[ ]', snippet: '- [ ] ', cursorOffset: 6 },
  { label: '---', snippet: '\n---\n', cursorOffset: 5 },
  { label: 'TBL', snippet: '\n|  |  |\n| --- | --- |\n|  |  |\n', cursorOffset: 4 },
];

interface Props {
  onInsert: (snippet: string, cursorOffset: number) => void;
}

export function EditorToolbar({ onInsert }: Props) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TOOLS.map((tool) => (
          <TouchableOpacity
            key={tool.label}
            style={styles.button}
            onPress={() => onInsert(tool.snippet, tool.cursorOffset)}
          >
            <Text style={styles.buttonText}>{tool.label}</Text>
          </TouchableOpacity>
        ))}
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
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 2,
    backgroundColor: '#f0ede8',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  buttonText: { fontSize: 13, fontWeight: '600', color: '#6b625a' },
});
