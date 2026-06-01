// src/components/OutlineModal.tsx

import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  StyleSheet,
  Pressable,
  ScrollView,
  Animated,
} from 'react-native';
import { HeadingItem } from '../services/markdown.service';

const PANEL_WIDTH = 280;

interface Props {
  visible: boolean;
  headings: HeadingItem[];
  onSelect: (id: string, text: string) => void;
  onClose: () => void;
}

export function OutlineModal({ visible, headings, onSelect, onClose }: Props) {
  const translateX = useRef(new Animated.Value(PANEL_WIDTH)).current;
  const overlayOpacity = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const scrollYRef = useRef(0);

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.timing(translateX, { toValue: 0, duration: 250, useNativeDriver: true }),
        Animated.timing(overlayOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
      ]).start();
      // Restore scroll position after animation
      setTimeout(() => {
        scrollRef.current?.scrollTo({ y: scrollYRef.current, animated: false });
      }, 260);
    }
  }, [visible]);

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(translateX, { toValue: PANEL_WIDTH, duration: 200, useNativeDriver: true }),
      Animated.timing(overlayOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start(() => onClose());
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleClose}>
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
      </Animated.View>
      <Animated.View style={[styles.panel, { transform: [{ translateX }] }]}>
        <View style={styles.header}>
          <Text style={styles.title}>Outline</Text>
          <TouchableOpacity onPress={handleClose}>
            <Text style={styles.close}>✕</Text>
          </TouchableOpacity>
        </View>
        <ScrollView
          ref={scrollRef}
          style={styles.list}
          onScroll={(e) => { scrollYRef.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={100}
        >
          {headings.length === 0 && (
            <Text style={styles.empty}>No headings found</Text>
          )}
          {headings.map((h, i) => (
            <TouchableOpacity
              key={i}
              style={[styles.item, { paddingLeft: 16 + (h.level - 1) * 16 }]}
              onPress={() => { onSelect(h.id, h.text); handleClose(); }}
            >
              <Text style={[styles.itemText, h.level <= 2 && styles.itemBold]} numberOfLines={1}>
                {h.text}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute' as const,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.25)',
  },
  panel: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    width: PANEL_WIDTH,
    backgroundColor: '#fcfaf7',
    borderLeftWidth: 1,
    borderLeftColor: '#ddd5ca',
    shadowColor: '#000',
    shadowOffset: { width: -2, height: 0 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd5ca',
  },
  title: { fontSize: 17, fontWeight: '600', color: '#1c1815' },
  close: { fontSize: 20, color: '#999', padding: 4 },
  list: { flex: 1, paddingTop: 8 },
  empty: { textAlign: 'center', color: '#999', marginTop: 40, fontSize: 14 },
  item: {
    paddingVertical: 12,
    paddingRight: 20,
  },
  itemText: { fontSize: 14, color: '#6b625a', lineHeight: 20 },
  itemBold: { fontWeight: '600', color: '#1c1815' },
});
