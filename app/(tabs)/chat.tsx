import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Alert,
  Image,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import { supabase } from "../../src/lib/supabase";
import {
  collection,
  addDoc,
  query,
  orderBy,
  deleteDoc,
  doc,
  updateDoc,
  onSnapshot,
} from "../../src/lib/firestore";
import { getPlanSnapshot, getUsageDayKey } from "../../src/lib/account";
import { getApiAuthHeaders } from "../../src/lib/supabaseAuth";
import BrandMark from "../../src/components/BrandMark";
import AppIcon from "../../src/components/AppIcon";
import StarsBackground from "../../src/components/StarsBackground";
import MarkdownView, { parseThinking, parseArtifactQuestions } from "../../src/components/MarkdownView";
import { THEME } from "../../src/lib/theme";

const API_ENDPOINT = "https://www.manshverse.site/api/chat";
const BACKUP_API_ENDPOINT = "https://manshverse.vercel.app/api/chat";

export interface Model {
  id: string;
  label: string;
  desc: string;
  vision?: boolean;
  usageKey?: string;
}

export const MODELS: Model[] = [
  { id: "mansh/auto", label: "Mansh Mode", desc: "Routes each request to the right Groq model", vision: true, usageKey: "openai/gpt-oss-20b" },
  { id: "openai/gpt-oss-20b", label: "GPT OSS 20B", desc: "Fast, efficient reasoning and general chat via Groq", vision: false },
  { id: "openai/gpt-oss-120b", label: "GPT OSS 120B", desc: "More capable reasoning and general chat via Groq", vision: false },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B", desc: "Reasoning, coding, and multimodal chat via Groq", vision: true },
];

export const SLASH_COMMANDS = [
  { name: "explain", description: "A clear explanation with an example", build: (s: string) => `Explain ${s || "the topic"} in plain language, step by step with a concrete example.` },
  { name: "summarize", description: "The key points, without the fluff", build: (s: string) => `Summarize ${s || "our conversation so far"}. Lead with the main point, then list essential details.` },
  { name: "code", description: "Build a solution and explain the choices", build: (s: string) => `Help me implement ${s || "the code or feature"}. Provide a complete working solution and explain key choices.` },
  { name: "debug", description: "Trace a bug to its root cause", build: (s: string) => `Debug ${s || "the issue described"}. Identify root cause and provide smallest reliable fix.` },
  { name: "brainstorm", description: "Fresh ideas, grouped and ranked", build: (s: string) => `Brainstorm 10 distinct ideas for ${s || "the topic"}. Group them and recommend top 3.` },
  { name: "plan", description: "A practical sequence of next steps", build: (s: string) => `Create a practical step-by-step plan for ${s || "the goal"} with estimated effort and dependencies.` },
  { name: "compare", description: "A side-by-side comparison with trade-offs", build: (s: string) => `Compare options for ${s || "the topic"} in a concise table with trade-offs.` },
  { name: "review", description: "Specific critique and prioritized fixes", build: (s: string) => `Review ${s || "the work"} carefully. Point out what works and highest-impact fixes.` },
];

export interface Message {
  id?: string;
  role: "user" | "assistant" | "system" | "routing";
  content: string;
  modelLabel?: string;
  modelId?: string;
  createdAt?: string;
  streaming?: boolean;
  failed?: boolean;
  rating?: "up" | "down";
  images?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  createdAt?: string;
  pinned?: boolean;
}

const SHADOW_SYSTEM = `\n\n[SHADOW MODE ACTIVE: You are The Contrarian. Rigorously scrutinize assumptions, expose hidden flaws, identify logical fallacies, and provide counter-arguments. End with one pointed question highlighting the weakest link.]`;

export default function ChatScreen() {
  const [user, setUser] = useState<any>(null);
  const [dbUser, setDbUser] = useState<any>(null);
  const [usageToday, setUsageToday] = useState<any>({});
  const [memories, setMemories] = useState<any[]>([]);

  // Active chat state
  const [activeConv, setActiveConv] = useState<Conversation | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [selectedModel, setSelectedModel] = useState<Model>(MODELS[0]);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  // Feature toggles
  const [shadowMode, setShadowMode] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(true);

  // Modals & Drawers
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [editingConv, setEditingConv] = useState<Conversation | null>(null);

  const flatListRef = useRef<FlatList>(null);

  // User session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session?.user) {
        setUser(data.session.user);
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    return () => authSub.subscription.unsubscribe();
  }, []);

  // Listen to user profile & plan limits
  useEffect(() => {
    if (!user?.id) return;

    const unsubUser = onSnapshot(doc(supabase, "users", user.id), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setDbUser(data);
        if (Array.isArray(data.memories)) {
          setMemories(data.memories);
        }
      }
    });

    const todayKey = getUsageDayKey();
    const unsubUsage = onSnapshot(doc(supabase, "users", user.id, "usage", todayKey), (snap) => {
      if (snap.exists()) {
        setUsageToday(snap.data());
      }
    });

    return () => {
      unsubUser();
      unsubUsage();
    };
  }, [user?.id]);

  // Load conversations
  useEffect(() => {
    if (!user?.id) return;
    const q = query(collection(supabase, "users", user.id, "conversations"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      const convs = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as Conversation));
      convs.sort((a: Conversation, b: Conversation) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
      setConversations(convs);
    });
    return unsub;
  }, [user?.id]);

  // Load messages for active conversation
  useEffect(() => {
    if (!user?.id || !activeConv?.id) {
      setMessages([]);
      return;
    }
    const q = query(
      collection(supabase, "users", user.id, "conversations", activeConv.id, "messages"),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(q, (snap) => {
      const msgs = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);
    });
    return unsub;
  }, [user?.id, activeConv?.id]);

  // Quota & plan check
  const planInfo = useMemo(() => getPlanSnapshot(dbUser || {}), [dbUser]);
  const isCreator = user?.app_metadata?.role === "admin";
  const userPlan = isCreator ? "creator" : planInfo.plan;

  // New Chat
  const startNewChat = () => {
    setActiveConv(null);
    setMessages([]);
    setInput("");
    setSelectedImage(null);
    setSidebarOpen(false);
  };

  // Pick Image
  const pickImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      quality: 0.7,
      base64: true,
    });
    if (!res.canceled && res.assets[0].base64) {
      setSelectedImage(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  // Call AI API
  const sendChatMessage = async (overridePrompt?: string, retryModelId?: string) => {
    const textToSend = overridePrompt !== undefined ? overridePrompt : input;
    if (!textToSend.trim() && !selectedImage) return;
    if (!user?.id) {
      Alert.alert("Sign In", "Please sign in to send messages.");
      return;
    }

    const modelToUse = retryModelId
      ? MODELS.find((m) => m.id === retryModelId) || selectedModel
      : selectedModel;

    const authHeaders = await getApiAuthHeaders();

    let activeConvId = activeConv?.id;
    const nowIso = new Date().toISOString();

    // Create new conversation if needed
    if (!activeConvId) {
      try {
        const titleText = textToSend.trim().slice(0, 40) || "Image Thought";
        const newConvRef = await addDoc(collection(supabase, "users", user.id, "conversations"), {
          title: titleText,
          model: modelToUse.label,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        activeConvId = newConvRef.id || "";
        if (!activeConvId) throw new Error("Missing ID");
        setActiveConv({
          id: activeConvId,
          title: titleText,
          model: modelToUse.label,
        });
      } catch {
        Alert.alert("Error", "Could not start new conversation.");
        return;
      }
    }

    if (!activeConvId) return;
    const convId: string = activeConvId;

    // Build payload messages
    const userMsgContent = selectedImage
      ? [
          { type: "text", text: textToSend.trim() },
          { type: "image_url", image_url: { url: selectedImage } },
        ]
      : textToSend.trim();

    // Optimistic UI updates
    const userMsg: Message = {
      role: "user",
      content: textToSend.trim(),
      createdAt: nowIso,
      images: selectedImage ? [selectedImage] : undefined,
    };

    const assistantMsgPlaceholder: Message = {
      role: "assistant",
      content: "",
      modelLabel: modelToUse.label,
      modelId: modelToUse.id,
      streaming: true,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMsg, assistantMsgPlaceholder]);
    setInput("");
    setSelectedImage(null);
    setSending(true);

    try {
      // Save user message to database
      await addDoc(
        collection(supabase, "users", user.id, "conversations", convId, "messages"),
        {
          role: "user",
          content: textToSend.trim(),
          createdAt: nowIso,
        }
      );

      // Context memories
      let memorySystemAdd = "";
      if (memoryEnabled && memories.length > 0) {
        memorySystemAdd = `\n\nUSER MEMORIES:\n${memories.map((m) => `- ${m.text}`).join("\n")}`;
      }

      let systemPrompt = `You are Manshverse AI, an intelligent, nuanced, editorial reasoning assistant. Be direct, clear, and insightful.`;
      if (shadowMode) {
        systemPrompt += SHADOW_SYSTEM;
      }
      if (memorySystemAdd) {
        systemPrompt += memorySystemAdd;
      }

      const apiMessages = [
        { role: "system", content: systemPrompt },
        ...messages
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userMsgContent },
      ];

      // Request API with fallback
      let response: any;
      try {
        response = await fetch(API_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            model: modelToUse.id,
            messages: apiMessages,
            stream: false,
          }),
        });
      } catch {
        // Fallback to backup domain
        response = await fetch(BACKUP_API_ENDPOINT, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            model: modelToUse.id,
            messages: apiMessages,
            stream: false,
          }),
        });
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const errMsg = errorData?.error?.message || `Request failed with status ${response.status}`;
        throw new Error(errMsg);
      }

      const resData = await response.json();
      const assistantReply =
        resData?.choices?.[0]?.message?.content ||
        resData?.content ||
        "No response returned from model.";

      const resolvedModel = response.headers.get("X-Manshverse-Model") || modelToUse.id;
      const matchedModel = MODELS.find((m) => m.id === resolvedModel) || modelToUse;

      // Update local state
      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
          copy[lastIdx] = {
            ...copy[lastIdx],
            content: assistantReply,
            modelLabel: matchedModel.label,
            modelId: matchedModel.id,
            streaming: false,
          };
        }
        return copy;
      });

      // Save assistant message to database
      await addDoc(
        collection(supabase, "users", user.id, "conversations", convId, "messages"),
        {
          role: "assistant",
          content: assistantReply,
          modelLabel: matchedModel.label,
          modelId: matchedModel.id,
          createdAt: new Date().toISOString(),
        }
      );
    } catch (err: any) {
      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
          copy[lastIdx] = {
            ...copy[lastIdx],
            content: err.message || "Failed to receive response.",
            streaming: false,
            failed: true,
          };
        }
        return copy;
      });
    } finally {
      setSending(false);
    }
  };

  // Quick Action handlers
  const handleCopy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    Alert.alert("Copied", "Copied to clipboard.");
  };

  const handleRemember = async (msg: Message) => {
    if (!user?.id) return;
    const text = msg.content.trim();
    if (memories.some((m) => m.text.toLowerCase() === text.toLowerCase())) {
      Alert.alert("Memory", "Already saved in your memories.");
      return;
    }
    if (memories.length >= 30) {
      Alert.alert("Memory Limit", "You can save up to 30 memories.");
      return;
    }
    const next = [...memories, { id: Math.random().toString(), text, createdAt: new Date().toISOString() }];
    await updateDoc(doc(supabase, "users", user.id), { memories: next });
    setMemories(next);
    Alert.alert("Saved", "Saved to your active memory.");
  };

  const handleCreateArtifact = (msg: Message) => {
    // Navigate to artifacts studio with message content
    router.push({
      pathname: "/artifacts",
      params: { content: msg.content, title: activeConv?.title || "Artifact Document" },
    });
  };

  const deleteConversation = async (conv: Conversation) => {
    if (!user?.id) return;
    Alert.alert("Delete Conversation", `Delete "${conv.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          await deleteDoc(doc(supabase, "users", user.id, "conversations", conv.id));
          if (activeConv?.id === conv.id) {
            startNewChat();
          }
        },
      },
    ]);
  };

  const saveRenameConversation = async () => {
    if (!user?.id || !editingConv || !renameText.trim()) return;
    await updateDoc(doc(supabase, "users", user.id, "conversations", editingConv.id), {
      title: renameText.trim(),
    });
    if (activeConv?.id === editingConv.id) {
      setActiveConv({ ...activeConv, title: renameText.trim() });
    }
    setRenameModalOpen(false);
    setEditingConv(null);
  };

  // Filtered conversations
  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    return conversations.filter((c) =>
      c.title.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [conversations, searchQuery]);

  const userName = dbUser?.name || user?.user_metadata?.display_name || user?.email?.split("@")[0] || "User";
  const userInitial = userName.charAt(0).toUpperCase();

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* ── TOPBAR ── */}
      <View style={styles.topbar}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setSidebarOpen(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="menu-outline" size={22} color={THEME.colors.ink} />
        </TouchableOpacity>

        {/* Model dropdown button */}
        <TouchableOpacity
          style={styles.modelBtn}
          onPress={() => setModelSheetOpen(true)}
          activeOpacity={0.8}
        >
          <View style={styles.modelAccentDot} />
          <Text style={styles.modelBtnText} numberOfLines={1}>
            {selectedModel.label}
          </Text>
          <Ionicons name="chevron-down" size={13} color="#888" />
        </TouchableOpacity>

        {/* Right actions */}
        <View style={styles.topbarRight}>
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={() => router.push("/council")}
            activeOpacity={0.7}
          >
            <AppIcon name="council" size={18} color={THEME.colors.muted} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={startNewChat}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={22} color={THEME.colors.accent} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── MAIN CONTENT ── */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.chatArea}
      >
        {messages.length === 0 ? (
          /* Empty state */
          <ScrollView contentContainerStyle={styles.emptyContainer}>
            <View style={styles.emptyContent}>
              <Text style={styles.kicker}>MANSHVERSE / THINKING SPACE</Text>
              <Text style={styles.emptyTitle}>
                Where should{"\n"}we <Text style={styles.accentText}>begin?</Text>
              </Text>
              <Text style={styles.emptyCopy}>
                {"Bring a question, a half-formed idea, or a problem you can't quite leave alone."}
              </Text>

              {/* Starter prompts */}
              <View style={styles.starters}>
                {[
                  "Help me understand a difficult idea",
                  "Help me think through a decision",
                  "Challenge my current thinking",
                ].map((prompt, index) => (
                  <TouchableOpacity
                    key={prompt}
                    style={styles.starterChip}
                    onPress={() => sendChatMessage(prompt)}
                    activeOpacity={0.75}
                  >
                    <Text style={styles.starterNumber}>0{index + 1}</Text>
                    <Text style={styles.starterText}>{prompt}</Text>
                    <Text style={styles.starterArrow}>↗</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Quick Slash Commands List */}
              <Text style={styles.sectionLabel}>EXPLORE QUICK COMMANDS</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.commandRow}>
                {SLASH_COMMANDS.slice(0, 5).map((cmd) => (
                  <TouchableOpacity
                    key={cmd.name}
                    style={styles.cmdChip}
                    onPress={() => {
                      setInput(`/${cmd.name} `);
                    }}
                  >
                    <Text style={styles.cmdName}>/{cmd.name}</Text>
                    <Text style={styles.cmdDesc}>{cmd.description}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          </ScrollView>
        ) : (
          /* Active Chat Messages */
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={(_item, idx) => `msg-${idx}`}
            contentContainerStyle={styles.messagesList}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            renderItem={({ item, index }) => {
              const isUser = item.role === "user";
              const { thinking, answer } = parseThinking(item.content);
              const { answer: cleanAnswer, questions } = parseArtifactQuestions(answer);

              return (
                <View style={styles.msgWrapper}>
                  {/* Message Header */}
                  <View style={styles.msgHeader}>
                    <View
                      style={[
                        styles.msgAvatar,
                        isUser ? styles.msgAvatarUser : styles.msgAvatarAssistant,
                      ]}
                    >
                      {isUser ? (
                        <Text style={styles.msgAvatarText}>{userInitial}</Text>
                      ) : (
                        <BrandMark size={20} bordered={false} />
                      )}
                    </View>
                    <Text style={[styles.msgAuthor, isUser ? styles.msgAuthorUser : styles.msgAuthorAssistant]}>
                      {isUser ? userName : item.modelLabel || "Manshverse"}
                    </Text>
                    {shadowMode && !isUser ? (
                      <View style={styles.shadowBadge}>
                        <AppIcon name="eye" size={11} color={THEME.colors.warning} />
                        <Text style={styles.shadowBadgeText}>Shadow</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Message Body */}
                  <View style={[styles.msgBubble, isUser ? styles.msgBubbleUser : styles.msgBubbleAssistant]}>
                    {/* Attached Image */}
                    {item.images && item.images.length > 0 ? (
                      <Image source={{ uri: item.images[0] }} style={styles.msgImage} />
                    ) : null}

                    {/* Streaming status */}
                    {item.streaming && !item.content ? (
                      <View style={styles.thinkingBox}>
                        <ActivityIndicator color={THEME.colors.accent} size="small" />
                        <Text style={styles.thinkingText}>Thinking with precision…</Text>
                      </View>
                    ) : null}

                    {/* Thinking / Plan block */}
                    {thinking ? (
                      <View style={styles.planBox}>
                        <View style={styles.planHeader}>
                          <AppIcon name="sparkles" size={13} color={THEME.colors.accent} />
                          <Text style={styles.planTitle}>Build plan & reasoning</Text>
                        </View>
                        <MarkdownView content={thinking} />
                      </View>
                    ) : null}

                    {/* Clean markdown content */}
                    {item.content ? (
                      <MarkdownView content={cleanAnswer || item.content} isUser={isUser} />
                    ) : null}

                    {/* Interactive Multiple Choice Questions */}
                    {questions && questions.length > 0 && !item.streaming ? (
                      <View style={styles.mcqContainer}>
                        <Text style={styles.mcqHeader}>Quick choices</Text>
                        {questions.map((q, qIdx) => (
                          <View key={qIdx} style={styles.mcqQuestionBox}>
                            <Text style={styles.mcqQuestionText}>{q.question}</Text>
                            <View style={styles.mcqOptionsRow}>
                              {q.options.map((opt, oIdx) => (
                                <TouchableOpacity
                                  key={oIdx}
                                  style={styles.mcqOptionBtn}
                                  onPress={() => {
                                    sendChatMessage(`I choose option ${String.fromCharCode(65 + oIdx)}: ${opt}`);
                                  }}
                                >
                                  <Text style={styles.mcqOptionText}>
                                    {String.fromCharCode(65 + oIdx)}. {opt}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {/* Failed message notice */}
                    {item.failed ? (
                      <View style={styles.failedBox}>
                        <Text style={styles.failedText}>This response did not complete. Retry to continue.</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Action buttons */}
                  {!item.streaming && (
                    <View style={styles.actionsRow}>
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => handleCopy(item.content)}
                      >
                        <AppIcon name="copy" size={12} color={THEME.colors.muted} />
                        <Text style={styles.actionBtnText}>Copy</Text>
                      </TouchableOpacity>

                      {isUser ? (
                        <TouchableOpacity
                          style={styles.actionBtn}
                          onPress={() => handleRemember(item)}
                        >
                          <AppIcon name="save" size={12} color={THEME.colors.muted} />
                          <Text style={styles.actionBtnText}>Remember</Text>
                        </TouchableOpacity>
                      ) : (
                        <>
                          <TouchableOpacity
                            style={styles.actionBtn}
                            onPress={() => handleCreateArtifact(item)}
                          >
                            <AppIcon name="document" size={12} color={THEME.colors.muted} />
                            <Text style={styles.actionBtnText}>Artifact</Text>
                          </TouchableOpacity>

                          <TouchableOpacity
                            style={styles.actionBtn}
                            onPress={() => sendChatMessage(messages[index - 1]?.content || "", item.modelId)}
                          >
                            <AppIcon name="refresh" size={12} color={THEME.colors.muted} />
                            <Text style={styles.actionBtnText}>Retry</Text>
                          </TouchableOpacity>
                        </>
                      )}
                    </View>
                  )}
                </View>
              );
            }}
          />
        )}

        {/* ── INPUT AREA ── */}
        <View style={styles.inputArea}>
          {/* Selected image preview */}
          {selectedImage ? (
            <View style={styles.imgPreview}>
              <Image source={{ uri: selectedImage }} style={styles.previewThumbnail} />
              <Text style={styles.previewText}>Image attached</Text>
              <TouchableOpacity onPress={() => setSelectedImage(null)} style={styles.removeImgBtn}>
                <Ionicons name="close-circle" size={20} color="#fca5a5" />
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Input pill */}
          <View style={styles.inputPill}>
            <TouchableOpacity onPress={pickImage} style={styles.attachBtn}>
              <Ionicons name="image-outline" size={20} color={THEME.colors.muted} />
            </TouchableOpacity>

            <TextInput
              style={styles.textInput}
              placeholder="Ask anything, follow any thread..."
              placeholderTextColor="#777"
              multiline
              value={input}
              onChangeText={setInput}
              maxLength={4000}
            />

            <TouchableOpacity
              style={[
                styles.sendBtn,
                (!input.trim() && !selectedImage) || sending ? styles.sendBtnDisabled : null,
              ]}
              disabled={(!input.trim() && !selectedImage) || sending}
              onPress={() => sendChatMessage()}
              activeOpacity={0.8}
            >
              {sending ? (
                <ActivityIndicator color="#14140f" size="small" />
              ) : (
                <Ionicons name="arrow-up" size={19} color="#14140f" />
              )}
            </TouchableOpacity>
          </View>

          {/* Quick toggle chips */}
          <View style={styles.quickChipsRow}>
            <TouchableOpacity
              style={[styles.quickChip, shadowMode ? styles.quickChipActive : null]}
              onPress={() => setShadowMode(!shadowMode)}
            >
              <AppIcon name="eye" size={12} color={shadowMode ? "#14140f" : THEME.colors.muted} />
              <Text style={[styles.quickChipText, shadowMode ? styles.quickChipTextActive : null]}>
                Shadow Mode
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickChip, memoryEnabled ? styles.quickChipActive : null]}
              onPress={() => setMemoryEnabled(!memoryEnabled)}
            >
              <AppIcon name="save" size={12} color={memoryEnabled ? "#14140f" : THEME.colors.muted} />
              <Text style={[styles.quickChipText, memoryEnabled ? styles.quickChipTextActive : null]}>
                Memory {memories.length > 0 ? `(${memories.length})` : ""}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.quickChip}
              onPress={() => router.push("/personas")}
            >
              <AppIcon name="mask" size={12} color={THEME.colors.muted} />
              <Text style={styles.quickChipText}>Personas</Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* ── MODEL SELECTION BOTTOM SHEET ── */}
      <Modal visible={modelSheetOpen} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModelSheetOpen(false)}
        >
          <View style={styles.sheetContent}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Choose a Model</Text>

            {MODELS.map((m) => {
              const isSelected = selectedModel.id === m.id;
              return (
                <TouchableOpacity
                  key={m.id}
                  style={[styles.modelOption, isSelected ? styles.modelOptionActive : null]}
                  onPress={() => {
                    setSelectedModel(m);
                    setModelSheetOpen(false);
                  }}
                >
                  <View style={styles.modelOptionLeft}>
                    <View
                      style={[
                        styles.modelDot,
                        { backgroundColor: isSelected ? THEME.colors.accent : "#555" },
                      ]}
                    />
                    <View>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                        <Text style={styles.modelOptionName}>{m.label}</Text>
                        {m.vision ? (
                          <View style={styles.visionBadge}>
                            <Text style={styles.visionBadgeText}>Vision</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.modelOptionDesc}>{m.desc}</Text>
                    </View>
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark" size={18} color={THEME.colors.accent} />
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── CONVERSATIONS SIDEBAR DRAWER ── */}
      <Modal visible={sidebarOpen} transparent animationType="fade">
        <View style={styles.drawerOverlay}>
          <View style={styles.drawerContainer}>
            {/* Drawer Header */}
            <View style={styles.drawerHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <BrandMark size={28} />
                <Text style={styles.drawerBrandText}>
                  Manshverse<Text style={{ color: THEME.colors.accent }}>.</Text>
                </Text>
              </View>
              <TouchableOpacity onPress={() => setSidebarOpen(false)} style={styles.closeDrawerBtn}>
                <Ionicons name="close" size={22} color={THEME.colors.ink} />
              </TouchableOpacity>
            </View>

            {/* Search */}
            <View style={styles.searchWrapper}>
              <Ionicons name="search" size={16} color="#666" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search conversations..."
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

            {/* New Thought Button */}
            <TouchableOpacity style={styles.newThoughtBtn} onPress={startNewChat}>
              <Ionicons name="add" size={18} color="#14140f" />
              <Text style={styles.newThoughtBtnText}>New thought</Text>
            </TouchableOpacity>

            {/* Quick Links */}
            <View style={styles.drawerQuickLinks}>
              <TouchableOpacity
                style={styles.drawerLinkItem}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/council");
                }}
              >
                <AppIcon name="council" size={15} color={THEME.colors.accent} />
                <Text style={styles.drawerLinkText}>Decision Room (Council)</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.drawerLinkItem}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/personas");
                }}
              >
                <AppIcon name="mask" size={15} color="#86efac" />
                <Text style={styles.drawerLinkText}>Persona Conversations</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.drawerLinkItem}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/artifacts");
                }}
              >
                <AppIcon name="document" size={15} color="#67e8f9" />
                <Text style={styles.drawerLinkText}>Artifacts Library</Text>
              </TouchableOpacity>
            </View>

            {/* Conversation list */}
            <Text style={styles.historySectionLabel}>CONVERSATION HISTORY</Text>
            <ScrollView style={styles.convList}>
              {filteredConversations.length === 0 ? (
                <Text style={styles.emptyConvText}>No conversations found.</Text>
              ) : (
                filteredConversations.map((c) => {
                  const isActive = activeConv?.id === c.id;
                  return (
                    <TouchableOpacity
                      key={c.id}
                      style={[styles.convItem, isActive ? styles.convItemActive : null]}
                      onPress={() => {
                        setActiveConv(c);
                        setSidebarOpen(false);
                      }}
                      onLongPress={() => {
                        setEditingConv(c);
                        setRenameText(c.title);
                        setRenameModalOpen(true);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.convTitle, isActive ? styles.convTitleActive : null]} numberOfLines={1}>
                          {c.title || "Untitled Thought"}
                        </Text>
                        <Text style={styles.convMeta}>{c.model || "Mansh Mode"}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => deleteConversation(c)}
                        style={styles.trashConvBtn}
                      >
                        <Ionicons name="trash-outline" size={15} color="#666" />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            {/* Drawer Footer */}
            <View style={styles.drawerFooter}>
              <TouchableOpacity
                style={styles.upgradeCard}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/upgrade");
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={styles.upgradePlanName}>
                    {userPlan.toUpperCase()} PLAN
                  </Text>
                  <Text style={styles.upgradeLink}>Upgrade ↗</Text>
                </View>
                <View style={styles.progressBar}>
                  <View style={[styles.progressFill, { width: `${Math.min(100, (usageToday["openai/gpt-oss-20b"] || 0) * 10)}%` }]} />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.drawerUserRow}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/(tabs)/profile");
                }}
              >
                <View style={styles.drawerAvatar}>
                  <Text style={styles.drawerAvatarText}>{userInitial}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.drawerUserName} numberOfLines={1}>
                    {userName}
                  </Text>
                  <Text style={styles.drawerUserEmail} numberOfLines={1}>
                    {user?.email}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#666" />
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity
            style={styles.drawerBackdrop}
            onPress={() => setSidebarOpen(false)}
          />
        </View>
      </Modal>

      {/* ── RENAME CONVERSATION MODAL ── */}
      <Modal visible={renameModalOpen} transparent animationType="fade">
        <View style={styles.centerModalOverlay}>
          <View style={styles.renameCard}>
            <Text style={styles.renameTitle}>Rename Conversation</Text>
            <TextInput
              style={styles.renameInput}
              value={renameText}
              onChangeText={setRenameText}
              autoFocus
              maxLength={60}
            />
            <View style={styles.renameActions}>
              <TouchableOpacity
                style={styles.renameCancelBtn}
                onPress={() => setRenameModalOpen(false)}
              >
                <Text style={styles.renameCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.renameSaveBtn}
                onPress={saveRenameConversation}
              >
                <Text style={styles.renameSaveText}>Save</Text>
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
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#131018",
    alignItems: "center",
    justifyContent: "center",
  },
  modelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#110e17",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  modelAccentDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: THEME.colors.accent,
  },
  modelBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12.5,
    color: THEME.colors.ink,
  },
  topbarRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  chatArea: {
    flex: 1,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: "center",
    padding: 22,
  },
  emptyContent: {
    width: "100%",
    maxWidth: 500,
    alignSelf: "center",
  },
  kicker: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 2,
    color: THEME.colors.accent,
    marginBottom: 12,
  },
  emptyTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 38,
    lineHeight: 44,
    color: THEME.colors.ink,
    letterSpacing: -1,
    marginBottom: 12,
  },
  accentText: {
    color: THEME.colors.accent,
  },
  emptyCopy: {
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
    lineHeight: 22,
    color: THEME.colors.muted,
    marginBottom: 24,
  },
  starters: {
    gap: 8,
    marginBottom: 28,
  },
  starterChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0d0b11",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  starterNumber: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10.5,
    color: THEME.colors.accent,
    width: 24,
  },
  starterText: {
    flex: 1,
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.ink,
  },
  starterArrow: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: THEME.colors.accent,
  },
  sectionLabel: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 10,
  },
  commandRow: {
    flexDirection: "row",
    marginBottom: 16,
  },
  cmdChip: {
    backgroundColor: "#110e16",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginRight: 8,
    width: 140,
  },
  cmdName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: THEME.colors.accent,
    marginBottom: 4,
  },
  cmdDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    lineHeight: 15,
    color: THEME.colors.muted,
  },
  messagesList: {
    padding: 16,
    paddingBottom: 24,
  },
  msgWrapper: {
    marginBottom: 22,
  },
  msgHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  msgAvatar: {
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  msgAvatarUser: {
    backgroundColor: "rgba(255, 255, 255, 0.08)",
  },
  msgAvatarAssistant: {
    backgroundColor: "#000",
  },
  msgAvatarText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11.5,
    color: "#fff",
  },
  msgAuthor: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
  },
  msgAuthorUser: {
    color: "#aaa",
  },
  msgAuthorAssistant: {
    color: THEME.colors.accent,
  },
  shadowBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(251, 191, 36, 0.1)",
    borderColor: "rgba(251, 191, 36, 0.3)",
    borderWidth: 1,
    borderRadius: 5,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginLeft: 6,
  },
  shadowBadgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: THEME.colors.warning,
  },
  msgBubble: {
    borderRadius: 12,
    padding: 14,
  },
  msgBubbleUser: {
    backgroundColor: "#16131c",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    alignSelf: "flex-end",
    maxWidth: "92%",
  },
  msgBubbleAssistant: {
    backgroundColor: "#0d0b10",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    alignSelf: "flex-start",
    width: "100%",
  },
  msgImage: {
    width: "100%",
    height: 180,
    borderRadius: 8,
    marginBottom: 10,
  },
  thinkingBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  thinkingText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.muted,
  },
  planBox: {
    backgroundColor: "rgba(216, 240, 90, 0.04)",
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
  },
  planHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: 6,
  },
  planTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11.5,
    color: THEME.colors.accent,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  mcqContainer: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
  },
  mcqHeader: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  mcqQuestionBox: {
    marginBottom: 12,
  },
  mcqQuestionText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13,
    color: THEME.colors.ink,
    marginBottom: 8,
  },
  mcqOptionsRow: {
    gap: 6,
  },
  mcqOptionBtn: {
    backgroundColor: "#15121b",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mcqOptionText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12.5,
    color: THEME.colors.ink,
  },
  failedBox: {
    marginTop: 10,
    padding: 8,
    backgroundColor: THEME.colors.errorBg,
    borderRadius: 6,
  },
  failedText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.error,
  },
  actionsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
    paddingLeft: 4,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  actionBtnText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11.5,
    color: THEME.colors.muted,
  },
  inputArea: {
    paddingHorizontal: 14,
    paddingBottom: Platform.OS === "ios" ? 18 : 12,
    paddingTop: 8,
    backgroundColor: "rgba(9, 8, 12, 0.98)",
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
  },
  imgPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#17141f",
    padding: 8,
    borderRadius: 8,
    marginBottom: 8,
  },
  previewThumbnail: {
    width: 36,
    height: 36,
    borderRadius: 6,
  },
  previewText: {
    flex: 1,
    fontFamily: THEME.fonts.medium,
    fontSize: 12,
    color: THEME.colors.ink,
  },
  removeImgBtn: {
    padding: 4,
  },
  inputPill: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#0d0b11",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  attachBtn: {
    padding: 6,
  },
  textInput: {
    flex: 1,
    color: "#ffffff",
    fontFamily: THEME.fonts.regular,
    fontSize: 14.5,
    maxHeight: 120,
    lineHeight: 20,
    paddingTop: Platform.OS === "ios" ? 4 : 0,
  },
  sendBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: THEME.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: {
    opacity: 0.35,
  },
  quickChipsRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
  },
  quickChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "#131018",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  quickChipActive: {
    backgroundColor: THEME.colors.accent,
    borderColor: THEME.colors.accent,
  },
  quickChipText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  quickChipTextActive: {
    color: "#14140f",
    fontFamily: THEME.fonts.bold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "flex-end",
  },
  sheetContent: {
    backgroundColor: "#0e0c12",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    padding: 20,
    paddingBottom: 36,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#333",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
    marginBottom: 16,
  },
  modelOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  modelOptionActive: {
    backgroundColor: "#1a1624",
  },
  modelOptionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    flex: 1,
  },
  modelDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  modelOptionName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 14,
    color: THEME.colors.ink,
  },
  modelOptionDesc: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11.5,
    color: THEME.colors.muted,
    marginTop: 2,
  },
  visionBadge: {
    backgroundColor: "rgba(252, 165, 165, 0.15)",
    borderColor: "rgba(252, 165, 165, 0.3)",
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  visionBadgeText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 9.5,
    color: "#fca5a5",
  },
  drawerOverlay: {
    flex: 1,
    flexDirection: "row",
    backgroundColor: "rgba(0, 0, 0, 0.75)",
  },
  drawerContainer: {
    width: "82%",
    maxWidth: 340,
    backgroundColor: THEME.colors.panel,
    borderRightWidth: 1,
    borderRightColor: THEME.colors.borderSubtle,
    paddingTop: Platform.OS === "ios" ? 54 : 36,
    paddingBottom: 20,
    paddingHorizontal: 16,
  },
  drawerBackdrop: {
    flex: 1,
  },
  drawerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  drawerBrandText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 18,
    color: "#fff",
    letterSpacing: -0.5,
  },
  closeDrawerBtn: {
    padding: 4,
  },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#0d0b10",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: "#fff",
  },
  newThoughtBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.colors.accent,
    borderRadius: 8,
    paddingVertical: 10,
    marginBottom: 16,
  },
  newThoughtBtnText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#14140f",
  },
  drawerQuickLinks: {
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 12,
    marginBottom: 14,
    gap: 4,
  },
  drawerLinkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 6,
  },
  drawerLinkText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12.5,
    color: THEME.colors.ink,
  },
  historySectionLabel: {
    fontFamily: THEME.fonts.bold,
    fontSize: 10,
    letterSpacing: 1.5,
    color: THEME.colors.quiet,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  convList: {
    flex: 1,
  },
  emptyConvText: {
    fontFamily: THEME.fonts.regular,
    fontSize: 12,
    color: THEME.colors.muted,
    padding: 10,
  },
  convItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 4,
  },
  convItemActive: {
    backgroundColor: "#191322",
    borderWidth: 1,
    borderColor: "#372b49",
  },
  convTitle: {
    fontFamily: THEME.fonts.medium,
    fontSize: 12.5,
    color: THEME.colors.muted,
  },
  convTitleActive: {
    fontFamily: THEME.fonts.bold,
    color: "#ffffff",
  },
  convMeta: {
    fontFamily: THEME.fonts.regular,
    fontSize: 10,
    color: "#666",
    marginTop: 2,
  },
  trashConvBtn: {
    padding: 6,
  },
  drawerFooter: {
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
    paddingTop: 12,
    gap: 10,
  },
  upgradeCard: {
    backgroundColor: "#131018",
    borderColor: "#392d4d",
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
  },
  upgradePlanName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    color: "#d6c9fa",
  },
  upgradeLink: {
    fontFamily: THEME.fonts.bold,
    fontSize: 11,
    color: THEME.colors.accent,
  },
  progressBar: {
    height: 4,
    backgroundColor: "#27222e",
    borderRadius: 2,
    marginTop: 6,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    backgroundColor: THEME.colors.accent,
  },
  drawerUserRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  drawerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#211a2b",
    borderWidth: 1,
    borderColor: "#45375b",
    alignItems: "center",
    justifyContent: "center",
  },
  drawerAvatarText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 12,
    color: "#fff",
  },
  drawerUserName: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#fff",
  },
  drawerUserEmail: {
    fontFamily: THEME.fonts.regular,
    fontSize: 11,
    color: "#777",
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  renameCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 20,
  },
  renameTitle: {
    fontFamily: THEME.fonts.bold,
    fontSize: 16,
    color: "#fff",
    marginBottom: 14,
  },
  renameInput: {
    backgroundColor: "#0d0b10",
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: 8,
    padding: 12,
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    color: "#fff",
    marginBottom: 18,
  },
  renameActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  renameCancelBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  renameCancelText: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.muted,
  },
  renameSaveBtn: {
    backgroundColor: THEME.colors.accent,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 6,
  },
  renameSaveText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13,
    color: "#14140f",
  },
});
