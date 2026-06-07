// src/components/EditorToolbar.tsx

import React from 'react';
import { View, TouchableOpacity, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ToolbarKey } from '../types';

interface ToolbarButton {
  key: ToolbarKey;
  icon?: keyof typeof Ionicons.glyphMap;
  textOnly?: string;
  prefix: string;
  suffix: string;
  selectionAware?: boolean;
}

const ALL_TOOLS: ToolbarButton[] = [
  { key: 'h2', textOnly: 'H2', prefix: '## ', suffix: '', selectionAware: true },
  { key: 'h3', textOnly: 'H3', prefix: '### ', suffix: '', selectionAware: true },
  { key: 'bold', textOnly: 'B', prefix: '**', suffix: '**', selectionAware: true },
  { key: 'italic', textOnly: 'I', prefix: '_', suffix: '_', selectionAware: true },
  { key: 'strikethrough', textOnly: 'S', prefix: '~~', suffix: '~~', selectionAware: true },
  { key: 'highlight', textOnly: '==', prefix: '==', suffix: '==', selectionAware: true },
  { key: 'sup', textOnly: 'x^', prefix: '^', suffix: '^', selectionAware: true },
  { key: 'sub', textOnly: 'x~', prefix: '~', suffix: '~', selectionAware: true },
  { key: 'inlineMath', textOnly: '$', prefix: '$', suffix: '$', selectionAware: true },
  { key: 'blockMath', textOnly: '$$', prefix: '\n$$\n', suffix: '\n$$\n', selectionAware: true },
  { key: 'inlineCode', icon: 'code-slash-outline', prefix: '`', suffix: '`', selectionAware: true },
  { key: 'codeBlock', icon: 'code-working-outline', prefix: '\n```\n', suffix: '\n```\n', selectionAware: true },
  { key: 'blockquote', icon: 'chatbubble-ellipses-outline', prefix: '> ', suffix: '', selectionAware: true },
  { key: 'emoji', icon: 'happy-outline', prefix: ':', suffix: ':' },
  { key: 'link', icon: 'link-outline', prefix: '[', suffix: ']()' },
  { key: 'image', icon: 'image-outline', prefix: '![', suffix: ']()' },
  { key: 'ulist', icon: 'list-outline', prefix: '- ', suffix: '' },
  { key: 'olist', icon: 'list-circle-outline', prefix: '1. ', suffix: '' },
  { key: 'tasklist', icon: 'checkbox-outline', prefix: '- [ ] ', suffix: '' },
  { key: 'hr', icon: 'remove-outline', prefix: '\n***\n', suffix: '' },
  { key: 'pagebreak', textOnly: '§', prefix: '\n<!-- page -->\n', suffix: '' },
  { key: 'table', icon: 'grid-outline', prefix: '', suffix: '' },
  { key: 'editTable', icon: 'create-outline', prefix: '', suffix: '' },
  { key: 'mermaid', icon: 'git-branch-outline', prefix: '\n```mermaid\n', suffix: '\n```\n', selectionAware: true },
  { key: 'echarts', icon: 'bar-chart-outline', prefix: '\n```echarts\n{\n  \n}\n```\n', suffix: '' },
  { key: 'dot', icon: 'git-network-outline', prefix: '\n```dot\n', suffix: '\n```\n', selectionAware: true },
  { key: 'csv', icon: 'albums-outline', prefix: '\n```csv\n', suffix: '\n```\n', selectionAware: true },
  { key: 'abc', icon: 'musical-note-outline', prefix: '\n```abc\n', suffix: '\n```\n', selectionAware: true },
];

const TOOL_MAP = new Map<ToolbarKey, ToolbarButton>();
ALL_TOOLS.forEach(t => TOOL_MAP.set(t.key, t));

interface Props {
  onInsert: (prefix: string, suffix: string) => void;
  onTableInsert: () => void;
  onTableEdit: () => void;
  onImageInsert: () => void;
  hasSelection: boolean;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  borderColor: string;
  bgColor: string;
  toolbarOrder?: ToolbarKey[];
  toolbarDisabled?: ToolbarKey[];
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

export function EditorToolbar({ onInsert, onTableInsert, onTableEdit, onImageInsert, hasSelection, textColor, mutedColor, accentColor, borderColor, bgColor, toolbarOrder, toolbarDisabled }: Props) {
  const buttonBg = lighten(bgColor, 0.96);
  const buttonBorder = lighten(borderColor, 0.5);
  const disabledSet = new Set(toolbarDisabled || []);

  const tools = (toolbarOrder || ALL_TOOLS.map(t => t.key))
    .map(k => TOOL_MAP.get(k))
    .filter((t): t is ToolbarButton => !!t && !disabledSet.has(t.key));

  return (
    <View style={[styles.container, { borderTopColor: borderColor, backgroundColor: bgColor }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {tools.map((tool, i) => {
            const isTable = tool.key === 'table';
            const isEditTable = tool.key === 'editTable';
            const isImage = tool.key === 'image';
            const active = hasSelection && tool.selectionAware;
            return (
              <TouchableOpacity
                key={tool.key}
                style={[
                  styles.button,
                  { backgroundColor: buttonBg, borderColor: buttonBorder },
                  active && { backgroundColor: hexToRgba(accentColor, 0.12), borderColor: accentColor },
                ]}
                onPress={() => {
                  if (isTable) onTableInsert();
                  else if (isEditTable) onTableEdit();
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
