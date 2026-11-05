import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { supabase } from "../src/lib/supabase";
import { collection, addDoc } from "../src/lib/firestore";
import { getApiAuthHeaders } from "../src/lib/supabaseAuth";
import BrandMark from "../src/components/BrandMark";
import AppIcon from "../src/components/AppIcon";
import StarsBackground from "../src/components/StarsBackground";
import MarkdownView from "../src/components/MarkdownView";
import { THEME } from "../src/lib/theme";

const API_ENDPOINT = "https://www.manshverse.site/api/chat";
const BACKUP_API_ENDPOINT = "https://manshverse.vercel.app/api/chat";

export interface CouncilMember {
  id: string;
  name: string;
  icon: string;
  color: string;
  model: string;
  sub: string;
  prompt: string;
}

export const COUNCIL_MEMBERS: CouncilMember[] = [
  {
    id: "founder",
    name: "The Founder",
    icon: "star",
    color: "#4ade80",
    model: "openai/gpt-oss-120b",
    sub: "Execution, leverage, product velocity",
    prompt:
      "You are The Founder on a multi-perspective decision council. You prioritize rapid iteration, customer value, leverage, bold action, and reality over theory. Speak directly, challenge hesitation, and propose concrete next moves. Keep your answer focused in 3-4 structured points.",
  },
  {
    id: "stoic",
    name: "The Stoic",
    icon: "columns",
    color: "#67e8f9",
    model: "openai/gpt-oss-20b",
    sub: "Dichotomy of control, emotional clarity",
    prompt:
      "You are The Stoic on a multi-perspective decision council. You prioritize virtue, distinguishing what is within control versus what is not, eliminating emotional reactivity, and examining worst-case scenarios with tranquility. Keep your response grounded in 3-4 structured observations.",
  },
  {
    id: "mathematician",
    name: "The Mathematician",
    icon: "calculator",
    color: "#fbbf24",
    model: "openai/gpt-oss-120b",
    sub: "Probabilities, expected value, logic",
    prompt:
      "You are The Mathematician on a multi-perspective decision council. You evaluate problems through expected value, Bayesian updates, base rates, game theory, and logical consistency. Quantify trade-offs where possible and expose hidden assumptions. Keep your answer structured in 3-4 points.",
  },
];

export default function CouncilScreen() {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [synthLoading, setSynthLoading] = useState(false);
  const [results, setResults] = useState<{
    founder?: string;
    stoic?: string;
    mathematician?: string;
    synthesis?: string;
  } | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const callModel = async (modelId: string, systemPrompt: string, userPrompt: string) => {
    const authHeaders = await getApiAuthHeaders();
    const payload = {
      model: modelId,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      stream: false,
    };

    let response: any;
    try {
      response = await fetch(API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(payload),
      });
    } catch {
      response = await fetch(BACKUP_API_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders },
        body: JSON.stringify(payload),
      });
    }

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err?.error?.message || `Failed to get response (${response.status})`);
    }

    const data = await response.json();
    return data?.choices?.[0]?.message?.content || data?.content || "";
  };

  const handleSummonCouncil = async () => {
    if (!question.trim() || loading) return;
    setLoading(true);
    setResults(null);
    setSaved(false);

    try {
      // Run all 3 council members in parallel
      const replies = await Promise.all(
        COUNCIL_MEMBERS.map(async (m) => {
          try {
            const reply = await callModel(m.model, m.prompt, question);
            return { id: m.id, reply };
          } catch (e: any) {
            return { id: m.id, reply: `Could not generate perspective: ${e.message}` };
          }
        })
      );

      const partial: any = {};
      replies.forEach((r) => {
        partial[r.id] = r.reply;
      });

      setResults(partial);
      setLoading(false);
      setSynthLoading(true);

      // Synthesize brief
      const synthPrompt = `Synthesize a rigorous, executive Decision Brief from the following 3 expert perspectives on this dilemma:

DILEMMA:
"${question}"

THE FOUNDER:
${partial.founder}

THE STOIC:
${partial.stoic}

THE MATHEMATICIAN:
${partial.mathematician}

YOUR BRIEF STRUCTURE:
1. **Core Agreement**: What all three perspectives agree on.
2. **Key Tensions**: Where the perspectives disagree or trade-offs emerge.
3. **Recommended Path**: The synthesized optimal course of action.
4. **Immediate Next Step**: The single action to take in the next 24 hours.`;

      const synthesis = await callModel(
        "openai/gpt-oss-120b",
        "You are an elite executive synthesizer and decision strategist.",
        synthPrompt
      );

      setResults((prev) => ({ ...prev, synthesis }));
    } catch (err: any) {
      Alert.alert("Council Error", err.message || "Failed to complete deliberation.");
    } finally {
      setLoading(false);
      setSynthLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    if (!results?.synthesis) return;
    await Clipboard.setStringAsync(results.synthesis);
    Alert.alert("Copied", "Decision brief copied to clipboard.");
  };

  const handleSaveToChats = async () => {
    if (!results?.synthesis || saved || saving) return;
    setSaving(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        Alert.alert("Sign In", "Please sign in to save this brief to your chats.");
        return;
      }

      const nowIso = new Date().toISOString();
      const convRef = await addDoc(collection(supabase, "users", user.id, "conversations"), {
        title: `Council: ${question.slice(0, 36)}`,
        model: "Decision Room",
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      await addDoc(collection(supabase, "users", user.id, "conversations", convRef.id, "messages"), {
        role: "user",
        content: `[Decision Room Query]: ${question}`,
        createdAt: nowIso,
      });

      await addDoc(collection(supabase, "users", user.id, "conversations", convRef.id, "messages"), {
        role: "assistant",
        content: results.synthesis,
        modelLabel: "Decision Room",
        createdAt: new Date().toISOString(),
      });

      setSaved(true);
      Alert.alert("Saved", "Saved to your conversations.");
    } catch {
      Alert.alert("Save Failed", "Could not save conversation.");
    } finally {
      setSaving(false);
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
          <Text style={styles.topbarTitle}>Decision Room</Text>
          <Text style={styles.topbarSub}>Council of Minds</Text>
        </View>
        <BrandMark size={28} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Intro */}
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / DELIBERATION</Text>
          <Text style={styles.heroTitle}>
            Three minds.<Text style={{ color: THEME.colors.accent }}> One verdict.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Bring a hard decision, career dilemma, or philosophical tension. Three distinct models
            deliberate in parallel, followed by an actionable decision brief.
          </Text>
        </View>

        {/* Input Card */}
        <View style={styles.inputCard}>
          <TextInput
            style={styles.textInput}
            placeholder="What decision or dilemma are you weighing? (e.g. Should I pivot my business? / Should I relocate? / How to approach this critical negotiation?)"
            placeholderTextColor="#666"
            multiline
            value={question}
            onChangeText={setQuestion}
            maxLength={1000}
          />

          <TouchableOpacity
            style={[
              styles.summonBtn,
              (!question.trim() || loading || synthLoading) && styles.summonBtnDisabled,
            ]}
            disabled={!question.trim() || loading || synthLoading}
            onPress={handleSummonCouncil}
          >
            {loading || synthLoading ? (
              <View style={styles.summonBtnLoading}>
                <ActivityIndicator color="#14140f" size="small" />
                <Text style={styles.summonBtnText}>
                  {loading ? "Deliberating in parallel…" : "Synthesizing decision brief…"}
                </Text>
              </View>
            ) : (
              <Text style={styles.summonBtnText}>Deliberate Decision ↗</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Council Perspectives */}
        {results && (
          <View style={styles.resultsContainer}>
            <Text style={styles.sectionHeading}>INDIVIDUAL PERSPECTIVES</Text>

            {COUNCIL_MEMBERS.map((member) => {
              const reply = (results as any)[member.id];
              return (
                <View key={member.id} style={styles.memberCard}>
                  <View style={styles.memberHeader}>
                    <View
                      style={[
                        styles.memberIconBox,
                        {
                          backgroundColor: `${member.color}15`,
                          borderColor: `${member.color}35`,
                        },
                      ]}
                    >
                      <AppIcon name={member.icon} size={18} color={member.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.memberName, { color: member.color }]}>
                        {member.name}
                      </Text>
                      <Text style={styles.memberSub}>{member.sub}</Text>
                    </View>
                  </View>

                  <View style={styles.memberBody}>
                    {reply ? (
                      <MarkdownView content={reply} />
                    ) : (
                      <ActivityIndicator color={member.color} size="small" />
                    )}
                  </View>
                </View>
              );
            })}

            {/* Decision Synthesis Brief */}
            {synthLoading && !results.synthesis && (
              <View style={styles.synthesisLoadingCard}>
                <ActivityIndicator color={THEME.colors.accent} size="small" />
                <Text style={styles.synthesisLoadingText}>Synthesizing your decision brief…</Text>
              </View>
            )}

            {results.synthesis && (
              <View style={styles.synthesisCard}>
                <View style={styles.synthesisHeader}>
                  <AppIcon name="bolt" size={16} color="#14140f" />
                  <Text style={styles.synthesisTitle}>YOUR DECISION BRIEF</Text>
                </View>

                <View style={styles.synthesisBody}>
                  <MarkdownView content={results.synthesis} />
                </View>

                <View style={styles.synthesisActions}>
                  <TouchableOpacity style={styles.briefActionBtn} onPress={handleCopyBrief}>
                    <AppIcon name="copy" size={13} color={THEME.colors.accent} />
                    <Text style={styles.briefActionText}>Copy brief</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.briefActionBtn, saved && styles.briefActionSaved]}
                    onPress={handleSaveToChats}
                    disabled={saved || saving}
                  >
                    <AppIcon name={saved ? "check" : "save"} size={13} color={saved ? "#4ade80" : THEME.colors.accent} />
                    <Text style={[styles.briefActionText, saved && { color: "#4ade80" }]}>
                      {saved ? "Saved to chats" : saving ? "Saving…" : "Save to chats"}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.newDecisionBtn}
                    onPress={() => {
                      setResults(null);
                      setQuestion("");
                    }}
                  >
                    <Ionicons name="refresh" size={13} color={THEME.colors.muted} />
                    <Text style={styles.newDecisionText}>New dilemma</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>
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
    paddingBottom: 54,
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
  inputCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    marginBottom: 24,
  },
  textInput: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
    color: "#fff",
    minHeight: 90,
    lineHeight: 22,
    marginBottom: 14,
    textAlignVertical: "top",
  },
  summonBtn: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  summonBtnDisabled: {
    opacity: 0.5,
  },
  summonBtnLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summonBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13.5,
    color: "#14140f",
  },
  resultsContainer: {
    gap: 16,
  },
  sectionHeading: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10.5,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 4,
  },
  memberCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    overflow: "hidden",
  },
  memberHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    backgroundColor: "#110f17",
  },
  memberIconBox: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  memberName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
  },
  memberSub: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: THEME.colors.muted,
    marginTop: 1,
  },
  memberBody: {
    padding: 16,
  },
  synthesisLoadingCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "rgba(216, 240, 90, 0.05)",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  synthesisLoadingText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.accent,
  },
  synthesisCard: {
    backgroundColor: "#131210",
    borderColor: THEME.colors.accent,
    borderWidth: 1.5,
    borderRadius: 14,
    overflow: "hidden",
  },
  synthesisHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.accent,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  synthesisTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11.5,
    letterSpacing: 1,
    color: "#14140f",
  },
  synthesisBody: {
    padding: 18,
  },
  synthesisActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
    backgroundColor: "#0d0c0a",
    flexWrap: "wrap",
  },
  briefActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#1a1914",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  briefActionSaved: {
    borderColor: "rgba(74, 222, 128, 0.4)",
  },
  briefActionText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11.5,
    color: THEME.colors.accent,
  },
  newDecisionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginLeft: "auto",
  },
  newDecisionText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11.5,
    color: THEME.colors.muted,
  },
});
