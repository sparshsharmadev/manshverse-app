import React, { useRef } from "react";
import { KeyboardAvoidingView, Platform, type StyleProp, View, type ViewStyle } from "react-native";
import { useKeyboardOverlap, type MeasurableViewRef } from "../lib/useKeyboardOverlap";

export default function KeyboardSafeContainer({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const containerRef = useRef<MeasurableViewRef | null>(null);
  const { keyboardPad, onContainerLayout } = useKeyboardOverlap(containerRef);

  return (
    <View
      ref={containerRef}
      onLayout={onContainerLayout}
      style={[
        { flex: 1 },
        style,
        Platform.OS === "android" && keyboardPad > 0 ? { paddingBottom: keyboardPad } : null,
      ]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}
