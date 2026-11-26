import React, { useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import AppIcon from "../../src/components/AppIcon";
import BrandMark from "../../src/components/BrandMark";
import StarsBackground from "../../src/components/StarsBackground";
import { supabase } from "../../src/lib/supabase";
import { doc, onSnapshot } from "../../src/lib/firestore";
import { getPlanSnapshot, getUsageDayKey } from "../../src/lib/account";
import { DEFAULT_PLAN_LIMITS, normalizePlanLimits } from "../../src/lib/plans";
import { MODELS } from "../../src/lib/models";
import { ALL_PERSONAS } from "../../src/lib/personas";
import { getAvatarSource } from "../../src/lib/avatarMap";
import { THEME } from "../../src/lib/theme";

const CATEGORY_META = [
  { key: "historical" as const, label: "Historical" },
  { key: "professional" as const, label: "Professional" },
  { key: "fictional" as const, label: "Fictional" },
];

const COUNCIL_PILLS = [
  { name: "The Founder", color: "#4ade80" },
  { name: "The Stoic", color: "#67e8f9" },
  { name: "The Mathematician", color: "#fbbf24" },
];

export default function SpacesScreen() {
  const insets = useSafeAreaInsets();
  const [personaCat, setPersonaCat] = useState<"historical" | "professional" | "fictional">("historical");
  const [user, setUser] = useState<any>(null);
  const [dbUser, setDbUser] = useState<any>(null);
  const [usageToday, setUsageToday] = useState<Record<string, number>>({});
  const [planLimits, setPlanLimits] = useState(DEFAULT_PLAN_LIMITS);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) setUser(data.session.user);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    const unsubUser = onSnapshot(doc(supabase, "users", user.id), (snap) => {
      if (snap.exists()) setDbUser(snap.data());
    });
    const unsubUsage = onSnapshot(doc(supabase, "users", user.id, "usage", getUsageDayKey()), (snap) => {
      if (snap.exists()) setUsageToday(snap.data() || {});
    });
    const unsubSettings = onSnapshot(doc(supabase, "settings", "platform"), (snap) => {
      if (snap.exists() && snap.data()?.planLimits) {
        setPlanLimits(normalizePlanLimits(snap.data().planLimits) as any);
      }
    });
    return () => {
      unsubUser();
      unsubUsage();
      unsubSettings();
    };
  }, [user?.id]);

  const isCreator = user?.app_metadata?.role === "admin";
  const planSnap = useMemo(() => getPlanSnapshot(dbUser || {}), [dbUser]);
  const activePlan = isCreator ? "ultra" : (planSnap.plan as keyof typeof DEFAULT_PLAN_LIMITS);

  const featuredPersonas = useMemo(
    () => ALL_PERSONAS.filter((p) => p.category === personaCat).slice(0, 6),
    [personaCat]
  );

  const getQuotaLabel = (modelId: string, usageKey?: string) => {
    const key = usageKey || modelId;
    const used = Number(usageToday[key] || 0);
    const limit = planLimits?.[activePlan]?.[key] ?? DEFAULT_PLAN_LIMITS.free[key];
    if (isCreator || limit === Infinity || limit === undefined) return `${used} used · Unlimited`;
    return `${used}/${limit} today`;
  };

  return (
    <View style={styles.container}>
      <StarsBackground />

      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <View style={styles.brandRow}>
          <BrandMark size={24} />
          <Text style={styles.topbarKicker}>SPACES / MODES & MINDS</Text>
        </View>
        <TouchableOpacity style={styles.upgradePill} onPress={() => router.push("/upgrade")}>
          <Text style={styles.upgradePillText}>{isCreator ? "CREATOR" : planSnap.plan.toUpperCase()}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.eyebrow}>THINK IN MORE THAN ONE DIRECTION</Text>
          <Text style={styles.title}>
            Choose a space<Text style={{ color: THEME.colors.accent }}>.</Text>
          </Text>
          <Text style={styles.subtitle}>
            Convene the Decision Room, consult 43 specialized minds, or pick a direct reasoning model.
          </Text>
        </View>

        {/* Decision Room Featured Card */}
        <Text style={styles.sectionTitle}>DELIBERATION</Text>
        <TouchableOpacity
          style={styles.councilCard}
          onPress={() => router.push("/council")}
          activeOpacity={0.82}
          accessibilityRole="button"
        >
          <View style={styles.councilTop}>
            <View style={styles.councilIcon}>
              <AppIcon name="council" size={20} color={THEME.colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.councilTitle}>Decision Room</Text>
              <Text style={styles.councilSub}>Multi-Perspective Executive Synthesis</Text>
            </View>
            <View style={styles.launchChip}>
              <Text style={styles.launchChipText}>Open</Text>
              <Ionicons name="arrow-forward" size={12} color="#ffffff" />
            </View>
          </View>
          <Text style={styles.councilDesc}>
            Bring a hard call or dilemma. Three distinct minds analyze it in parallel, then synthesize a unified action brief.
          </Text>
          <View style={styles.pillRow}>
            {COUNCIL_PILLS.map((m) => (
              <View key={m.name} style={styles.memberPill}>
                <View style={[styles.memberDot, { backgroundColor: m.color }]} />
                <Text style={styles.memberText}>{m.name}</Text>
              </View>
            ))}
          </View>
        </TouchableOpacity>

        {/* Personas Browser Section */}
        <View style={styles.sectionHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>PERSONAS</Text>
            <Text style={styles.sectionSub}>{ALL_PERSONAS.length} historical, expert & fictional minds</Text>
          </View>
          <TouchableOpacity onPress={() => router.push("/personas")} style={styles.seeAllBtn}>
            <Text style={styles.seeAllText}>All {ALL_PERSONAS.length} ↗</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.catBar}>
          {CATEGORY_META.map((c) => {
            const active = personaCat === c.key;
            return (
              <TouchableOpacity
                key={c.key}
                style={[styles.catBtn, active && styles.catBtnActive]}
                onPress={() => setPersonaCat(c.key)}
              >
                <Text style={[styles.catText, active && styles.catTextActive]}>{c.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.personaStrip}>
          {featuredPersonas.map((p) => {
            const avatar = getAvatarSource(p.id);
            return (
              <TouchableOpacity
                key={p.id}
                style={styles.personaTile}
                onPress={() => router.push({ pathname: "/personas", params: { personaId: p.id } })}
                activeOpacity={0.8}
              >
                <View style={styles.personaAvatarWrap}>
                  {avatar ? (
                    <Image source={avatar} style={styles.personaAvatar} />
                  ) : (
                    <View style={[styles.personaFallback, { borderColor: p.color }]}>
                      <Text style={styles.personaFallbackText}>{p.name.charAt(0)}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.personaName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={[styles.personaRole, { color: p.color }]} numberOfLines={1}>
                  {p.sub}
                </Text>
                <Text style={styles.personaDesc} numberOfLines={2}>
                  {p.desc}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Language Models */}
        <View style={[styles.sectionHeaderRow, { marginTop: 26 }]}>
          <View>
            <Text style={styles.sectionTitle}>LANGUAGE MODELS</Text>
            <Text style={styles.sectionSub}>Tap any model to start a thread</Text>
          </View>
          <Text style={styles.countMeta}>0{MODELS.length} OPTIONS</Text>
        </View>

        <View style={styles.modelList}>
          {MODELS.map((model, index) => (
            <TouchableOpacity
              key={model.id}
              style={styles.modelCard}
              onPress={() =>
                router.push({
                  pathname: "/(tabs)/chat",
                  params: { model: model.id, modelRequest: String(Date.now()) },
                })
              }
              activeOpacity={0.78}
              accessibilityRole="button"
            >
              <Text style={styles.modelIndex}>0{index + 1}</Text>
              <View style={styles.modelCopy}>
                <View style={styles.modelNameLine}>
                  <Text style={styles.modelName}>{model.label}</Text>
                  {model.vision ? (
                    <View style={styles.visionBadge}>
                      <Text style={styles.visionText}>VISION</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.modelDesc} numberOfLines={2}>
                  {model.desc}
                </Text>
                <Text style={styles.modelQuota}>{getQuotaLabel(model.id, model.usageKey)}</Text>
              </View>
              <Ionicons name="arrow-up-outline" size={16} color={THEME.colors.accent} style={{ transform: [{ rotate: "45deg" }] }} />
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.colors.bg },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    backgroundColor: THEME.colors.bg,
    zIndex: 10,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: 9 },
  topbarKicker: { color: THEME.colors.muted, fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.1 },
  upgradePill: {
    backgroundColor: THEME.colors.accentMuted,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 11,
    minHeight: 34,
    justifyContent: "center",
  },
  upgradePillText: { color: THEME.colors.ink, fontFamily: THEME.fonts.bold, fontSize: 11, letterSpacing: 0.8 },
  scrollContent: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 40 },
  header: { marginBottom: 24 },
  eyebrow: { color: THEME.colors.accent, fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.3, marginBottom: 8 },
  title: { color: THEME.colors.ink, fontFamily: THEME.fonts.extraBold, fontSize: 32, lineHeight: 37, letterSpacing: -1.4 },
  subtitle: { color: THEME.colors.muted, fontFamily: THEME.fonts.regular, fontSize: 13.5, lineHeight: 20, marginTop: 8 },
  sectionTitle: { color: THEME.colors.quiet, fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.3 },
  sectionSub: { color: THEME.colors.inkSoft, fontFamily: THEME.fonts.semiBold, fontSize: 13.5, marginTop: 3 },
  sectionHeaderRow: { flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", marginBottom: 12 },
  councilCard: {
    marginTop: 10,
    marginBottom: 26,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    borderRadius: THEME.radii.md,
    padding: 16,
  },
  councilTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  councilIcon: {
    width: 40,
    height: 40,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.accentMuted,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  councilTitle: { color: "#fff", fontFamily: THEME.fonts.bold, fontSize: 16 },
  councilSub: { color: THEME.colors.accent, fontFamily: THEME.fonts.medium, fontSize: 11.5, marginTop: 1 },
  launchChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: THEME.radii.xs,
  },
  launchChipText: { color: "#ffffff", fontFamily: THEME.fonts.bold, fontSize: 11.5 },
  councilDesc: { color: THEME.colors.muted, fontFamily: THEME.fonts.regular, fontSize: 12.5, lineHeight: 19, marginBottom: 12 },
  pillRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  memberPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: THEME.radii.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  memberDot: { width: 6, height: 6, borderRadius: 3 },
  memberText: { color: THEME.colors.inkSoft, fontFamily: THEME.fonts.medium, fontSize: 11 },
  seeAllBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: THEME.radii.pill,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    justifyContent: "center",
  },
  seeAllText: { color: THEME.colors.inkSoft, fontFamily: THEME.fonts.semiBold, fontSize: 12 },
  catBar: {
    flexDirection: "row",
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.sm,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 4,
    marginBottom: 14,
  },
  catBtn: { flex: 1, minHeight: 38, justifyContent: "center", alignItems: "center", borderRadius: 6 },
  catBtnActive: { backgroundColor: THEME.colors.accent },
  catText: { color: THEME.colors.muted, fontFamily: THEME.fonts.medium, fontSize: 12.5 },
  catTextActive: { color: "#ffffff", fontFamily: THEME.fonts.bold },
  personaStrip: { gap: 10, paddingRight: 8 },
  personaTile: {
    width: 162,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
    padding: 13,
  },
  personaAvatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    overflow: "hidden",
    marginBottom: 10,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
  },
  personaAvatar: { width: "100%", height: "100%" },
  personaFallback: {
    flex: 1,
    backgroundColor: THEME.colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 22,
  },
  personaFallbackText: { color: "#fff", fontFamily: THEME.fonts.bold, fontSize: 16 },
  personaName: { color: "#fff", fontFamily: THEME.fonts.bold, fontSize: 13.5 },
  personaRole: { fontFamily: THEME.fonts.medium, fontSize: 11, marginTop: 2, marginBottom: 6 },
  personaDesc: { color: THEME.colors.muted, fontFamily: THEME.fonts.regular, fontSize: 11.5, lineHeight: 16 },
  countMeta: { color: THEME.colors.quiet, fontFamily: THEME.fonts.mono, fontSize: 10 },
  modelList: { gap: 10 },
  modelCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
  },
  modelIndex: { width: 22, color: THEME.colors.accent, fontFamily: THEME.fonts.mono, fontSize: 11 },
  modelCopy: { flex: 1 },
  modelNameLine: { flexDirection: "row", alignItems: "center", gap: 7 },
  modelName: { color: THEME.colors.ink, fontFamily: THEME.fonts.bold, fontSize: 14.5 },
  visionBadge: {
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    backgroundColor: THEME.colors.accentMuted,
    borderRadius: THEME.radii.xs,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
  },
  visionText: { color: THEME.colors.accent, fontFamily: THEME.fonts.mono, fontSize: 8.5, letterSpacing: 0.5 },
  modelDesc: { color: THEME.colors.muted, fontFamily: THEME.fonts.regular, fontSize: 12, lineHeight: 17, marginTop: 3 },
  modelQuota: { color: THEME.colors.quiet, fontFamily: THEME.fonts.mono, fontSize: 10, marginTop: 6 },
});
