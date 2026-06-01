// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';

interface ToolbarButton {
  label: string;
  snippet: string;
}

const TOOLS: ToolbarButton[] = [
  { label: 'H', snippet: '## ' },
  { label: 'B', snippet: '****' },
  { label: 'I', snippet: '__' },
  { label: '`', snippet: '``' },
  { label: '-', snippet: '- ' },
  { label: '[ ]', snippet: '- [ ] ' },
  { label: '>', snippet: '> ' },
  { label: '---', snippet: '\n---\n' },
  { label: 'TBL', snippet: '\n| Col1 | Col2 |\n| --- | --- |\n|  |  |\n' },
  { label: 'LNK', snippet: '[]()' },
];

interface Props {
  onInsert: (snippet: string) => void;
}

export function EditorToolbar({ onInsert }: Props) {
  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TOOLS.map((tool) => (
          <TouchableOpacity
            key={tool.label}
            style={styles.button}
            onPress={() => onInsert(tool.snippet)}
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
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginHorizontal: 3,
    backgroundColor: '#f0ede8',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  buttonText: { fontSize: 14, fontWeight: '600', color: '#6b625a' },
});
