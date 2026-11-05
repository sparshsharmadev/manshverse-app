import React from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Platform,
} from "react-native";
import { router } from "expo-router";
import AppIcon from "../../src/components/AppIcon";
import StarsBackground from "../../src/components/StarsBackground";
import { THEME } from "../../src/lib/theme";
import { MODELS, SLASH_COMMANDS } from "./chat";

export default function ModelsScreen() {
  return (
    <View style={styles.container}>
      <StarsBackground />
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.eyebrow}>THE MANSHVERSE INDEX / 001—004</Text>
          <Text style={styles.title}>
            Pick a <Text style={styles.accentText}>perspective.</Text>
          </Text>
          <Text style={styles.subtitle}>One workspace. Many ways forward.</Text>
        </View>

        {/* Explore Hub Cards */}
        <View style={styles.hubCards}>
          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push("/council")}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBox, { backgroundColor: "rgba(216, 240, 90, 0.1)" }]}>
              <AppIcon name="council" size={24} color={THEME.colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.hubCardTitle}>Council of Minds</Text>
                <View style={styles.hotBadge}>
                  <Text style={styles.hotBadgeText}>DECISION ROOM</Text>
                </View>
              </View>
              <Text style={styles.hubCardDesc}>
                Pose a difficult question — three distinct perspectives debate it, followed by a decision brief.
              </Text>
            </View>
            <Text style={styles.arrowText}>↗</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.hubCard}
            onPress={() => router.push("/personas")}
            activeOpacity={0.8}
          >
            <View style={[styles.hubIconBox, { backgroundColor: "rgba(134, 239, 172, 0.1)" }]}>
              <AppIcon name="mask" size={24} color="#86efac" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Text style={styles.hubCardTitle}>Persona Conversations</Text>
                <View style={[styles.hotBadge, { borderColor: "rgba(134, 239, 172, 0.3)" }]}>
                  <Text style={[styles.hotBadgeText, { color: "#86efac" }]}>35+ MINDS</Text>
                </View>
              </View>
              <Text style={styles.hubCardDesc}>
                Talk with historical thinkers, specialized professionals, and iconic fictional minds.
              </Text>
            </View>
            <Text style={styles.arrowText}>↗</Text>
          </TouchableOpacity>
        </View>

        {/* Models Section */}
        <Text style={styles.sectionTitle}>CORE LANGUAGE MODELS</Text>
        <View style={styles.modelGrid}>
          {MODELS.map((m, idx) => (
            <TouchableOpacity
              key={m.id}
              style={styles.modelCard}
              onPress={() => router.push("/(tabs)/chat")}
              activeOpacity={0.8}
            >
              <View style={styles.modelCardTop}>
                <Text style={styles.modelIndex}>0{idx + 1}</Text>
                {m.vision ? (
                  <View style={styles.visionTag}>
                    <Text style={styles.visionTagText}>VISION</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.modelName}>{m.label}</Text>
              <Text style={styles.modelDesc}>{m.desc}</Text>
              <View style={styles.modelCardBottom}>
                <Text style={styles.modelType}>
                  {m.id === "mansh/auto"
                    ? "AUTO-ROUTER"
                    : m.id === "openai/gpt-oss-120b"
                    ? "DEEPER REASONING"
                    : m.id === "qwen/qwen3.8-27b"
                    ? "MULTIMODAL & ARTIFACTS"
                    : "QUICK RESPONSES"}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>

        {/* Slash Commands Directory */}
        <Text style={styles.sectionTitle}>INTELLIGENT SLASH COMMANDS</Text>
        <View style={styles.commandsContainer}>
          {SLASH_COMMANDS.map((cmd) => (
            <View key={cmd.name} style={styles.cmdCard}>
              <View style={styles.cmdHeader}>
                <Text style={styles.cmdTitle}>/{cmd.name}</Text>
                <TouchableOpacity
                  style={styles.cmdUseBtn}
                  onPress={() => router.push("/(tabs)/chat")}
                >
                  <Text style={styles.cmdUseBtnText}>Use in chat ↗</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.cmdDetails}>{cmd.description}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgDark,
  },
  scrollContent: {
    padding: 20,
    paddingTop: Platform.OS === "ios" ? 64 : 44,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 28,
  },
  eyebrow: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 2,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  title: {
    fontFamily: THEME.fonts.bold,
    fontSize: 32,
    lineHeight: 38,
    color: THEME.colors.ink,
    letterSpacing: -0.8,
    marginBottom: 6,
  },
  accentText: {
    color: THEME.colors.accent,
  },
  subtitle: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    color: THEME.colors.muted,
  },
  hubCards: {
    gap: 12,
    marginBottom: 32,
  },
  hubCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
  },
  hubIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  hubCardTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 15.5,
    color: THEME.colors.ink,
  },
  hubCardDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.colors.muted,
    marginTop: 4,
  },
  hotBadge: {
    backgroundColor: "rgba(216, 240, 90, 0.12)",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  hotBadgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 8.5,
    color: THEME.colors.accent,
    letterSpacing: 0.5,
  },
  arrowText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: THEME.colors.accent,
  },
  sectionTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 14,
  },
  modelGrid: {
    gap: 12,
    marginBottom: 32,
  },
  modelCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  modelCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  modelIndex: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    color: THEME.colors.accent,
  },
  visionTag: {
    backgroundColor: "rgba(252, 165, 165, 0.1)",
    borderColor: "rgba(252, 165, 165, 0.25)",
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  visionTagText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9,
    color: "#fca5a5",
  },
  modelName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 17,
    color: THEME.colors.ink,
    marginBottom: 4,
  },
  modelDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    lineHeight: 18,
    color: THEME.colors.muted,
    marginBottom: 12,
  },
  modelCardBottom: {
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
    paddingTop: 8,
  },
  modelType: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    letterSpacing: 1,
    color: THEME.colors.quiet,
  },
  commandsContainer: {
    gap: 10,
  },
  cmdCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 14,
  },
  cmdHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  cmdTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: THEME.colors.accent,
  },
  cmdUseBtn: {
    paddingVertical: 2,
    paddingHorizontal: 6,
  },
  cmdUseBtnText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11.5,
    color: THEME.colors.accent,
  },
  cmdDetails: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    color: THEME.colors.muted,
  },
});
