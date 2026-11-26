import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  Image,
  Modal,
  Platform,
  Alert,
  KeyboardAvoidingView,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "../src/lib/supabase";
import { collection, addDoc } from "../src/lib/firestore";
import BrandMark from "../src/components/BrandMark";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";
import { getAvatarSource } from "../src/lib/avatarMap";
import { ALL_PERSONAS, type PersonaItem } from "../src/lib/personas";

export { ALL_PERSONAS, type PersonaItem };

export default function PersonasScreen() {
  const insets = useSafeAreaInsets();
  const { personaId } = useLocalSearchParams<{ personaId?: string }>();
  const initialPersona = useMemo(
    () => (typeof personaId === "string" ? ALL_PERSONAS.find((p) => p.id === personaId) || null : null),
    [personaId]
  );
  const [activeCategory, setActiveCategory] = useState<"historical" | "professional" | "fictional">(
    initialPersona?.category || "historical"
  );
  const [search, setSearch] = useState("");
  const [selectedPersona, setSelectedPersona] = useState<PersonaItem | null>(initialPersona);
  const [intakeValues, setIntakeValues] = useState<Record<string, string>>({});
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    if (!initialPersona) return;
    const timer = setTimeout(() => {
      setActiveCategory(initialPersona.category);
      setSelectedPersona(initialPersona);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialPersona]);

  const filtered = useMemo(() => {
    return ALL_PERSONAS.filter((p) => {
      const matchCat = search.trim() ? true : p.category === activeCategory;
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sub.toLowerCase().includes(search.toLowerCase()) ||
        p.desc.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [activeCategory, search]);

  const handleStartConversation = async () => {
    if (!selectedPersona) return;
    setStarting(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        Alert.alert("Sign In", "Please sign in to start a conversation.");
        setStarting(false);
        return;
      }

      let intakeContext = "";
      if (selectedPersona.fields && selectedPersona.fields.length > 0) {
        const lines = selectedPersona.fields
          .filter((f) => intakeValues[f.id]?.trim())
          .map((f) => `${f.label}: ${intakeValues[f.id].trim()}`)
          .join("\n");
        if (lines) intakeContext = `\n\nUSER INTAKE CONTEXT:\n${lines}`;
      }
      if (intakeValues.additional?.trim()) {
        intakeContext += `\nAdditional context: ${intakeValues.additional.trim()}`;
      }

      const fullPrompt = `${selectedPersona.prompt}${intakeContext}`;
      const nowIso = new Date().toISOString();

      const convRef = await addDoc(collection(supabase, "users", user.id, "conversations"), {
        title: `Chat with ${selectedPersona.name}`,
        model: selectedPersona.name,
        personaId: selectedPersona.id,
        personaName: selectedPersona.name,
        systemPrompt: fullPrompt,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      await addDoc(collection(supabase, "users", user.id, "conversations", convRef.id, "messages"), {
        role: "assistant",
        content: `Greetings. I am ${selectedPersona.name}. How may I focus my thoughts for you today?`,
        modelLabel: selectedPersona.name,
        createdAt: nowIso,
      });

      setSelectedPersona(null);
      setIntakeValues({});
      router.replace({ pathname: "/(tabs)/chat", params: { conversationId: convRef.id } });
    } catch {
      Alert.alert("Error", "Could not start conversation.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StarsBackground />

      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <View style={styles.topbarCenter}>
          <Text style={styles.topbarTitle}>Personas</Text>
          <Text style={styles.topbarSub}>{ALL_PERSONAS.length} Specialized Perspectives</Text>
        </View>
        <BrandMark size={28} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom + 24, 48) }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / PERSPECTIVES</Text>
          <Text style={styles.heroTitle}>
            Step into a<Text style={{ color: THEME.colors.accent }}> different mind.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Consult historical polymaths, specialized professionals, or iconic fictional thinkers in dedicated 1-on-1 dialogue.
          </Text>
        </View>

        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={16} color="#777" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search all 43 minds by name or focus..."
            placeholderTextColor="#666"
            value={search}
            onChangeText={setSearch}
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch("")}>
              <Ionicons name="close-circle" size={16} color="#666" />
            </TouchableOpacity>
          ) : null}
        </View>

        {!search.trim() ? (
          <View style={styles.tabBar}>
            {(["historical", "professional", "fictional"] as const).map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                  onPress={() => setActiveCategory(cat)}
                >
                  <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                    {cat.charAt(0).toUpperCase() + cat.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        ) : null}

        <View style={styles.grid}>
          {filtered.map((persona) => {
            const avatar = getAvatarSource(persona.id);
            return (
              <TouchableOpacity
                key={persona.id}
                style={styles.card}
                onPress={() => setSelectedPersona(persona)}
                activeOpacity={0.8}
              >
                <View style={styles.avatarBox}>
                  {avatar ? (
                    <Image source={avatar} style={styles.avatarImg} />
                  ) : (
                    <View style={[styles.avatarFallback, { borderColor: persona.color }]}>
                      <Text style={{ color: "#fff", fontWeight: "700" }}>{persona.name.charAt(0)}</Text>
                    </View>
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.cardName}>{persona.name}</Text>
                  <Text style={[styles.cardSub, { color: persona.color }]}>{persona.sub}</Text>
                  <Text style={styles.cardDesc} numberOfLines={2}>
                    {persona.desc}
                  </Text>
                </View>

                <Ionicons name="chevron-forward" size={16} color="#666" />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      <Modal visible={Boolean(selectedPersona)} transparent animationType="slide">
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalBackdrop}
        >
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom + 18, 32) }]}>
            <View style={styles.modalHeader}>
              <View style={styles.modalAvatarBox}>
                {selectedPersona && getAvatarSource(selectedPersona.id) ? (
                  <Image
                    source={getAvatarSource(selectedPersona.id)!}
                    style={styles.modalAvatarImg}
                  />
                ) : null}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalName}>{selectedPersona?.name}</Text>
                <Text style={styles.modalSub}>{selectedPersona?.sub}</Text>
              </View>
              <TouchableOpacity onPress={() => setSelectedPersona(null)} style={styles.modalCloseBtn}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ paddingVertical: 12 }} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalBio}>{selectedPersona?.desc}</Text>

              {selectedPersona ? (
                <View style={styles.intakeContainer}>
                  <Text style={styles.intakeHeader}>TAILOR THE FIRST CONVERSATION · OPTIONAL</Text>
                  {(selectedPersona.fields || []).map((field) => (
                    <View key={field.id} style={styles.fieldBox}>
                      <Text style={styles.fieldLabel}>{field.label}</Text>
                      <TextInput
                        style={styles.fieldInput}
                        placeholder={field.placeholder || ""}
                        placeholderTextColor="#666"
                        value={intakeValues[field.id] || ""}
                        onChangeText={(txt) =>
                          setIntakeValues((prev) => ({ ...prev, [field.id]: txt }))
                        }
                      />
                    </View>
                  ))}
                  <View style={styles.fieldBox}>
                    <Text style={styles.fieldLabel}>Anything else to include?</Text>
                    <TextInput
                      style={[styles.fieldInput, styles.fieldInputMultiline]}
                      placeholder="Your goal, constraints, preferred style, or useful background…"
                      placeholderTextColor="#666"
                      value={intakeValues.additional || ""}
                      onChangeText={(txt) => setIntakeValues((prev) => ({ ...prev, additional: txt }))}
                      multiline
                      textAlignVertical="top"
                    />
                  </View>
                </View>
              ) : null}
            </ScrollView>

            <TouchableOpacity
              style={styles.startBtn}
              onPress={handleStartConversation}
              disabled={starting}
            >
              <Text style={styles.startBtnText}>
                {starting ? "Starting..." : `Begin Dialogue with ${selectedPersona?.name.split(" ")[0]} ↗`}
              </Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: THEME.colors.bg },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: THEME.colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    zIndex: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  topbarCenter: { alignItems: "center" },
  topbarTitle: { fontFamily: THEME.fonts.bold, fontSize: 16, color: "#fff" },
  topbarSub: { fontFamily: THEME.fonts.regular, fontSize: 11, color: THEME.colors.muted },
  scrollContent: { padding: 18 },
  introBox: { marginBottom: 20 },
  kicker: { fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.8, color: THEME.colors.accent, marginBottom: 8 },
  heroTitle: { fontFamily: THEME.fonts.extraBold, fontSize: 28, lineHeight: 34, color: "#fff", letterSpacing: -0.8, marginBottom: 8 },
  heroSubtitle: { fontFamily: THEME.fonts.regular, fontSize: 13.5, lineHeight: 20, color: THEME.colors.muted },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
  },
  searchInput: { flex: 1, fontFamily: THEME.fonts.regular, fontSize: 13.5, color: "#fff", padding: 0 },
  tabBar: {
    flexDirection: "row",
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: THEME.radii.sm,
    padding: 3,
    marginBottom: 18,
  },
  tabBtn: { flex: 1, paddingVertical: 8, alignItems: "center", borderRadius: 6 },
  tabBtnActive: { backgroundColor: THEME.colors.accent },
  tabText: { fontFamily: THEME.fonts.medium, fontSize: 12, color: THEME.colors.muted },
  tabTextActive: { fontFamily: THEME.fonts.bold, color: "#ffffff" },
  grid: { gap: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.md,
    padding: 14,
  },
  avatarBox: { width: 48, height: 48, borderRadius: 24, overflow: "hidden", borderWidth: 1, borderColor: THEME.colors.border },
  avatarImg: { width: "100%", height: "100%" },
  avatarFallback: { flex: 1, backgroundColor: "#222", alignItems: "center", justifyContent: "center" },
  cardName: { fontFamily: THEME.fonts.bold, fontSize: 15, color: THEME.colors.ink },
  cardSub: { fontFamily: THEME.fonts.medium, fontSize: 11.5, marginBottom: 3 },
  cardDesc: { fontFamily: THEME.fonts.regular, fontSize: 12, lineHeight: 16, color: THEME.colors.muted },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0, 0, 0, 0.8)", justifyContent: "flex-end" },
  modalCard: {
    backgroundColor: THEME.colors.bg,
    borderTopLeftRadius: THEME.radii.lg,
    borderTopRightRadius: THEME.radii.lg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    padding: 20,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 14,
  },
  modalAvatarBox: { width: 52, height: 52, borderRadius: 26, overflow: "hidden", borderWidth: 1.5, borderColor: THEME.colors.accent },
  modalAvatarImg: { width: "100%", height: "100%" },
  modalName: { fontFamily: THEME.fonts.bold, fontSize: 17, color: "#fff" },
  modalSub: { fontFamily: THEME.fonts.medium, fontSize: 12, color: THEME.colors.accent },
  modalCloseBtn: { padding: 4 },
  modalBio: { fontFamily: THEME.fonts.regular, fontSize: 14, lineHeight: 22, color: THEME.colors.ink, marginBottom: 16 },
  intakeContainer: { marginTop: 8, gap: 10 },
  intakeHeader: { fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1.3, color: THEME.colors.quiet, marginBottom: 4 },
  fieldBox: { marginBottom: 8 },
  fieldLabel: { fontFamily: THEME.fonts.semiBold, fontSize: 12, color: THEME.colors.ink, marginBottom: 5 },
  fieldInput: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: "#fff",
  },
  fieldInputMultiline: { minHeight: 78, paddingTop: 10 },
  startBtn: { backgroundColor: THEME.colors.accent, paddingVertical: 14, borderRadius: THEME.radii.sm, alignItems: "center", marginTop: 14 },
  startBtnText: { fontFamily: THEME.fonts.bold, fontSize: 14, color: "#ffffff" },
});
