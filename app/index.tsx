import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { onAuthStateChanged } from "../src/lib/supabaseAuth";
import BrandMark from "../src/components/BrandMark";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";

const HIGHLIGHTS = [
  { icon: "sparkles-outline" as const, text: "Auto-routed reasoning & vision models" },
  { icon: "people-outline" as const, text: "43 personas & 3-mind Decision Room" },
  { icon: "layers-outline" as const, text: "Live web & document artifact studio" },
];

export default function Index() {
  const insets = useSafeAreaInsets();
  const [authState, setAuthState] = useState<"checking" | "signed-in" | "signed-out">("checking");

  useEffect(() => onAuthStateChanged(null, (user) => setAuthState(user ? "signed-in" : "signed-out")), []);

  useEffect(() => {
    if (authState === "signed-in") router.replace("/(tabs)/chat");
  }, [authState]);

  if (authState !== "signed-out") {
    return (
      <View style={styles.loading}>
        <StarsBackground />
        <BrandMark size={48} />
        <Text style={styles.loadingText}>MANSHVERSE</Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: Math.max(insets.top + 12, 24),
          paddingBottom: Math.max(insets.bottom + 18, 28),
        },
      ]}
    >
      <StarsBackground />

      <View style={styles.topbar}>
        <Text style={styles.brandText}>
          Manshverse<Text style={styles.period}>.</Text>
        </Text>
        <TouchableOpacity onPress={() => router.push("/(auth)/login")} hitSlop={10}>
          <Text style={styles.signInLink}>Sign in</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.hero}>
        <View style={styles.emblem}>
          <BrandMark size={60} bordered={false} />
        </View>
        <Text accessibilityRole="header" style={styles.title}>
          Think clearly,{"\n"}from every angle<Text style={styles.period}>.</Text>
        </Text>
        <Text style={styles.subtitle}>
          One quiet workspace for fast answers, multiple perspectives, and decisions that matter.
        </Text>

        <View style={styles.highlights}>
          {HIGHLIGHTS.map((item) => (
            <View key={item.text} style={styles.highlightRow}>
              <Ionicons name={item.icon} size={17} color={THEME.colors.accent} />
              <Text style={styles.highlightText}>{item.text}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primary}
          onPress={() => router.push("/(auth)/signup")}
          activeOpacity={0.85}
          accessibilityRole="button"
        >
          <Text style={styles.primaryText}>Get Started</Text>
          <Ionicons name="arrow-forward" size={18} color="#ffffff" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondary}
          onPress={() => router.push("/(auth)/login")}
          activeOpacity={0.75}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryText}>I already have an account</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: THEME.colors.bg, paddingHorizontal: 24, justifyContent: "space-between" },
  topbar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brandText: { color: THEME.colors.ink, fontFamily: THEME.fonts.bold, fontSize: 18, letterSpacing: -0.3 },
  period: { color: THEME.colors.accent },
  signInLink: { color: THEME.colors.accent, fontFamily: THEME.fonts.semiBold, fontSize: 14 },
  hero: { alignItems: "flex-start" },
  emblem: {
    width: 76,
    height: 76,
    borderRadius: 22,
    backgroundColor: "#000",
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  title: {
    color: THEME.colors.ink,
    fontFamily: THEME.fonts.extraBold,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.8,
  },
  subtitle: {
    marginTop: 14,
    color: THEME.colors.muted,
    fontFamily: THEME.fonts.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  highlights: { marginTop: 28, gap: 14 },
  highlightRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  highlightText: { color: THEME.colors.inkSoft, fontFamily: THEME.fonts.medium, fontSize: 13.5 },
  actions: { gap: 10 },
  primary: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radii.md,
  },
  primaryText: { color: "#ffffff", fontFamily: THEME.fonts.extraBold, fontSize: 15 },
  secondary: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: THEME.radii.md,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    backgroundColor: THEME.colors.surface,
  },
  secondaryText: { color: THEME.colors.ink, fontFamily: THEME.fonts.semiBold, fontSize: 14 },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12, backgroundColor: THEME.colors.bg },
  loadingText: { color: THEME.colors.quiet, fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.6 },
});
