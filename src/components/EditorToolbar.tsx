// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface ToolbarButton {
  icon?: keyof typeof Ionicons.glyphMap;
  textOnly?: string;
  prefix: string;
  suffix: string;
  selectionAware?: boolean;
}

const TOOLS: ToolbarButton[] = [
  { textOnly: 'H2', prefix: '## ', suffix: '', selectionAware: true },
  { textOnly: 'H3', prefix: '### ', suffix: '', selectionAware: true },
  { textOnly: 'B', prefix: '**', suffix: '**', selectionAware: true },
  { textOnly: 'I', prefix: '_', suffix: '_', selectionAware: true },
  { textOnly: 'S', prefix: '~~', suffix: '~~', selectionAware: true },
  { textOnly: '==', prefix: '==', suffix: '==', selectionAware: true },
  { icon: 'pencil-outline', prefix: '==', suffix: '=={}', selectionAware: true },
  { textOnly: 'x^', prefix: '^', suffix: '^', selectionAware: true },
  { textOnly: 'x~', prefix: '~', suffix: '~', selectionAware: true },
  { textOnly: '$', prefix: '$', suffix: '$', selectionAware: true },
  { textOnly: '$$', prefix: '\n$$\n', suffix: '\n$$\n', selectionAware: true },
  { icon: 'code-slash-outline', prefix: '`', suffix: '`', selectionAware: true },
  { icon: 'code-working-outline', prefix: '\n```\n', suffix: '\n```\n', selectionAware: true },
  { icon: 'chatbubble-ellipses-outline', prefix: '> ', suffix: '', selectionAware: true },
  { icon: 'happy-outline', prefix: ':', suffix: ':' },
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
  textColor: string;
  mutedColor: string;
  accentColor: string;
  borderColor: string;
  bgColor: string;
}

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function lighten(hex: string, factor: number): string {
  const r = Math.min(255, Math.round(parseInt(hex.slice(1, 3), 16) * (1 - factor) + 255 * factor));
  const g = Math.min(255, Math.round(parseInt(hex.slice(3, 5), 16) * (1 - factor) + 255 * factor));
  const b = Math.min(255, Math.round(parseInt(hex.slice(5, 7), 16) * (1 - factor) + 255 * factor));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function EditorToolbar({ onInsert, onTableInsert, onImageInsert, hasSelection, textColor, mutedColor, accentColor, borderColor, bgColor }: Props) {
  const buttonBg = lighten(bgColor, 0.96);
  const buttonBorder = lighten(borderColor, 0.5);

  return (
    <View style={[styles.container, { borderTopColor: borderColor, backgroundColor: bgColor }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {TOOLS.map((tool, i) => {
          const isTable = tool.icon === 'grid-outline';
          const isImage = tool.icon === 'image-outline';
          const active = hasSelection && tool.selectionAware;
          return (
            <TouchableOpacity
              key={i}
              style={[
                styles.button,
                { backgroundColor: buttonBg, borderColor: buttonBorder },
                active && { backgroundColor: hexToRgba(accentColor, 0.12), borderColor: accentColor },
              ]}
              onPress={() => {
                if (isTable) onTableInsert();
                else if (isImage) onImageInsert();
                else onInsert(tool.prefix, tool.suffix);
              }}
            >
              {tool.textOnly ? (
                <Text style={[styles.buttonText, { color: mutedColor }]}>{tool.textOnly}</Text>
              ) : (
                <Ionicons name={tool.icon!} size={18} color={mutedColor} />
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
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginHorizontal: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  buttonText: { fontSize: 12, fontWeight: '700' },
});
