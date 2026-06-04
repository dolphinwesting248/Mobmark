// src/components/TableEditorModal.tsx

import React, { useState, useCallback, useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, TextInput, ScrollView, Pressable, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/useTheme';

const CELL_RE = /\|\s*([^|]*?)\s*(?=\|)/g;

function parseTable(md: string): { headers: string[]; rows: string[][] } {
  const lines = md.split(/\r?\n/);
  const rows: string[][] = [];
  for (const line of lines) {
    if (!line.includes('|')) continue;
    // Skip separator lines (contain -- or :--)
    if (/^[\s|:.-]+$/.test(line) && /-{2,}/.test(line)) continue;
    const cells: string[] = [];
    CELL_RE.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = CELL_RE.exec(line)) !== null) {
      cells.push(m[1].trim());
    }
    if (cells.length > 0) rows.push(cells);
  }
  if (rows.length === 0) return { headers: [], rows: [] };
  return { headers: rows[0], rows: rows.slice(1) };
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
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [editingCell, setEditingCell] = useState<{ r: number; c: number; isHeader: boolean } | null>(null);
  const [editValue, setEditValue] = useState('');
  const initRef = useRef(false);
  const lastTapRef = useRef(0);

  // Parse table text on open
  useEffect(() => {
    if (!visible) { initRef.current = false; return; }
    const parsed = parseTable(tableText);
    setHeaders(parsed.headers);
    setRows(parsed.rows);
    initRef.current = false;
  }, [visible, tableText]);

  // Auto-save after user edits (skip initial parse and programmatic resets)
  useEffect(() => {
    if (!visible) return;
    if (!initRef.current) { initRef.current = true; return; }
    onSave(buildTable(headers, rows));
  }, [headers, rows]);

  const commitEdit = useCallback((r: number, c: number, isHeader: boolean, val: string) => {
    const cur = isHeader ? headers[c] : rows[r][c];
    if (val === cur) { setEditingCell(null); return; }
    if (isHeader) {
      const h = [...headers];
      h[c] = val;
      setHeaders(h);
    } else {
      const newRows = rows.map(row => [...row]);
      newRows[r][c] = val;
      setRows(newRows);
    }
    setEditingCell(null);
  }, [headers, rows]);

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
            <Pressable onPress={() => { if (editingCell) { commitEdit(editingCell.r, editingCell.c, editingCell.isHeader, editValue); Keyboard.dismiss(); } }}>
            <ScrollView horizontal showsHorizontalScrollIndicator scrollEnabled={!editingCell} keyboardShouldPersistTaps="handled">
              <View pointerEvents="box-none">
                <View style={styles.colControls}>
                  {headers.map((_, ci) => (
                    <TouchableOpacity key={ci} style={[styles.colBtn, { borderColor: theme.borderColor, borderWidth: StyleSheet.hairlineWidth }]} onPress={() => delCol(ci)}>
                      <Ionicons name="remove-circle-outline" size={16} color="#c0392b" />
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity style={[styles.addBtn, { borderColor: theme.accentColor }]} onPress={addCol}>
                    <Ionicons name="add-circle-outline" size={16} color={theme.accentColor} />
                  </TouchableOpacity>
                </View>
                <View style={styles.row}>
                  {headers.map((cell, ci) => {
                    const isEditing = editingCell?.r === 0 && editingCell?.c === ci && editingCell?.isHeader;
                    return isEditing ? (
                      <TextInput
                        key={ci}
                        style={[styles.cell, styles.headerCell, styles.cellInput, { color: theme.headingColor, borderColor: theme.accentColor, backgroundColor: theme.codeBgColor }]}
                        value={editValue}
                        onChangeText={setEditValue}
                        onBlur={() => commitEdit(0, ci, true, editValue)}
                        autoFocus
                        selectTextOnFocus
                      />
                    ) : (
                      <TouchableOpacity
                        key={ci}
                        style={[styles.cell, styles.headerCell, { borderColor: theme.borderColor, backgroundColor: theme.codeBgColor }]}
                        onPress={() => {
                          const now = Date.now();
                          if (now - lastTapRef.current < 300) {
                            setEditingCell({ r: 0, c: ci, isHeader: true });
                            setEditValue(cell);
                          }
                          lastTapRef.current = now;
                        }}
                      >
                        <Text style={[styles.cellText, { color: theme.headingColor, fontWeight: '700' }]} numberOfLines={2}>
                          {cell || ' '}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                  <View style={[styles.rowDel, { borderColor: theme.borderColor }]} />
                </View>
                {rows.map((row, ri) => (
                  <View key={ri} style={styles.row}>
                    {row.map((cell, ci) => {
                      const isEditing = editingCell?.r === ri && editingCell?.c === ci && !editingCell?.isHeader;
                      return isEditing ? (
                        <TextInput
                          key={ci}
                          style={[styles.cell, styles.cellInput, { color: theme.textColor, borderColor: theme.accentColor }]}
                          value={editValue}
                          onChangeText={setEditValue}
                          onBlur={() => commitEdit(ri, ci, false, editValue)}
                          autoFocus
                          selectTextOnFocus
                        />
                      ) : (
                        <TouchableOpacity
                          key={ci}
                          style={[styles.cell, { borderColor: theme.borderColor }]}
                          onPress={() => {
                            const now = Date.now();
                            if (now - lastTapRef.current < 300) {
                              setEditingCell({ r: ri, c: ci, isHeader: false });
                              setEditValue(cell);
                            }
                            lastTapRef.current = now;
                          }}
                        >
                          <Text style={[styles.cellText, { color: theme.textColor }]} numberOfLines={2}>
                            {cell || ' '}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                    <TouchableOpacity style={[styles.rowDel, { borderColor: theme.borderColor }]} onPress={() => delRow(ri)}>
                      <Ionicons name="close" size={14} color={theme.mutedColor} />
                    </TouchableOpacity>
                  </View>
                ))}
                <TouchableOpacity style={[styles.addRow, { borderColor: theme.accentColor }]} onPress={addRow}>
                  <Ionicons name="add-circle-outline" size={18} color={theme.accentColor} />
                  <Text style={{ color: theme.accentColor, fontSize: 13, marginLeft: 4 }}>Add row</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
            </Pressable>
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
  colControls: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 10, alignItems: 'flex-end' },
  row: { flexDirection: 'row', paddingHorizontal: 12 },
  cell: { width: 100, paddingVertical: 8, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth, justifyContent: 'center' },
  headerCell: {},
  cellText: { fontSize: 13, textAlign: 'center' },
  cellInput: { fontSize: 13, textAlign: 'center', paddingVertical: 0, paddingHorizontal: 4, borderWidth: 1.5 },
  rowDel: { width: 32, justifyContent: 'center', alignItems: 'center', borderWidth: StyleSheet.hairlineWidth },
  colBtn: { width: 100, height: 24, justifyContent: 'center', alignItems: 'center', borderRadius: 4 },
  addBtn: { width: 32, height: 24, justifyContent: 'center', alignItems: 'center', borderRadius: 4 },
  addRow: { paddingVertical: 10, marginLeft: 12, marginRight: 44, borderWidth: StyleSheet.hairlineWidth, borderRadius: 6, marginTop: 4, alignItems: 'center' },
  editRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  editInput: { flex: 1, borderWidth: 1.5, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  saveBtnSmall: { paddingVertical: 8, borderRadius: 8, alignItems: 'center', paddingHorizontal: 18 },
  saveBtn: { paddingVertical: 10, borderRadius: 8, alignItems: 'center', marginHorizontal: 16, marginVertical: 10 },
  saveBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
