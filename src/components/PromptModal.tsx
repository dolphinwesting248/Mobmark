// src/components/PromptModal.tsx

import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

type Level = 'info' | 'warning' | 'error';

interface Props {
  visible: boolean;
  level: Level;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm?: () => void;
  onClose: () => void;
}

const config: Record<Level, { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  info:    { icon: 'information-circle-outline', color: '#2c5ec6', bg: 'rgba(44,94,198,0.06)' },
  warning: { icon: 'warning-outline', color: '#e36209', bg: 'rgba(227,98,9,0.06)' },
  error:   { icon: 'alert-circle-outline', color: '#c0392b', bg: 'rgba(192,57,43,0.06)' },
};

export function PromptModal({ visible, level, title, message, confirmLabel, onConfirm, onClose }: Props) {
  const scale = useRef(new Animated.Value(0.9)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 250, easing: Easing.out(Easing.back(1.06)), useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.95, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => onClose());
  };

  const handleConfirm = () => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.95, duration: 150, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(() => onConfirm?.());
  };

  const c = config[level];

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose}>
        <Animated.View style={[styles.card, { opacity, transform: [{ scale }] }]}>
          <View style={[styles.iconRow, { backgroundColor: c.bg, borderRadius: 50 }]}>
            <Ionicons name={c.icon} size={36} color={c.color} />
          </View>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          <View style={styles.buttons}>
            <TouchableOpacity style={styles.cancelBtn} onPress={handleClose}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
            {confirmLabel && onConfirm && (
              <TouchableOpacity style={[styles.confirmBtn, { backgroundColor: c.color }]} onPress={handleConfirm}>
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              </TouchableOpacity>
            )}
          </View>
        </Animated.View>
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
  card: {
    width: 300,
    backgroundColor: '#fcfaf7',
    borderRadius: 16,
    paddingTop: 28,
    paddingBottom: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 10,
  },
  iconRow: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1c1815',
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    color: '#6b625a',
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 22,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    width: '100%',
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#f0ede8',
    borderWidth: 1,
    borderColor: '#e0dcd6',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: '#6b625a' },
  confirmBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  confirmText: { fontSize: 15, fontWeight: '600', color: '#fff' },
});
