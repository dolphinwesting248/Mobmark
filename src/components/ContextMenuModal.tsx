// src/components/ContextMenuModal.tsx

import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal, Animated, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface ContextMenuAction {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
}

interface Props {
  visible: boolean;
  actions: ContextMenuAction[];
  onPress: (key: string) => void;
  onClose: () => void;
  bgColor: string;
  textColor: string;
  borderColor: string;
  accentColor: string;
  mutedColor: string;
}

const ACTION_HEIGHT = 44;
const SEP_HEIGHT = 1;
const PADDING = 8;
const MENU_WIDTH = 220;

function menuHeight(items: ContextMenuAction[]): number {
  const seps = items.filter(a => a.key === '---').length;
  return items.filter(a => a.key !== '---').length * ACTION_HEIGHT + seps * SEP_HEIGHT + PADDING * 2;
}

export function ContextMenuModal({ visible, actions, onPress, onClose, bgColor, textColor, borderColor, accentColor, mutedColor }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.92)).current;
  const [centerY, setCenterY] = useState(0);

  useEffect(() => {
    if (visible) {
      // Calc position before animating — avoids flexbox first-frame flash
      const { height, width } = Dimensions.get('window');
      setCenterY((height - menuHeight(actions)) / 2);

      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, useNativeDriver: true }),
      ]).start();
    } else {
      opacity.setValue(0);
      scale.setValue(0.92);
    }
  }, [visible]);

  const top = centerY > 0 ? centerY : 100;
  const left = (Dimensions.get('window').width - MENU_WIDTH) / 2;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <Animated.View
          style={[
            styles.menu,
            {
              backgroundColor: bgColor,
              borderColor,
              position: 'absolute',
              top,
              left,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          {actions.map((action, i) => {
            if (action.key === '---') {
              return <View key={`sep-${i}`} style={[styles.separator, { backgroundColor: borderColor }]} />;
            }
            return (
              <TouchableOpacity
                key={action.key}
                style={styles.item}
                onPress={() => onPress(action.key)}
              >
                <Ionicons
                  name={action.icon}
                  size={18}
                  color={action.destructive ? '#d32f2f' : mutedColor}
                />
                <Text
                  style={[
                    styles.label,
                    { color: action.destructive ? '#d32f2f' : textColor },
                  ]}
                >
                  {action.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </Animated.View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  menu: {
    width: 220,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: PADDING,
    elevation: 12,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ACTION_HEIGHT,
    paddingHorizontal: 18,
    gap: 12,
  },
  label: {
    fontSize: 15,
  },
  separator: {
    height: SEP_HEIGHT,
    marginVertical: 4,
    marginHorizontal: 18,
  },
});
