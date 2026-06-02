// src/components/PromptModal.tsx

import React, { useEffect, useRef } from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet, Animated, Easing } from 'react-native';
import { useTheme } from '../hooks/useTheme';

type Level = 'info' | 'warning' | 'error';

interface Props { visible: boolean; level: Level; title: string; message: string; onClose: () => void; }

const levelColors: Record<Level, string> = { info: '#2c5ec6', warning: '#e36209', error: '#c0392b' };

export function PromptModal({ visible, level, title, message, onClose }: Props) {
  const { theme } = useTheme();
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

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={handleClose}>
        <Animated.View style={[styles.card, { backgroundColor: theme.bgColor, borderColor: theme.borderColor, opacity, transform: [{ scale }] }]}>
          <Text style={[styles.title, { color: levelColors[level] }]}>{title}</Text>
          <Text style={[styles.message, { color: theme.textColor }]}>{message}</Text>
          <View style={styles.buttons}>
            <TouchableOpacity onPress={handleClose}>
              <Text style={[styles.cancelText, { color: theme.mutedColor }]}>Cancel</Text>
            </TouchableOpacity>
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
    borderRadius: 14,
    paddingTop: 22,
    paddingBottom: 18,
    paddingHorizontal: 22,
    borderWidth: 1,
    borderColor: '#ddd5ca',
    shadowColor: '#493122',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },
  message: {
    fontSize: 14,
    color: '#6b625a',
    lineHeight: 21,
    marginBottom: 20,
  },
  buttons: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  cancelText: { fontSize: 16, color: '#999' },
});
