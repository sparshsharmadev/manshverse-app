import React, { useState, useEffect, useMemo } from "react";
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
  Share,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import WebView from "react-native-webview";
import { supabase } from "../lib/supabase";
import AppIcon from "./AppIcon";
import BrandMark from "./BrandMark";
import StarsBackground from "./StarsBackground";
import MarkdownView from "./MarkdownView";
import ConfirmDialog from "./ConfirmDialog";
import { THEME } from "../lib/theme";
import {
  buildArtifactWebsite,
  extractArtifactFiles,
  makeArtifactHtml,
} from "../lib/artifacts";

export interface Artifact {
  id?: string;
  title: string;
  kind: "document" | "website";
  content?: string;
  files?: Record<string, string>;
  created_at?: string;
  updated_at?: string;
}

export default function ArtifactsStudio({ isTab = false }: { isTab?: boolean }) {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ content?: string; title?: string }>();
  const [user, setUser] = useState<any>(null);
  const [artifacts, setArtifacts] = useState<Artifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterKind, setFilterKind] = useState<"all" | "website" | "document">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const initialParamArtifact = useMemo<Artifact | null>(() => {
    if (!params.content) return null;
    const files = extractArtifactFiles(params.content);
    const isWebsite = Object.keys(files).length > 0;
    return {
      title: params.title || (isWebsite ? "Web Prototype" : "New Document"),
      kind: isWebsite ? "website" : "document",
      content: params.content,
      files: isWebsite ? files : undefined,
    };
  }, [params.content, params.title]);

  // Active studio
  const [studioOpen, setStudioOpen] = useState(Boolean(initialParamArtifact));
  const [activeArtifact, setActiveArtifact] = useState<Artifact | null>(initialParamArtifact);
  const [studioTab, setStudioTab] = useState<"preview" | "edit">("preview");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Artifact | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadArtifacts = async (uid?: string) => {
    try {
      let queryBuilder = supabase
        .from("artifacts")
        .select("id,title,kind,content,files,created_at,updated_at")
        .order("updated_at", { ascending: false });

      if (uid) {
        queryBuilder = queryBuilder.eq("user_id", uid);
      }

      const { data, error } = await queryBuilder;
      if (!error && data) {
        setArtifacts(data);
      }
    } catch {
      // ignore load failure
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUser(data.session.user);
        loadArtifacts(data.session.user.id);
      } else {
        setLoading(false);
      }
    });
  }, []);

  // Launched with params from chat ("Artifact" button)
  useEffect(() => {
    if (!initialParamArtifact) return;
    const timer = setTimeout(() => {
      setActiveArtifact(initialParamArtifact);
      setStudioTab("preview");
      setStudioOpen(true);
    }, 0);
    return () => clearTimeout(timer);
  }, [initialParamArtifact]);

  const filteredArtifacts = useMemo(() => {
    return artifacts.filter((art) => {
      const matchKind = filterKind === "all" || art.kind === filterKind;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        (art.title || "").toLowerCase().includes(q) ||
        (art.content || "").toLowerCase().includes(q);
      return matchKind && matchSearch;
    });
  }, [artifacts, filterKind, searchQuery]);

  const handleSave = async () => {
    if (!activeArtifact || !user?.id) return;
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const extracted = extractArtifactFiles(activeArtifact.content || "");
      const hasFiles = Object.keys(extracted).length > 0;
      const resolvedKind = hasFiles ? "website" : activeArtifact.kind;
      const resolvedFiles = hasFiles ? extracted : activeArtifact.files || {};

      const record = {
        title: activeArtifact.title?.trim() || "Untitled Artifact",
        kind: resolvedKind,
        content: activeArtifact.content || "",
        files: resolvedFiles,
        updated_at: nowIso,
      };

      if (activeArtifact.id) {
        await supabase.from("artifacts").update(record).eq("id", activeArtifact.id);
        setActiveArtifact({ ...activeArtifact, ...record });
      } else {
        const { data } = await supabase
          .from("artifacts")
          .insert({ ...record, user_id: user.id })
          .select("id")
          .single();
        if (data?.id) {
          setActiveArtifact({ ...activeArtifact, ...record, id: data.id });
        }
      }
      Alert.alert("Saved", "Artifact saved to your library.");
      loadArtifacts(user.id);
    } catch {
      Alert.alert("Error", "Could not save artifact.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (art: Artifact) => {
    if (!art.id) return;
    setDeleteTarget(art);
  };

  const confirmDeleteArtifact = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      await supabase.from("artifacts").delete().eq("id", deleteTarget.id);
      if (activeArtifact?.id === deleteTarget.id) {
        setStudioOpen(false);
        setActiveArtifact(null);
      }
      setDeleteTarget(null);
      loadArtifacts(user?.id);
    } finally {
      setDeleting(false);
    }
  };

  const getArtifactHtml = (art: Artifact) => {
    const files =
      art.files && Object.keys(art.files).length > 0
        ? art.files
        : extractArtifactFiles(art.content || "");
    if (Object.keys(files).length > 0) {
      return buildArtifactWebsite(files);
    }
    return makeArtifactHtml(art.title, art.content || "");
  };

  const handleCopyMarkdown = async () => {
    if (!activeArtifact?.content) return;
    await Clipboard.setStringAsync(activeArtifact.content);
    Alert.alert("Copied", "Markdown copied to clipboard.");
  };

  const handleCopyHtml = async () => {
    if (!activeArtifact) return;
    await Clipboard.setStringAsync(getArtifactHtml(activeArtifact));
    Alert.alert("Copied", "HTML copied to clipboard.");
  };

  const handleShare = async () => {
    if (!activeArtifact) return;
    try {
      await Share.share({
        title: activeArtifact.title || "Manshverse Artifact",
        message: `${activeArtifact.title || "Manshverse Artifact"}\n\n${activeArtifact.content || ""}`,
      });
    } catch {
      // cancelled or unsupported
    }
  };

  const activeWebsiteFiles = useMemo(() => {
    if (!activeArtifact) return {};
    if (activeArtifact.files && Object.keys(activeArtifact.files).length > 0) {
      return activeArtifact.files;
    }
    return extractArtifactFiles(activeArtifact.content || "");
  }, [activeArtifact]);

  const isWebsitePreview =
    activeArtifact?.kind === "website" || Object.keys(activeWebsiteFiles).length > 0;

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* Topbar */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        {isTab ? (
          <View style={styles.tabBrand}>
            <BrandMark size={24} />
            <Text style={styles.tabBrandText}>ARTIFACTS</Text>
          </View>
        ) : (
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={20} color={THEME.colors.ink} />
          </TouchableOpacity>
        )}

        <View style={styles.topbarCenter}>
          <Text style={styles.topbarTitle}>Artifacts Studio</Text>
          <Text style={styles.topbarSub}>Documents & Web Prototypes</Text>
        </View>

        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => {
            setActiveArtifact({
              title: "New Document",
              kind: "document",
              content: "# My Document\n\nStart writing here...",
            });
            setStudioTab("edit");
            setStudioOpen(true);
          }}
        >
          <Ionicons name="add" size={22} color="#ffffff" />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.introBox}>
          <Text style={styles.kicker}>MANSHVERSE / YOUR WORK</Text>
          <Text style={styles.heroTitle}>
            Artifacts<Text style={{ color: THEME.colors.accent }}>.</Text>
          </Text>
          <Text style={styles.heroSubtitle}>
            Websites, specs, and notes captured from your conversations—preview live, edit, and share.
          </Text>
        </View>

        {/* Search + Filter */}
        <View style={styles.searchWrapper}>
          <Ionicons name="search" size={16} color={THEME.colors.quiet} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search artifacts..."
            placeholderTextColor="#666"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery ? (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <Ionicons name="close-circle" size={16} color="#666" />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.filterBar}>
          {(
            [
              { key: "all", label: "All" },
              { key: "website", label: "Websites" },
              { key: "document", label: "Documents" },
            ] as const
          ).map((item) => {
            const active = filterKind === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[styles.filterBtn, active && styles.filterBtnActive]}
                onPress={() => setFilterKind(item.key)}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>{item.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {loading ? (
          <ActivityIndicator color={THEME.colors.accent} size="large" style={{ marginVertical: 36 }} />
        ) : filteredArtifacts.length === 0 ? (
          <View style={styles.emptyCard}>
            <AppIcon name="document" size={32} color={THEME.colors.muted} />
            <Text style={styles.emptyTitle}>No artifacts found</Text>
            <Text style={styles.emptyDesc}>
              {'Tap "Artifact" under any response in Chat, or tap + above to start a new document.'}
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {filteredArtifacts.map((art) => (
              <TouchableOpacity
                key={art.id}
                style={styles.artifactCard}
                onPress={() => {
                  setActiveArtifact(art);
                  setStudioTab("preview");
                  setStudioOpen(true);
                }}
                activeOpacity={0.82}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.kindTag}>
                    <Text style={styles.kindTagText}>
                      {art.kind === "website" ? "WEB PROTOTYPE" : "DOCUMENT"}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(art)} style={styles.trashBtn} hitSlop={8}>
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
          <View style={[styles.studioCard, { paddingBottom: Math.max(insets.bottom + 12, 20) }]}>
            <View style={styles.studioHeader}>
              <View style={{ flex: 1 }}>
                <Text style={styles.studioKicker}>
                  {isWebsitePreview ? "WEB PROTOTYPE STUDIO" : "DOCUMENT STUDIO"}
                </Text>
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

            <View style={styles.studioToolBar}>
              <View style={styles.studioTabs}>
                <TouchableOpacity
                  style={[styles.studioTab, studioTab === "preview" && styles.studioTabActive]}
                  onPress={() => setStudioTab("preview")}
                >
                  <Text style={[styles.studioTabText, studioTab === "preview" && styles.studioTabTextActive]}>
                    {isWebsitePreview ? "Live Preview" : "Preview"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.studioTab, studioTab === "edit" && styles.studioTabActive]}
                  onPress={() => setStudioTab("edit")}
                >
                  <Text style={[styles.studioTabText, studioTab === "edit" && styles.studioTabTextActive]}>
                    Edit Source
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity style={styles.shareChip} onPress={handleShare}>
                <Ionicons name="share-outline" size={15} color={THEME.colors.ink} />
                <Text style={styles.shareChipText}>Share</Text>
              </TouchableOpacity>
            </View>

            {studioTab === "edit" ? (
              <ScrollView style={styles.studioBody}>
                <TextInput
                  style={styles.studioEditor}
                  value={activeArtifact?.content || ""}
                  onChangeText={(txt) =>
                    setActiveArtifact((prev) => (prev ? { ...prev, content: txt } : null))
                  }
                  multiline
                  placeholder="Type markdown or HTML code blocks..."
                  placeholderTextColor="#666"
                />
              </ScrollView>
            ) : isWebsitePreview ? (
              <View style={styles.webPreviewBox}>
                <WebView
                  source={{ html: buildArtifactWebsite(activeWebsiteFiles) }}
                  originWhitelist={["*"]}
                  javaScriptEnabled
                  domStorageEnabled
                  style={styles.webView}
                />
              </View>
            ) : (
              <ScrollView style={styles.studioBody}>
                <View style={styles.studioPreview}>
                  <MarkdownView content={activeArtifact?.content || "Nothing to preview."} />
                </View>
              </ScrollView>
            )}

            <View style={styles.studioFooter}>
              <TouchableOpacity
                style={styles.saveArtifactBtn}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#ffffff" />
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

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Delete Artifact"
        message={`Delete "${deleteTarget?.title || "Untitled"}" from your library?`}
        confirmLabel="Delete"
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDeleteArtifact()}
      />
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
  tabBrand: { flexDirection: "row", alignItems: "center", gap: 8 },
  tabBrandText: { color: THEME.colors.muted, fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1 },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  topbarCenter: { alignItems: "center" },
  topbarTitle: { fontFamily: THEME.fonts.bold, fontSize: 15.5, color: "#fff" },
  topbarSub: { fontFamily: THEME.fonts.regular, fontSize: 11, color: THEME.colors.muted },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  scrollContent: { padding: 18, paddingBottom: 44 },
  introBox: { marginBottom: 16 },
  kicker: {
    fontFamily: THEME.fonts.mono,
    fontSize: 10,
    letterSpacing: 1.5,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  heroTitle: {
    fontFamily: THEME.fonts.extraBold,
    fontSize: 30,
    lineHeight: 34,
    color: "#fff",
    letterSpacing: -0.9,
    marginBottom: 6,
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
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    color: "#fff",
    padding: 0,
  },
  filterBar: {
    flexDirection: "row",
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.sm,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 4,
    marginBottom: 18,
  },
  filterBtn: { flex: 1, minHeight: 38, justifyContent: "center", alignItems: "center", borderRadius: 6 },
  filterBtnActive: { backgroundColor: THEME.colors.accent },
  filterText: { fontFamily: THEME.fonts.medium, fontSize: 12.5, color: THEME.colors.muted },
  filterTextActive: { fontFamily: THEME.fonts.bold, color: "#ffffff" },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.md,
    padding: 32,
    alignItems: "center",
    marginTop: 12,
  },
  emptyTitle: { fontFamily: THEME.fonts.bold, fontSize: 16, color: "#fff", marginTop: 14, marginBottom: 6 },
  emptyDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: THEME.colors.muted,
    textAlign: "center",
    lineHeight: 19,
  },
  grid: { gap: 12 },
  artifactCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.md,
    padding: 16,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  kindTag: {
    backgroundColor: THEME.colors.accentMuted,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radii.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  kindTagText: { fontFamily: THEME.fonts.bold, fontSize: 9, color: THEME.colors.accent, letterSpacing: 0.6 },
  trashBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  cardTitle: { fontFamily: THEME.fonts.bold, fontSize: 16, color: "#fff", marginBottom: 6 },
  cardSnippet: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: THEME.colors.muted,
    marginBottom: 10,
  },
  cardDate: { fontFamily: THEME.fonts.mono, fontSize: 10, color: THEME.colors.quiet },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.85)", justifyContent: "flex-end" },
  studioCard: {
    backgroundColor: THEME.colors.bg,
    borderTopLeftRadius: THEME.radii.lg,
    borderTopRightRadius: THEME.radii.lg,
    borderWidth: 1,
    borderColor: THEME.colors.border,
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
    fontFamily: THEME.fonts.mono,
    fontSize: 9.5,
    letterSpacing: 1.5,
    color: THEME.colors.accent,
    marginBottom: 4,
  },
  studioTitleInput: { fontFamily: THEME.fonts.bold, fontSize: 17, color: "#fff", paddingVertical: 2 },
  studioCloseBtn: { padding: 4 },
  studioToolBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
  },
  studioTabs: {
    flexDirection: "row",
    backgroundColor: THEME.colors.surface,
    borderRadius: THEME.radii.sm,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 2,
  },
  studioTab: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 6 },
  studioTabActive: { backgroundColor: THEME.colors.accent },
  studioTabText: { fontFamily: THEME.fonts.medium, fontSize: 12, color: THEME.colors.muted },
  studioTabTextActive: { fontFamily: THEME.fonts.bold, color: "#ffffff" },
  shareChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  shareChipText: { fontFamily: THEME.fonts.semiBold, fontSize: 12, color: THEME.colors.ink },
  studioBody: { flex: 1, marginVertical: 6 },
  webPreviewBox: {
    flex: 1,
    marginVertical: 6,
    borderRadius: THEME.radii.sm,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    overflow: "hidden",
    backgroundColor: "#fff",
  },
  webView: { flex: 1 },
  studioEditor: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    padding: 14,
    fontFamily: THEME.fonts.mono,
    fontSize: 13,
    color: "#fff",
    minHeight: 320,
    lineHeight: 20,
    textAlignVertical: "top",
  },
  studioPreview: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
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
    borderRadius: THEME.radii.sm,
    alignItems: "center",
  },
  saveArtifactBtnText: { fontFamily: THEME.fonts.bold, fontSize: 13, color: "#ffffff" },
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  exportBtnText: { fontFamily: THEME.fonts.bold, fontSize: 12, color: THEME.colors.accent },
});
