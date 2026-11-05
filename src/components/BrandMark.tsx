import React from "react";
import { View, StyleSheet } from "react-native";
import Svg, { Rect, G, Line, Circle } from "react-native-svg";
import { THEME } from "../lib/theme";

interface BrandMarkProps {
  size?: number;
  bordered?: boolean;
}

export default function BrandMark({ size = 30, bordered = true }: BrandMarkProps) {
  const borderRadius = Math.round(size * 0.28);

  return (
    <View
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius,
          borderWidth: bordered ? 1 : 0,
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Rect width="100" height="100" fill="#000" />
        <G transform="translate(50, 50)">
          <Line x1="0" y1="0" x2="0" y2="-32" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="28" y2="-13" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="33" y2="11" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="8" y2="31" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="-22" y2="28" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="-31" y2="-4" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
          <Line x1="0" y1="0" x2="-11" y2="-29" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />

          <Circle cx="0" cy="0" r="4" fill="#fff" />
          <Circle cx="0" cy="-32" r="2" fill="#fff" />
          <Circle cx="33" cy="11" r="2" fill="#fff" />
          <Circle cx="-22" cy="28" r="2" fill="#fff" />

          <Circle cx="28" cy="-13" r="1.2" fill="#fff" opacity={0.6} />
          <Circle cx="8" cy="31" r="1.2" fill="#fff" opacity={0.6} />
          <Circle cx="-31" cy="-4" r="1.2" fill="#fff" opacity={0.6} />
          <Circle cx="-11" cy="-29" r="1.2" fill="#fff" opacity={0.6} />
        </G>
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#000",
    borderColor: THEME.colors.border,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
});
