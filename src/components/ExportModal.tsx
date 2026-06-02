// src/components/ExportModal.tsx

import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system/legacy';
import { markdownToHTML } from '../services/markdown.service';

interface Props {
  visible: boolean;
  fileName: string;
  markdownContent: string;
  onClose: () => void;
}

export function ExportModal({ visible, fileName, markdownContent, onClose }: Props) {
  const [exporting, setExporting] = useState(false);

  const buildFullHTML = (body: string) => `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{font-family:Georgia,serif;color:#333;line-height:1.6;padding:20px;max-width:800px;margin:0 auto}
pre{background:#f5f5f5;padding:12px;border-radius:6px;overflow-x:auto;font-size:0.9em}
code{font-family:monospace;background:#f0f0f0;padding:2px 6px;border-radius:4px}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #ddd;padding:8px;text-align:left}
blockquote{border-left:3px solid #ddd;margin-left:0;padding-left:16px;color:#666}
img{max-width:100%}
</style></head><body>${body}</body></html>`;

  const handleExport = async (format: 'html' | 'pdf') => {
    setExporting(true);
    try {
      const bodyHTML = markdownToHTML(markdownContent);
      const fullHTML = buildFullHTML(bodyHTML);
      const baseName = fileName.replace(/\.md$/i, '');

      if (format === 'html') {
        const cacheDir = FileSystem.cacheDirectory + 'export/';
        await FileSystem.makeDirectoryAsync(cacheDir, { intermediates: true }).catch(() => {});
        const uri = cacheDir + baseName + '.html';
        await FileSystem.writeAsStringAsync(uri, fullHTML);
        await Sharing.shareAsync(uri, { mimeType: 'text/html', dialogTitle: baseName });
      } else {
        const { uri } = await Print.printToFileAsync({ html: fullHTML, base64: false });
        if (uri) {
          const cacheDir = FileSystem.cacheDirectory + 'export/';
          await FileSystem.makeDirectoryAsync(cacheDir, { intermediates: true }).catch(() => {});
          const destUri = cacheDir + baseName + '.pdf';
          await FileSystem.moveAsync({ from: uri, to: destUri });
          await Sharing.shareAsync(destUri, { mimeType: 'application/pdf', dialogTitle: baseName });
        }
      }
    } catch {} finally {
      setExporting(false);
      onClose();
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.menu}>
          <Text style={styles.title}>Export "{fileName}"</Text>

          {exporting ? (
            <ActivityIndicator size="large" color="#bc6a3a" style={{ paddingVertical: 24 }} />
          ) : (
            <>
              <TouchableOpacity style={styles.row} onPress={() => handleExport('html')}>
                <Ionicons name="code-slash-outline" size={22} color="#6b625a" style={styles.icon} />
                <Text style={styles.rowText}>HTML</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.row} onPress={() => handleExport('pdf')}>
                <Ionicons name="document-outline" size={22} color="#6b625a" style={styles.icon} />
                <Text style={styles.rowText}>PDF</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.row} onPress={() => {}} disabled>
                <Ionicons name="image-outline" size={22} color="#ccc" style={styles.icon} />
                <Text style={styles.rowTextDisabled}>Image (coming soon)</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menu: {
    width: 280,
    backgroundColor: '#fcfaf7',
    borderRadius: 14,
    paddingTop: 20,
    paddingBottom: 12,
    paddingHorizontal: 4,
    borderWidth: 1,
    borderColor: '#ddd5ca',
    elevation: 8,
  },
  title: {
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
  rowTextDisabled: { fontSize: 16, color: '#ccc' },
});
