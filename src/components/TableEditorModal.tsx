// src/components/TableEditorModal.tsx

import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, TextInput, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

const CELL_RE = /\|\s*([^|]*?)\s*(?=\|)/g;

function parseRow(line: string): string[] {
  const cells: string[] = [];
  let m: RegExpExecArray | null;
  CELL_RE.lastIndex = 0;
  while ((m = CELL_RE.exec(line)) !== null) {
    cells.push(m[1].trim());
  }
  return cells;
}

function parseTable(md: string): { headers: string[]; rows: string[][] } {
  const lines = md.split('\n').map(l => l.trim()).filter(l => l.includes('|'));
  if (lines.length === 0) return { headers: [], rows: [] };
  const cells = lines.map(parseRow);
  const headers = cells[0];
  const sepIdx = cells.findIndex((_, i) => i > 0 && cells[i].every(c => /^:?-+:?$/.test(c)));
  const dataRows = sepIdx > 0 ? cells.slice(sepIdx + 1) : cells.slice(1);
  return { headers, rows: dataRows };
}

function buildTable(headers: string[], rows: string[][]): string {
  const pad = (c: string) => ' ' + c + ' ';
  const headerLine = '|' + headers.map(pad).join('|') + '|';
  const sepLine = '|' + headers.map(() => ' --- ').join('|') + '|';
  const rowLines = rows.map(r => '|' + r.map(pad).join('|') + '|');
  return headerLine + '\n' + sepLine + '\n' + rowLines.join('\n');
}

interface Props {
  visible: boolean;
  tableText: string;
  onSave: (newTable: string) => void;
  onClose: () => void;
}

export function TableEditorModal({ visible, tableText, onSave, onClose }: Props) {
  const { theme } = useTheme();
  const parsed = parseTable(tableText);
  const [headers, setHeaders] = useState(parsed.headers);
  const [rows, setRows] = useState(parsed.rows);
  const [editingCell, setEditingCell] = useState<{ r: number; c: number; isHeader: boolean } | null>(null);
  const [editValue, setEditValue] = useState('');

  const startEdit = useCallback((r: number, c: number, isHeader: boolean) => {
    const val = isHeader ? headers[c] : rows[r][c];
    setEditingCell({ r, c, isHeader });
    setEditValue(val);
  }, [headers, rows]);

  const commitEdit = useCallback(() => {
    if (!editingCell) return;
    const { r, c, isHeader } = editingCell;
    if (isHeader) {
      const h = [...headers];
      h[c] = editValue;
      setHeaders(h);
    } else {
      const newRows = rows.map(row => [...row]);
      newRows[r][c] = editValue;
      setRows(newRows);
    }
    setEditingCell(null);
  }, [editingCell, editValue, headers, rows]);

  const addRow = () => setRows([...rows, headers.map(() => '')]);
  const delRow = (idx: number) => setRows(rows.filter((_, i) => i !== idx));
  const addCol = () => {
    setHeaders([...headers, '']);
    setRows(rows.map(r => [...r, '']));
  };
  const delCol = (idx: number) => {
    setHeaders(headers.filter((_, i) => i !== idx));
    setRows(rows.map(r => r.filter((_, i) => i !== idx)));
  };

  const handleSave = () => {
    onSave(buildTable(headers, rows));
    onClose();
  };

  if (!visible) return null;

  const colCount = headers.length;
  const hasData = colCount > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.modal, { backgroundColor: theme.bgColor, borderColor: theme.borderColor }]}>
          <View style={[styles.header, { borderBottomColor: theme.borderColor }]}>
            <Text style={[styles.title, { color: theme.headingColor }]}>Edit Table</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={[styles.close, { color: theme.mutedColor }]}>✕</Text>
            </TouchableOpacity>
          </View>
          {!hasData ? (
            <Text style={{ color: theme.mutedColor, padding: 24, textAlign: 'center' }}>
              No table data found in selection.
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator>
              <View>
                {/* Column controls */}
                <View style={styles.colControls}>
                  {headers.map((_, ci) => (
                    <TouchableOpacity key={ci} style={[styles.delBtn, { borderColor: theme.borderColor }]} onPress={() => delCol(ci)}>
                      <Ionicons name="remove-circle-outline" size={16} color="#c0392b" />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={[styles.addBtn, { borderColor: theme.accentColor }]} onPress={addCol}>
                    <Ionicons name="add-circle-outline" size={16} color={theme.accentColor} />
                  </TouchableOpacity>
                </View>
                {/* Header row */}
                <View style={styles.row}>
                  {headers.map((cell, ci) => (
                    <TouchableOpacity
                      key={ci}
                      style={[styles.cell, styles.headerCell, { borderColor: theme.borderColor, backgroundColor: theme.codeBgColor }]}
                      onPress={() => startEdit(0, ci, true)}
                    >
                      <Text style={[styles.cellText, { color: theme.headingColor, fontWeight: '700' }]} numberOfLines={2}>
                        {cell || ' '}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <View style={[styles.rowDel, { borderColor: theme.borderColor }]} />
                </View>
                {/* Data rows */}
                {rows.map((row, ri) => (
                  <View key={ri} style={styles.row}>
                    {row.map((cell, ci) => (
                      <TouchableOpacity
                        key={ci}
                        style={[styles.cell, { borderColor: theme.borderColor }]}
                        onPress={() => startEdit(ri, ci, false)}
                      >
                        <Text style={[styles.cellText, { color: theme.textColor }]} numberOfLines={2}>
                          {cell || ' '}
                        </Text>
                      </TouchableOpacity>
                    ))}
                    <TouchableOpacity style={[styles.rowDel, { borderColor: theme.borderColor }]} onPress={() => delRow(ri)}>
                      <Ionicons name="close" size={14} color={theme.mutedColor} />
                    </TouchableOpacity>
                  </View>
                ))}
                {/* Add row */}
                <TouchableOpacity style={[styles.addRow, { borderColor: theme.accentColor }]} onPress={addRow}>
                  <Ionicons name="add-circle-outline" size={18} color={theme.accentColor} />
                  <Text style={{ color: theme.accentColor, fontSize: 13, marginLeft: 4 }}>Add row</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
          {/* Cell edit bar */}
          {editingCell && (
            <View style={[styles.editRow, { borderTopColor: theme.borderColor }]}>
              <TextInput
                style={[styles.editInput, { color: theme.textColor, borderColor: theme.accentColor }]}
                value={editValue}
                onChangeText={setEditValue}
                onSubmitEditing={commitEdit}
                autoFocus
                selectTextOnFocus
              />
              <TouchableOpacity style={[styles.saveBtnSmall, { backgroundColor: theme.accentColor }]} onPress={commitEdit}>
                <Text style={styles.saveBtnText}>OK</Text>
              </TouchableOpacity>
            </View>
          )}
          {/* Save */}
          {!editingCell && (
            <TouchableOpacity style={[styles.saveBtn, { backgroundColor: theme.accentColor }]} onPress={handleSave}>
              <Text style={styles.saveBtnText}>Save Table</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', alignItems: 'center' },
  modal: { width: '92%', maxHeight: '85%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 17, fontWeight: '600' },
  close: { fontSize: 20, padding: 4 },
  colControls: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 10, gap: 4 },
  row: { flexDirection: 'row', paddingHorizontal: 12 },
  cell: { width: 100, paddingVertical: 8, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  headerCell: {},
  cellText: { fontSize: 13, textAlign: 'center' },
  rowDel: { width: 32, justifyContent: 'center', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  delBtn: { width: 100, height: 24, justifyContent: 'center', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 4 },
  addBtn: { width: 32, height: 24, justifyContent: 'center', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth, borderRadius: 4 },
  addRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, marginHorizontal: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, marginTop: 4 },
  editRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  editInput: { flex: 1, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  saveBtnSmall: { paddingVertical: 8, borderRadius: 8, alignItems: 'center', paddingHorizontal: 18 },
  saveBtn: { paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginHorizontal: 16, marginVertical: 10 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
