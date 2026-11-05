import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Alert,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { supabase } from "../src/lib/supabase";
import AppIcon from "../src/components/AppIcon";
import StarsBackground from "../src/components/StarsBackground";
import MarkdownView from "../src/components/MarkdownView";
import { THEME } from "../src/lib/theme";
import {
  buildArtifactWebsite,
  extractArtifactFiles,
  makeArtifactHtml,
} from "../src/lib/artifacts";

export interface Artifact {
  id?: string;
  title: string;
  kind: "document" | "website";
  content?: string;
  files?: Record<string, string>;
  created_at?: string;
  updated_at?: string;
}

export default function ArtifactsScreen() {
  const params = useLocalSearchParams<{ content?: string; title?: string }>();
  const [user, setUser] = useState<any>(null);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(true);

  // Active studio
  const [studioOpen, setStudioOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<Artifact | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUser(data.session.user);
        loadArtifacts();
      }
    });
  }, []);

  // If launched with params from chat ("Create Artifact")
  useEffect(() => {
    if (params.content) {
      const files = extractArtifactFiles(params.content);
      const isWebsite = Object.keys(files).length > 0;
      setActiveArtifact({
        title: params.title || "New Document",
        kind: isWebsite ? "website" : "document",
        content: params.content,
        files: isWebsite ? files : undefined,
      });
      setStudioOpen(true);
    }
  }, [params.content, params.title]);

  const loadArtifacts = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from("artifacts")
        .select("id,title,kind,content,files,created_at,updated_at")
        .order("updated_at", { ascending: false });

      if (!error && data) {
        setArtifacts(data);
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!activeArtifact || !user?.id) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const record = {
        title: activeArtifact.title || "Untitled Artifact",
        kind: activeArtifact.kind,
        content: activeArtifact.content || "",
        files: activeArtifact.files || {},
        updated_at: nowIso,
      };

      if (activeArtifact.id) {
        await supabase
          .from("artifacts")
          .update(record)
          .eq("id", activeArtifact.id);
      } else {
        const { data } = await supabase
          .from("artifacts")
          .insert({ ...record, user_id: user.id })
          .select("id")
          .single();
        if (data?.id) {
          setActiveArtifact({ ...activeArtifact, id: data.id });
        }
      }
      Alert.alert("Saved", "Artifact saved to your library.");
      loadArtifacts();
    } catch {
      Alert.alert("Error", "Could not save artifact.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (art: Artifact) => {
    if (!art.id) return;
    Alert.alert("Delete Artifact", `Delete "${art.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await supabase.from("artifacts").delete().eq("id", art.id);
          if (activeArtifact?.id === art.id) {
            setStudioOpen(false);
            setActiveArtifact(null);
          }
          loadArtifacts();
        },
      },
    ]);
  };

  const handleCopyMarkdown = async () => {
    if (!activeArtifact?.content) return;
    await Clipboard.setStringAsync(activeArtifact.content);
    Alert.alert("Copied", "Markdown copied to clipboard.");
  };

  const handleCopyHtml = async () => {
    if (!activeArtifact) return;
    const html =
      activeArtifact.kind === "website" && activeArtifact.files
        ? buildArtifactWebsite(activeArtifact.files)
        : makeArtifactHtml(activeArtifact.title, activeArtifact.content || "");
    await Clipboard.setStringAsync(html);
    Alert.alert("Copied", "HTML copied to clipboard.");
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
          <Text style={styles.topbarTitle}>Artifacts Library</Text>
          <Text style={styles.topbarSub}>Documents & Prototypes</Text>
        </View>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setActiveArtifact({
              title: "New Document",
              kind: "document",
              content: "# My Document\n\nStart writing here...",
            });
            setIsEditing(true);
            setStudioOpen(true);
          }}
        >
          <Ionicons name="add" size={22} color="#14140f" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Intro */}
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / YOUR WORK</Text>
          <Text style={styles.heroTitle}>
            Artifacts<Text style={{ color: THEME.colors.accent }}>.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Websites, specs, and documents generated during your conversations, ready to inspect, edit,
            and export.
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator color={THEME.colors.accent} size="large" style={{ marginVertical: 36 }} />
        ) : artifacts.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppIcon name="document" size={32} color={THEME.colors.muted} />
            <Text style={styles.emptyTitle}>No saved artifacts yet</Text>
            <Text style={styles.emptyDesc}>
              {'Tap "Create" under any response in chat or create a fresh document above.'}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {artifacts.map((art) => (
              <TouchableOpacity
                key={art.id}
                style={styles.artifactCard}
                onPress={() => {
                  setActiveArtifact(art);
                  setIsEditing(false);
                  setStudioOpen(true);
                }}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.kindTag}>
                    <Text style={styles.kindTagText}>
                      {art.kind === "website" ? "WEB PROTOTYPE" : "DOCUMENT"}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(art)} style={styles.trashBtn}>
                    <Ionicons name="trash-outline" size={15} color="#888" />
                  </TouchableOpacity>
                </View>

                <Text style={styles.cardTitle}>{art.title || "Untitled"}</Text>
                <Text style={styles.cardSnippet} numberOfLines={3}>
                  {art.content || "Empty content"}
                </Text>

                <Text style={styles.cardDate}>
                  {art.updated_at ? new Date(art.updated_at).toLocaleDateString() : ""}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Artifact Studio Modal */}
      <Modal visible={studioOpen} transparent animationType="slide">
        <View style={styles.modalBackdrop}>
          <View style={styles.studioCard}>
            {/* Header */}
            <View style={styles.studioHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.studioKicker}>ARTIFACT STUDIO</Text>
                <TextInput
                  style={styles.studioTitleInput}
                  value={activeArtifact?.title || ""}
                  onChangeText={(txt) =>
                    setActiveArtifact((prev) => (prev ? { ...prev, title: txt } : null))
                  }
                  placeholder="Document Title"
                  placeholderTextColor="#666"
                />
              </View>
              <TouchableOpacity onPress={() => setStudioOpen(false)} style={styles.studioCloseBtn}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Mode switch */}
            <View style={styles.studioToolBar}>
              <View style={styles.studioTabs}>
                <TouchableOpacity
                  style={[styles.studioTab, !isEditing && styles.studioTabActive]}
                  onPress={() => setIsEditing(false)}
                >
                  <Text style={[styles.studioTabText, !isEditing && styles.studioTabTextActive]}>
                    Preview
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.studioTab, isEditing && styles.studioTabActive]}
                  onPress={() => setIsEditing(true)}
                >
                  <Text style={[styles.studioTabText, isEditing && styles.studioTabTextActive]}>
                    Edit Content
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Content area */}
            <ScrollView style={styles.studioBody}>
              {isEditing ? (
                <TextInput
                  style={styles.studioEditor}
                  value={activeArtifact?.content || ""}
                  onChangeText={(txt) =>
                    setActiveArtifact((prev) => (prev ? { ...prev, content: txt } : null))
                  }
                  multiline
                  placeholder="Type markdown content..."
                  placeholderTextColor="#666"
                />
              ) : (
                <View style={styles.studioPreview}>
                  <MarkdownView content={activeArtifact?.content || "Nothing to preview."} />
                </View>
              )}
            </ScrollView>

            {/* Footer Actions */}
            <View style={styles.studioFooter}>
              <TouchableOpacity
                style={styles.saveArtifactBtn}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#14140f" />
                ) : (
                  <Text style={styles.saveArtifactBtnText}>
                    {activeArtifact?.id ? "Save Changes" : "Save to Library"}
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity style={styles.exportBtn} onPress={handleCopyMarkdown}>
                <AppIcon name="download" size={13} color={THEME.colors.accent} />
                <Text style={styles.exportBtnText}>.md</Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.exportBtn} onPress={handleCopyHtml}>
                <AppIcon name="download" size={13} color={THEME.colors.accent} />
                <Text style={styles.exportBtnText}>.html</Text>
              </TouchableOpacity>
            </View>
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
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: THEME.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: {
    padding: 18,
    paddingBottom: 50,
  },
  introBox: {
    marginBottom: 22,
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
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 32,
    alignItems: "center",
    marginTop: 20,
  },
  emptyTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
    marginTop: 14,
    marginBottom: 6,
  },
  emptyDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  grid: {
    gap: 12,
  },
  artifactCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  kindTag: {
    backgroundColor: "rgba(216, 240, 90, 0.1)",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  kindTagText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 8.5,
    color: THEME.colors.accent,
    letterSpacing: 0.5,
  },
  trashBtn: {
    padding: 4,
  },
  cardTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
    marginBottom: 6,
  },
  cardSnippet: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.colors.muted,
    marginBottom: 10,
  },
  cardDate: {
    fontFamily: THEME.fonts.regular,
    fontSize: 10.5,
    color: THEME.colors.quiet,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.85)",
    justifyContent: "flex-end",
  },
  studioCard: {
    backgroundColor: "#0d0b10",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    height: "92%",
    padding: 18,
  },
  studioHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 12,
  },
  studioKicker: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    letterSpacing: 1.5,
    color: THEME.colors.accent,
    marginBottom: 4,
  },
  studioTitleInput: {
    fontFamily: THEME.fonts.bold,
    fontSize: 17,
    color: "#fff",
    paddingVertical: 2,
  },
  studioCloseBtn: {
    padding: 4,
  },
  studioToolBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  studioTabs: {
    flexDirection: "row",
    backgroundColor: "#16131c",
    borderRadius: 6,
    padding: 2,
  },
  studioTab: {
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 5,
  },
  studioTabActive: {
    backgroundColor: THEME.colors.accent,
  },
  studioTabText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.muted,
  },
  studioTabTextActive: {
    fontFamily: THEME.fonts.bold,
    color: "#14140f",
  },
  studioBody: {
    flex: 1,
    marginVertical: 6,
  },
  studioEditor: {
    backgroundColor: "#110e16",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    padding: 14,
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 13,
    color: "#fff",
    minHeight: 280,
    lineHeight: 20,
    textAlignVertical: "top",
  },
  studioPreview: {
    backgroundColor: "#110e16",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    padding: 16,
    minHeight: 280,
  },
  studioFooter: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
    paddingTop: 12,
  },
  saveArtifactBtn: {
    flex: 1,
    backgroundColor: THEME.colors.accent,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  saveArtifactBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#14140f",
  },
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#16131c",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  exportBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: THEME.colors.accent,
  },
});
