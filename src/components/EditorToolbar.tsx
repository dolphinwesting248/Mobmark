// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ToolbarButton {
  icon?: keyof typeof Ionicons.glyphMap;
  textOnly?: string;
  snippet: string;
  cursorOffset: number;
}

const TOOLS: (ToolbarButton & { textOnly?: string })[] = [
  { textOnly: 'H2', snippet: '## ', cursorOffset: 3 },
  { textOnly: 'H3', snippet: '### ', cursorOffset: 4 },
  { textOnly: 'B', snippet: '****', cursorOffset: 2 },
  { textOnly: 'I', snippet: '__', cursorOffset: 1 },
  { textOnly: 'S', snippet: '~~~~', cursorOffset: 2 },
  { icon: 'code-slash-outline', snippet: '``', cursorOffset: 1 },
  { icon: 'link-outline', snippet: '[]()', cursorOffset: 1 },
  { icon: 'image-outline', snippet: '![]()', cursorOffset: 1 },
  { icon: 'chatbubble-ellipses-outline', snippet: '> ', cursorOffset: 2 },
  { icon: 'list-outline', snippet: '- ', cursorOffset: 2 },
  { icon: 'list-circle-outline', snippet: '1. ', cursorOffset: 3 },
  { icon: 'checkbox-outline', snippet: '- [ ] ', cursorOffset: 6 },
  { icon: 'remove-outline', snippet: '\n---\n', cursorOffset: 5 },
  { icon: 'grid-outline', snippet: '\n|  |  |\n| --- | --- |\n|  |  |\n', cursorOffset: 4 },
];

interface Props {
  onInsert: (snippet: string, cursorOffset: number) => void;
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
              onPress={() => isTable ? onTableInsert() : onInsert(tool.snippet, tool.cursorOffset)}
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
