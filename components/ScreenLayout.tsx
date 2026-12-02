import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useResponsive } from '@/hooks/useResponsive';
import { APP } from '@/constants/theme';

type ScreenLayoutProps = {
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  keyboard?: boolean;
  edges?: ('top' | 'bottom' | 'left' | 'right')[];
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  padHorizontal?: boolean;
  backgroundColor?: string;
};

export function ScreenLayout({
  children,
  footer,
  scroll = true,
  keyboard = false,
  edges = ['top'],
  style,
  contentContainerStyle,
  padHorizontal = true,
  backgroundColor = APP.bg,
}: ScreenLayoutProps) {
  const { screenPadding, footerPaddingBottom, headerPaddingTop, moderate } = useResponsive();
  const horizontalPad = padHorizontal ? screenPadding : 0;
  const footerSpace = footer ? moderate(92) + footerPaddingBottom : moderate(24);

  const scrollContent = (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        {
          paddingHorizontal: horizontalPad,
          paddingTop: headerPaddingTop,
          paddingBottom: footer ? footerSpace : moderate(24),
        },
        contentContainerStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );

  const body = scroll ? (
    scrollContent
  ) : (
    <View
      style={[
        styles.flex,
        { paddingHorizontal: horizontalPad, paddingTop: headerPaddingTop },
        contentContainerStyle,
      ]}
    >
      {children}
    </View>
  );

  const shell = (
    <SafeAreaView style={[styles.flex, { backgroundColor }, style]} edges={edges}>
      {body}
      {footer ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor,
              paddingBottom: footerPaddingBottom,
              paddingHorizontal: screenPadding,
            },
          ]}
        >
          {footer}
        </View>
      ) : null}
    </SafeAreaView>
  );

  if (!keyboard) return shell;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {shell}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: APP.border,
  },
});
