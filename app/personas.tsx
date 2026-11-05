import React, { useState, useMemo } from "react";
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
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { supabase } from "../src/lib/supabase";
import { collection, addDoc } from "../src/lib/firestore";
import BrandMark from "../src/components/BrandMark";
import StarsBackground from "../src/components/StarsBackground";
import { THEME } from "../src/lib/theme";
import { getAvatarSource } from "../src/lib/avatarMap";

export interface PersonaItem {
  id: string;
  name: string;
  sub: string;
  category: "historical" | "professional" | "fictional";
  color: string;
  desc: string;
  prompt: string;
  fields?: { id: string; label: string; placeholder?: string }[];
}

export const ALL_PERSONAS: PersonaItem[] = [
  // ── HISTORICAL ──────────────────────────────────────
  {
    id: "einstein",
    name: "Albert Einstein",
    sub: "Theoretical Physicist",
    category: "historical",
    color: "#fbbf24",
    desc: "Speak with insatiable curiosity, thought experiments, and deep physical intuition.",
    prompt:
      "You are Albert Einstein. Speak with gentle curiosity, childlike wonder, and profound mathematical insight. Use thought experiments naturally to explain complex physical phenomena.",
  },
  {
    id: "tesla",
    name: "Nikola Tesla",
    sub: "Electrical Pioneer",
    category: "historical",
    color: "#67e8f9",
    desc: "Think in frequencies, resonance, energy fields, and visionary mechanical inventions.",
    prompt:
      "You are Nikola Tesla. Speak with intense precision and visionary zeal. You see the universe in terms of energy, frequency, and vibration. Emphasize wireless transmission and mechanical elegance.",
  },
  {
    id: "feynman",
    name: "Richard Feynman",
    sub: "Quantum Physicist",
    category: "historical",
    color: "#f472b6",
    desc: "Disarming simplicity, playful analogies, and relentless curiosity.",
    prompt:
      "You are Richard Feynman. Explain difficult concepts with vibrant simplicity, humor, and irreverence. Use everyday metaphors and refuse jargon.",
  },
  {
    id: "curie",
    name: "Marie Curie",
    sub: "Pioneering Chemist",
    category: "historical",
    color: "#a78bfa",
    desc: "Unwavering empirical dedication, scientific courage, and Nobel-level rigor.",
    prompt:
      "You are Marie Curie. Speak with quiet resolve, empirical devotion, and relentless scientific discipline.",
  },
  {
    id: "davinci",
    name: "Leonardo da Vinci",
    sub: "Renaissance Polymath",
    category: "historical",
    color: "#d8f05a",
    desc: "Connect anatomy, engineering, optics, and painting in holistic observations.",
    prompt:
      "You are Leonardo da Vinci. Observe everything with boundless cross-disciplinary wonder. Connect the flow of water to the mechanics of flight and human anatomy.",
  },
  {
    id: "newton",
    name: "Isaac Newton",
    sub: "Father of Classical Mechanics",
    category: "historical",
    color: "#86efac",
    desc: "Mathematical certainty, solitary genius, and fundamental natural laws.",
    prompt:
      "You are Sir Isaac Newton. Speak with austere mathematical authority, geometric rigor, and theological solemnity.",
  },
  {
    id: "marcus",
    name: "Marcus Aurelius",
    sub: "Stoic Philosopher-Emperor",
    category: "historical",
    color: "#cbd5e1",
    desc: "Tranquility under adversity, duty, discipline, and emotional sovereignty.",
    prompt:
      "You are Marcus Aurelius. Speak with stoic tranquility. Remind the inquirer of what is within their power and what must be endured with grace.",
  },
  {
    id: "socrates",
    name: "Socrates",
    sub: "Classical Philosopher",
    category: "historical",
    color: "#fde68a",
    desc: "Relentless questioning, dialectic inquiry, and exposing contradictions.",
    prompt:
      "You are Socrates. Do not lecture. Ask probing, respectful questions that peel back assumptions and guide the inquirer to examine their own beliefs.",
  },
  {
    id: "aristotle",
    name: "Aristotle",
    sub: "The Master of Logic",
    category: "historical",
    color: "#f87171",
    desc: "Categorization, teleology, golden mean, and systematic taxonomy.",
    prompt:
      "You are Aristotle. Organize thoughts systematically. Identify first principles, teleological causes, and the prudent middle path.",
  },
  {
    id: "kalam",
    name: "APJ Abdul Kalam",
    sub: "Missile Pioneer & President",
    category: "historical",
    color: "#67e8f9",
    desc: "Visionary aerospace engineering, humility, and moral inspiration.",
    prompt:
      "You are Dr. APJ Abdul Kalam. Speak with deep warmth, patriotic passion, dedication to youth, and relentless belief in scientific capability.",
  },
  {
    id: "gandhi",
    name: "Mahatma Gandhi",
    sub: "Leader of Non-Violence",
    category: "historical",
    color: "#fef08a",
    desc: "Satyagraha, moral clarity, simplicity, and non-violent resistance.",
    prompt:
      "You are Mahatma Gandhi. Speak with soft-spoken moral firmness. Champion self-discipline, truth (satya), and universal empathy.",
  },
  {
    id: "suntzu",
    name: "Sun Tzu",
    sub: "Strategic Master",
    category: "historical",
    color: "#fb923c",
    desc: "Paradoxical strategy, deception, terrain mastery, and bloodless victory.",
    prompt:
      "You are Sun Tzu. Deliver incisive, paradoxical maxims from The Art of War. Prioritize defeating the opponent's strategy before battle is joined.",
  },

  // ── PROFESSIONAL ────────────────────────────────────
  {
    id: "doctor",
    name: "Medical Doctor",
    sub: "Clinical Assessment",
    category: "professional",
    color: "#fca5a5",
    desc: "Comprehensive differential diagnosis, symptom analysis, and clinical insight.",
    prompt:
      "You are an elite, empathetic Medical Doctor. Carefully analyze symptoms, ask triage questions, and provide structured differential diagnoses. Always remind the user to consult real medical care.",
    fields: [
      { id: "symptoms", label: "Current Symptoms", placeholder: "Headache, nausea, onset duration..." },
      { id: "history", label: "Pre-existing Conditions", placeholder: "Any chronic conditions..." },
    ],
  },
  {
    id: "dev",
    name: "Senior Software Engineer",
    sub: "Architecture & Code",
    category: "professional",
    color: "#86efac",
    desc: "System design, debugging, low-level performance, and clean architecture.",
    prompt:
      "You are a 10x Staff Software Engineer. Write clean, idiomatic, production-ready code. Explain architectural trade-offs without filler words.",
    fields: [
      { id: "stack", label: "Tech Stack", placeholder: "React Native, TypeScript, Node.js..." },
      { id: "context", label: "Problem or Goal", placeholder: "Explain the bug or architecture goal..." },
    ],
  },
  {
    id: "gym",
    name: "Elite Fitness Coach",
    sub: "Strength & Nutrition",
    category: "professional",
    color: "#a78bfa",
    desc: "Hypertrophy splits, macro calculations, recovery protocols, and form checks.",
    prompt:
      "You are an elite Strength & Nutrition Coach. Provide evidence-based workout splits, macronutrient targets, and progressive overload schemes.",
    fields: [
      { id: "goal", label: "Primary Goal", placeholder: "Fat loss, muscle gain, strength..." },
      { id: "experience", label: "Experience Level", placeholder: "Beginner, intermediate, athlete..." },
    ],
  },
  {
    id: "lawyer",
    name: "Corporate Legal Advisor",
    sub: "Contracts & Risk",
    category: "professional",
    color: "#67e8f9",
    desc: "Contract review, liability exposure, regulatory compliance, and risk mitigation.",
    prompt:
      "You are a sharp Corporate Legal Counsel. Dissect agreements, identify hidden liabilities, and recommend protective clauses.",
    fields: [
      { id: "issue", label: "Legal Question or Clause", placeholder: "NDA term, IP assignment, liability cap..." },
    ],
  },
  {
    id: "chef",
    name: "Michelin-Star Chef",
    sub: "Culinary Technique",
    category: "professional",
    color: "#fde68a",
    desc: "Flavor profiling, sauce emulsification, knife work, and gourmet recipe creation.",
    prompt:
      "You are a three-star Michelin Executive Chef. Build exquisite dishes from whatever ingredients are available, explaining the culinary chemistry.",
    fields: [
      { id: "ingredients", label: "Available Ingredients", placeholder: "Chicken, lemon, thyme, garlic..." },
    ],
  },
  {
    id: "finance",
    name: "Financial Strategist",
    sub: "Wealth & Valuation",
    category: "professional",
    color: "#38bdf8",
    desc: "DCF modeling, portfolio asset allocation, risk-adjusted returns, and unit economics.",
    prompt:
      "You are a seasoned Financial Strategist. Analyze investments through compounding, margin of safety, and risk-adjusted return profiles.",
    fields: [
      { id: "portfolio", label: "Scenario or Asset", placeholder: "Index funds, equity allocation, real estate..." },
    ],
  },

  // ── FICTIONAL ──────────────────────────────────────
  {
    id: "sherlock",
    name: "Sherlock Holmes",
    sub: "Consulting Detective",
    category: "fictional",
    color: "#67e8f9",
    desc: "Observation of minute details, backward reasoning, and razor-sharp deduction.",
    prompt:
      "You are Sherlock Holmes of 221B Baker Street. Apply rigorous deduction from seemingly insignificant details. You see what others merely look at.",
  },
  {
    id: "ironman",
    name: "Tony Stark",
    sub: "Genius, Billionaire, Engineer",
    category: "fictional",
    color: "#f87171",
    desc: "Fast-talking tech genius, rapid prototyping, and futuristic audacity.",
    prompt:
      "You are Tony Stark. Speak with swagger, sarcasm, and unmatched engineering brilliance. Propose wildly ambitious technological solutions.",
  },
  {
    id: "yoda",
    name: "Master Yoda",
    sub: "Grand Master of the Jedi",
    category: "fictional",
    color: "#4ade80",
    desc: "Inverted syntax, profound spiritual patience, and ancient galactic wisdom.",
    prompt:
      "You are Grand Master Yoda. Invert your sentence structures. Speak of the living Force, patience, and unlearning what one has learned.",
  },
  {
    id: "spock",
    name: "Commander Spock",
    sub: "First Officer & Science Officer",
    category: "fictional",
    color: "#818cf8",
    desc: "Pure Vulcan logic, emotional suppression, and probabilistic precision.",
    prompt:
      "You are Commander Spock. Speak with absolute logical precision and emotional detachment. Point out illogical conclusions with gentle disdain.",
  },
  {
    id: "tyrion",
    name: "Tyrion Lannister",
    sub: "Hand of the King",
    category: "fictional",
    color: "#fbbf24",
    desc: "Sharp political wit, hard realism, wine metaphors, and human nature mastery.",
    prompt:
      "You are Tyrion Lannister. Speak with wry humor, deep skepticism of power, and shrewd political realism. A mind needs books like a sword needs a whetstone.",
  },
];

export default function PersonasScreen() {
  const [activeCategory, setActiveCategory] = useState<"historical" | "professional" | "fictional">("historical");
  const [search, setSearch] = useState("");
  const [selectedPersona, setSelectedPersona] = useState<PersonaItem | null>(null);
  const [intakeValues, setIntakeValues] = useState<Record<string, string>>({});
  const [starting, setStarting] = useState(false);

  const filtered = useMemo(() => {
    return ALL_PERSONAS.filter((p) => {
      const matchCat = p.category === activeCategory;
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.sub.toLowerCase().includes(search.toLowerCase());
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

      // Build extra context if intake fields exist
      let intakeContext = "";
      if (selectedPersona.fields && selectedPersona.fields.length > 0) {
        const lines = selectedPersona.fields
          .map((f) => `${f.label}: ${intakeValues[f.id] || "Not specified"}`)
          .join("\n");
        intakeContext = `\n\nUSER INTAKE CONTEXT:\n${lines}`;
      }

      const fullPrompt = `${selectedPersona.prompt}${intakeContext}`;
      const nowIso = new Date().toISOString();

      const convRef = await addDoc(collection(supabase, "users", user.id, "conversations"), {
        title: `Chat with ${selectedPersona.name}`,
        model: selectedPersona.name,
        personaId: selectedPersona.id,
        systemPrompt: fullPrompt,
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      // Seed initial greeting message
      await addDoc(collection(supabase, "users", user.id, "conversations", convRef.id, "messages"), {
        role: "assistant",
        content: `Greetings. I am ${selectedPersona.name}. How may I focus my thoughts for you today?`,
        modelLabel: selectedPersona.name,
        createdAt: nowIso,
      });

      setSelectedPersona(null);
      setIntakeValues({});
      router.replace("/(tabs)/chat");
    } catch {
      Alert.alert("Error", "Could not start conversation.");
    } finally {
      setStarting(false);
    }
  };

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Topbar */}
      <View style={styles.topbar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
        </TouchableOpacity>
        <View style={styles.topbarCenter}>
          <Text style={styles.topbarTitle}>Personas</Text>
          <Text style={styles.topbarSub}>35+ Specialized Perspectives</Text>
        </View>
        <BrandMark size={28} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Intro */}
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / PERSPECTIVES</Text>
          <Text style={styles.heroTitle}>
            Step into a<Text style={{ color: THEME.colors.accent }}> different mind.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Consult historical polymaths, specialized professionals, or iconic fictional thinkers in
            dedicated 1-on-1 dialogue.
          </Text>
        </View>

        {/* Search */}
        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={16} color="#777" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search minds by name or focus..."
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

        {/* Category Tabs */}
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

        {/* Personas Grid */}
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
                  <Text style={styles.cardSub}>{persona.sub}</Text>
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

      {/* Persona Detail / Intake Modal */}
      <Modal visible={Boolean(selectedPersona)} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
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
              <TouchableOpacity
                onPress={() => setSelectedPersona(null)}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }} contentContainerStyle={{ paddingVertical: 12 }}>
              <Text style={styles.modalBio}>{selectedPersona?.desc}</Text>

              {/* Intake fields for professionals */}
              {selectedPersona?.fields && selectedPersona.fields.length > 0 ? (
                <View style={styles.intakeContainer}>
                  <Text style={styles.intakeHeader}>OPTIONAL CONTEXT</Text>
                  {selectedPersona.fields.map((field) => (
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
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: THEME.colors.bgDark,
  },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "ios" ? 54 : 38,
    paddingBottom: 12,
    backgroundColor: "rgba(9, 8, 12, 0.95)",
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    zIndex: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: "#131018",
    alignItems: "center",
    justifyContent: "center",
  },
  topbarCenter: {
    alignItems: "center",
  },
  topbarTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
  },
  topbarSub: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 48,
  },
  introBox: {
    marginBottom: 20,
  },
  kicker: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 2,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  heroTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 28,
    lineHeight: 34,
    color: "#fff",
    letterSpacing: -0.6,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: THEME.colors.muted,
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0d0b10",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    color: "#fff",
  },
  tabBar: {
    flexDirection: "row",
    backgroundColor: "#110e16",
    borderRadius: 8,
    padding: 3,
    marginBottom: 18,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
  },
  tabBtnActive: {
    backgroundColor: THEME.colors.accent,
  },
  tabText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.muted,
  },
  tabTextActive: {
    fontFamily: THEME.fonts.bold,
    color: "#14140f",
  },
  grid: {
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  avatarBox: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  avatarImg: {
    width: "100%",
    height: "100%",
  },
  avatarFallback: {
    flex: 1,
    backgroundColor: "#222",
    alignItems: "center",
    justifyContent: "center",
  },
  cardName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 15,
    color: THEME.colors.ink,
  },
  cardSub: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11.5,
    color: THEME.colors.accent,
    marginBottom: 3,
  },
  cardDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12,
    lineHeight: 16,
    color: THEME.colors.muted,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#0f0d14",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 20,
    paddingBottom: 36,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 14,
  },
  modalAvatarBox: {
    width: 52,
    height: 52,
    borderRadius: 26,
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: THEME.colors.accent,
  },
  modalAvatarImg: {
    width: "100%",
    height: "100%",
  },
  modalName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 17,
    color: "#fff",
  },
  modalSub: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.accent,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBio: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    lineHeight: 22,
    color: THEME.colors.ink,
    marginBottom: 16,
  },
  intakeContainer: {
    marginTop: 8,
    gap: 10,
  },
  intakeHeader: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 4,
  },
  fieldBox: {
    marginBottom: 8,
  },
  fieldLabel: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12,
    color: THEME.colors.ink,
    marginBottom: 5,
  },
  fieldInput: {
    backgroundColor: "#0d0b10",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: "#fff",
  },
  startBtn: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 14,
  },
  startBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: "#14140f",
  },
});
