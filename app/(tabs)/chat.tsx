import React, { useState, useRef, useEffect, useMemo, useCallback } from "react";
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
  Switch,
  Share,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import * as ImagePicker from "expo-image-picker";
import * as Clipboard from "expo-clipboard";
import * as WebBrowser from "expo-web-browser";
import * as Haptics from "expo-haptics";
import { supabase } from "../../src/lib/supabase";
import {
  collection,
  addDoc,
  query,
  orderBy,
  deleteDoc,
  doc,
  getDoc,
  updateDoc,
  onSnapshot,
} from "../../src/lib/firestore";
import { getPlanSnapshot, getUsageDayKey } from "../../src/lib/account";
import { DEFAULT_PLAN_LIMITS, normalizePlanLimits } from "../../src/lib/plans";
import { sendStreamingChat } from "../../src/lib/chatApi";
import { useKeyboardOverlap, type MeasurableViewRef } from "../../src/lib/useKeyboardOverlap";
import { getAvatarSource } from "../../src/lib/avatarMap";
import {
  extractFirstUrl,
  fetchUrlPreview,
  formatSearchContext,
  runWebSearch,
  shouldTriggerWebSearch,
  type WebSource,
} from "../../src/lib/webSearch";
import BrandMark from "../../src/components/BrandMark";
import AppIcon from "../../src/components/AppIcon";
import StarsBackground from "../../src/components/StarsBackground";
import ConfirmDialog from "../../src/components/ConfirmDialog";
import { parseThinking, parseArtifactQuestions } from "../../src/components/MarkdownView";
import MathMarkdown from "../../src/components/MathMarkdown";
import { THEME } from "../../src/lib/theme";
import {
  MODELS,
  RESPONSE_STYLES,
  SLASH_COMMANDS,
  type Model,
  type ResponseStyleId,
} from "../../src/lib/models";
import { FOUNDER_CONTEXT, isFounderAccount } from "../../src/lib/founderContext";

export interface Message {
  id?: string;
  role: "user" | "assistant" | "system" | "routing";
  content: string;
  modelLabel?: string;
  modelId?: string;
  createdAt?: string;
  streaming?: boolean;
  searching?: boolean;
  failed?: boolean;
  rating?: "up" | "down";
  images?: string[];
  sources?: WebSource[];
}

export interface Conversation {
  id: string;
  title: string;
  model: string;
  createdAt?: string;
  pinned?: boolean;
  systemPrompt?: string;
  personaId?: string;
  personaName?: string;
}

const SHADOW_SYSTEM = `\n\n[SHADOW MODE ACTIVE: You are The Contrarian. Rigorously scrutinize assumptions, expose hidden flaws, identify logical fallacies, and provide counter-arguments. End with one pointed question highlighting the weakest link.]`;

function expandSlashCommand(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return trimmed;
  const match = trimmed.match(/^\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (!match) return trimmed;
  const cmdName = match[1].toLowerCase();
  const arg = (match[2] || "").trim();
  const cmd = SLASH_COMMANDS.find((c) => c.name === cmdName);
  return cmd ? cmd.build(arg) : trimmed;
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const { model: requestedModelId, modelRequest, conversationId } = useLocalSearchParams<{
    model?: string;
    modelRequest?: string;
    conversationId?: string;
  }>();

  const [user, setUser] = useState<any>(null);
  const [dbUser, setDbUser] = useState<any>(null);
  const [usageToday, setUsageToday] = useState<Record<string, number>>({});
  const [planLimits, setPlanLimits] = useState(DEFAULT_PLAN_LIMITS);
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
  const [webSearch, setWebSearch] = useState(false);
  const [responseStyle, setResponseStyle] = useState<ResponseStyleId>("balanced");
  const [shadowMode, setShadowMode] = useState(false);
  const [memoryEnabled, setMemoryEnabled] = useState(true);

  // Modals & Drawers
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [modelSheetOpen, setModelSheetOpen] = useState(false);
  const [styleSheetOpen, setStyleSheetOpen] = useState(false);
  const [attachSheetOpen, setAttachSheetOpen] = useState(false);
  const [memoryModalOpen, setMemoryModalOpen] = useState(false);
  const [newMemoryText, setNewMemoryText] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [renameModalOpen, setRenameModalOpen] = useState(false);
  const [renameText, setRenameText] = useState("");
  const [editingConv, setEditingConv] = useState<Conversation | null>(null);
  const [convMenuConv, setConvMenuConv] = useState<Conversation | null>(null);
  const [deleteConvTarget, setDeleteConvTarget] = useState<Conversation | null>(null);
  const [deletingConv, setDeletingConv] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const flatListRef = useRef<FlatList>(null);
  const inputRef = useRef<React.ElementRef<typeof TextInput> | null>(null);
  const chatAreaRef = useRef<MeasurableViewRef | null>(null);
  const sendingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const { keyboardPad, onContainerLayout } = useKeyboardOverlap(chatAreaRef);

  useEffect(() => {
    if (keyboardPad > 0) {
      const timer = setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 60);
      return () => clearTimeout(timer);
    }
  }, [keyboardPad]);

  useEffect(() => {
    if (typeof requestedModelId !== "string") return;
    const nextModel = MODELS.find((model) => model.id === requestedModelId);
    if (!nextModel) return;
    setSelectedModel(nextModel);
    setActiveConv(null);
    setMessages([]);
    setInput("");
    setSelectedImage(null);
  }, [requestedModelId, modelRequest]);

  // Open conversation by param immediately (even before conversations list polls)
  useEffect(() => {
    if (typeof conversationId !== "string" || !user?.id) return;
    const existing = conversations.find((item) => item.id === conversationId);
    if (existing) {
      setActiveConv(existing);
      setSidebarOpen(false);
      return;
    }
    getDoc(doc(supabase, "users", user.id, "conversations", conversationId))
      .then((snap) => {
        if (snap.exists()) {
          setActiveConv({ id: snap.id || conversationId, ...(snap.data() as any) });
          setSidebarOpen(false);
        }
      })
      .catch(() => {});
  }, [conversationId, conversations, user?.id]);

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

  // Listen to user profile, daily usage & platform limits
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
        setUsageToday(snap.data() || {});
      }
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

  // Load messages for active conversation (skip overwrite while streaming/sending)
  useEffect(() => {
    if (!user?.id || !activeConv?.id) {
      if (!sendingRef.current) setMessages([]);
      return;
    }
    const q = query(
      collection(supabase, "users", user.id, "conversations", activeConv.id, "messages"),
      orderBy("createdAt", "asc")
    );
    const unsub = onSnapshot(q, (snap) => {
      if (sendingRef.current) return;
      const msgs = snap.docs.map((d: any) => ({ id: d.id, ...d.data() } as Message));
      setMessages(msgs);
    });
    return unsub;
  }, [user?.id, activeConv?.id]);

  // Quota & plan check
  const planInfo = useMemo(() => getPlanSnapshot(dbUser || {}), [dbUser]);
  const isCreator = user?.app_metadata?.role === "admin";
  const userPlan = isCreator ? "creator" : planInfo.plan;

  const activeQuota = useMemo(() => {
    const key = selectedModel.usageKey || selectedModel.id;
    const used = Number(usageToday[key] || 0);
    const planKey = (isCreator ? "ultra" : planInfo.plan) as keyof typeof DEFAULT_PLAN_LIMITS;
    const limit = planLimits?.[planKey]?.[key] ?? DEFAULT_PLAN_LIMITS.free[key];
    const unlimited = isCreator || limit === Infinity || limit === undefined;
    return { used, limit, unlimited };
  }, [isCreator, planInfo.plan, planLimits, selectedModel.id, selectedModel.usageKey, usageToday]);

  // Slash-command autocomplete matches
  const slashMatches = useMemo(() => {
    if (!input.startsWith("/") || input.includes("\n") || input.includes(" ")) return [];
    const prefix = input.slice(1).toLowerCase();
    return SLASH_COMMANDS.filter((c) => c.name.startsWith(prefix));
  }, [input]);

  // Swipe gesture from left to open drawer
  const openDrawerGesture = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX(28)
        .failOffsetY([-20, 20])
        .runOnJS(true)
        .onEnd((e) => {
          if (e.translationX > 65 && Math.abs(e.velocityX) > 150) {
            setSidebarOpen(true);
          }
        }),
    []
  );

  // New Chat
  const startNewChat = useCallback(() => {
    if (sendingRef.current) abortControllerRef.current?.abort();
    setActiveConv(null);
    setMessages([]);
    setInput("");
    setSelectedImage(null);
    setSidebarOpen(false);
  }, []);

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  // Pick Image (Gallery or Camera)
  const launchImagePicker = async (source: "library" | "camera") => {
    if (source === "camera") {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert("Permission Needed", "Camera access is required to take a photo.");
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        allowsEditing: true,
        quality: 0.65,
        base64: true,
      });
      if (!res.canceled && res.assets[0].base64) {
        setSelectedImage(`data:image/jpeg;base64,${res.assets[0].base64}`);
      }
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: true,
      quality: 0.65,
      base64: true,
    });
    if (!res.canceled && res.assets[0].base64) {
      setSelectedImage(`data:image/jpeg;base64,${res.assets[0].base64}`);
    }
  };

  const pickImage = () => {
    setAttachSheetOpen(true);
  };

  // Call AI API
  const sendChatMessage = async (
    overridePrompt?: string,
    retryModelId?: string,
    retryFromIndex?: number,
    retryImages?: string[]
  ) => {
    const rawText = overridePrompt !== undefined ? overridePrompt : input;
    const activeImages = retryImages ?? (selectedImage ? [selectedImage] : undefined);
    if (!rawText.trim() && (!activeImages || activeImages.length === 0)) return;
    if (!user?.id) {
      Alert.alert("Sign In", "Please sign in to send messages.");
      return;
    }

    const trimmedRaw = rawText.trim();
    const isSlashSearch = /^\/search\b/i.test(trimmedRaw);
    const isSlashRead = /^\/read\b/i.test(trimmedRaw);
    const expandedPrompt = expandSlashCommand(rawText);
    const detectedUrl = extractFirstUrl(expandedPrompt);
    const shouldSearchWeb =
      isSlashSearch ||
      isSlashRead ||
      (webSearch && shouldTriggerWebSearch(expandedPrompt));
    const modelToUse = retryModelId
      ? MODELS.find((m) => m.id === retryModelId) || selectedModel
      : selectedModel;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

    let activeConvId = activeConv?.id;
    const nowIso = new Date().toISOString();

    if (!activeConvId) {
      try {
        const titleText = rawText.trim().slice(0, 40) || "Image Thought";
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
          systemPrompt: activeConv?.systemPrompt,
          personaId: activeConv?.personaId,
          personaName: activeConv?.personaName,
        });
      } catch {
        Alert.alert("Error", "Could not start new conversation.");
        return;
      }
    }

    if (!activeConvId) return;
    const convId: string = activeConvId;

    const userMsgContent =
      activeImages && activeImages.length > 0
        ? [
            { type: "text", text: expandedPrompt || "Describe this image." },
            { type: "image_url", image_url: { url: activeImages[0] } },
          ]
        : expandedPrompt;

    const userMsg: Message = {
      role: "user",
      content: expandedPrompt,
      createdAt: nowIso,
      images: activeImages,
    };

    const assistantMsgPlaceholder: Message = {
      role: "assistant",
      content: "",
      modelLabel: activeConv?.personaName || modelToUse.label,
      modelId: modelToUse.id,
      streaming: true,
      searching: shouldSearchWeb,
      createdAt: new Date().toISOString(),
    };

    sendingRef.current = true;
    setSending(true);
    setMessages((prev) =>
      retryFromIndex === undefined
        ? [...prev, userMsg, assistantMsgPlaceholder]
        : [...prev.slice(0, retryFromIndex + 1), assistantMsgPlaceholder]
    );
    if (overridePrompt === undefined) setInput("");
    setSelectedImage(null);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      if (retryFromIndex === undefined) {
        await addDoc(collection(supabase, "users", user.id, "conversations", convId, "messages"), {
          role: "user",
          content: expandedPrompt,
          ...(activeImages ? { images: activeImages } : {}),
          createdAt: nowIso,
        });
      }

      let retrievedSources: WebSource[] = [];
      if (shouldSearchWeb) {
        if ((isSlashRead || webSearch) && detectedUrl) {
          const page = await fetchUrlPreview(detectedUrl, controller.signal);
          if (page) retrievedSources = [page];
        }
        if (retrievedSources.length === 0) {
          const searchQueryText = isSlashSearch
            ? trimmedRaw.replace(/^\/search\s*/i, "").trim() || expandedPrompt
            : expandedPrompt;
          retrievedSources = await runWebSearch(searchQueryText, controller.signal);
        }
        setMessages((prev) => {
          const copy = [...prev];
          const lastIdx = copy.length - 1;
          if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
            copy[lastIdx] = {
              ...copy[lastIdx],
              searching: false,
              sources: retrievedSources.length > 0 ? retrievedSources : undefined,
            };
          }
          return copy;
        });
      }

      let memorySystemAdd = "";
      if (memoryEnabled && memories.length > 0) {
        memorySystemAdd = `\n\nUSER MEMORIES:\n${memories.map((m) => `- ${m.text}`).join("\n")}`;
      }

      const activeStyleObj = RESPONSE_STYLES.find((s) => s.id === responseStyle);

      let systemPrompt = `You are Manshverse AI, an intelligent, nuanced, editorial reasoning assistant. Be direct, clear, and insightful.`;
      if (isFounderAccount(user.email)) systemPrompt += `\n\n${FOUNDER_CONTEXT}`;
      if (activeConv?.systemPrompt) systemPrompt += `\n\nACTIVE PERSONA INSTRUCTIONS:\n${activeConv.systemPrompt}`;
      if (activeStyleObj?.instruction) systemPrompt += `\n\nRESPONSE STYLE:\n${activeStyleObj.instruction}`;
      if (shadowMode) systemPrompt += SHADOW_SYSTEM;
      if (memorySystemAdd) systemPrompt += memorySystemAdd;
      if (retrievedSources.length > 0) {
        systemPrompt += formatSearchContext(expandedPrompt, retrievedSources);
      }

      const history = retryFromIndex === undefined ? messages : messages.slice(0, retryFromIndex + 1);
      const apiMessages = [
        { role: "system", content: systemPrompt },
        ...history
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => ({ role: m.role, content: m.content })),
        ...(retryFromIndex === undefined ? [{ role: "user", content: userMsgContent }] : []),
      ];

      const { content: assistantReply, resolvedModel } = await sendStreamingChat({
        model: modelToUse.id,
        messages: apiMessages,
        signal: controller.signal,
        onToken: (partialContent) => {
          setMessages((prev) => {
            const copy = [...prev];
            const lastIdx = copy.length - 1;
            if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
              copy[lastIdx] = { ...copy[lastIdx], content: partialContent, streaming: true };
            }
            return copy;
          });
        },
      });

      const matchedModel = MODELS.find((m) => m.id === resolvedModel) || modelToUse;

      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
          copy[lastIdx] = {
            ...copy[lastIdx],
            content: assistantReply,
            modelLabel: activeConv?.personaName || matchedModel.label,
            modelId: matchedModel.id,
            streaming: false,
            searching: false,
            sources: retrievedSources.length > 0 ? retrievedSources : undefined,
          };
        }
        return copy;
      });

      const savedAssistant = await addDoc(
        collection(supabase, "users", user.id, "conversations", convId, "messages"),
        {
          role: "assistant",
          content: assistantReply,
          modelLabel: activeConv?.personaName || matchedModel.label,
          modelId: matchedModel.id,
          ...(retrievedSources.length > 0 ? { sources: retrievedSources } : {}),
          createdAt: new Date().toISOString(),
        }
      );

      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
          copy[lastIdx] = { ...copy[lastIdx], id: savedAssistant.id };
        }
        return copy;
      });
    } catch (err: any) {
      const wasAborted = err?.name === "AbortError";
      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].role === "assistant") {
          const partial = copy[lastIdx].content;
          copy[lastIdx] = {
            ...copy[lastIdx],
            content: wasAborted
              ? partial || "_Generation stopped._"
              : err?.message || "Failed to receive response.",
            streaming: false,
            searching: false,
            failed: !wasAborted,
          };
        }
        return copy;
      });
    } finally {
      sendingRef.current = false;
      abortControllerRef.current = null;
      setSending(false);
    }
  };

  // Quick Action handlers
  const handleCopy = async (text: string) => {
    await Clipboard.setStringAsync(text);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    Alert.alert("Copied", "Copied to clipboard.");
  };

  const handleShareMessage = async (text: string) => {
    try {
      await Share.share({ message: text });
    } catch {
      // cancelled
    }
  };

  const handleExportThread = async () => {
    if (messages.length === 0) return;
    const title = activeConv?.title || "Manshverse Thread";
    const body = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .map((m) => `### ${m.role === "user" ? userName : m.modelLabel || "Manshverse"}\n\n${m.content}`)
      .join("\n\n---\n\n");
    try {
      await Share.share({ title, message: `# ${title}\n\n${body}` });
    } catch {
      // cancelled
    }
  };

  const retryAnswer = async (
    prompt: string,
    modelId: string | undefined,
    userIndex: number,
    images?: string[]
  ) => {
    const assistant = messages[userIndex + 1];
    if (assistant?.id && user?.id && activeConv?.id) {
      try {
        await deleteDoc(doc(supabase, "users", user.id, "conversations", activeConv.id, "messages", assistant.id));
      } catch {
        Alert.alert("Retry", "Could not replace the previous response. Try again in a moment.");
        return;
      }
    }
    setMessages((current) => current.slice(0, userIndex + 1));
    await sendChatMessage(prompt, modelId, userIndex, images);
  };

  const handleRemember = async (msg: Message) => {
    if (!user?.id) return;
    const text = msg.content.trim();
    if (!text) return;
    if (memories.some((m) => m.text.toLowerCase() === text.toLowerCase())) {
      Alert.alert("Memory", "Already saved in your memories.");
      return;
    }
    if (memories.length >= 30) {
      Alert.alert("Memory Limit", "You can save up to 30 memories.");
      return;
    }
    const next = [...memories, { id: `${Date.now()}-${Math.random()}`, text, createdAt: new Date().toISOString() }];
    await updateDoc(doc(supabase, "users", user.id), { memories: next });
    setMemories(next);
    Alert.alert("Saved", "Saved to your active memory.");
  };

  const handleAddMemory = async () => {
    if (!user?.id || !newMemoryText.trim()) return;
    const text = newMemoryText.trim();
    if (memories.length >= 30) {
      Alert.alert("Memory Limit", "You can save up to 30 memories.");
      return;
    }
    const next = [...memories, { id: `${Date.now()}-${Math.random()}`, text, createdAt: new Date().toISOString() }];
    await updateDoc(doc(supabase, "users", user.id), { memories: next });
    setMemories(next);
    setNewMemoryText("");
  };

  const handleDeleteMemory = async (memId: string) => {
    if (!user?.id) return;
    const next = memories.filter((m) => m.id !== memId);
    await updateDoc(doc(supabase, "users", user.id), { memories: next });
    setMemories(next);
  };

  const handleRate = async (msg: Message, rating: "up" | "down") => {
    if (!user?.id || !activeConv?.id || !msg.id) return;
    try {
      await updateDoc(doc(supabase, "users", user.id, "conversations", activeConv.id, "messages", msg.id), { rating });
      setMessages((current) => current.map((entry) => (entry.id === msg.id ? { ...entry, rating } : entry)));
    } catch {
      Alert.alert("Feedback", "Could not save your feedback. Try again.");
    }
  };

  const handleCreateArtifact = (msg: Message) => {
    router.push({
      pathname: "/artifacts",
      params: { content: msg.content, title: activeConv?.title || "Artifact Document" },
    });
  };

  const togglePinConversation = async (conv: Conversation) => {
    if (!user?.id) return;
    const nextPinned = !conv.pinned;
    await updateDoc(doc(supabase, "users", user.id, "conversations", conv.id), { pinned: nextPinned });
    setConversations((prev) => {
      const updated = prev.map((c) => (c.id === conv.id ? { ...c, pinned: nextPinned } : c));
      updated.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0));
      return updated;
    });
  };

  const deleteConversation = (conv: Conversation) => {
    if (!user?.id) return;
    setDeleteConvTarget(conv);
  };

  const confirmDeleteConversation = async () => {
    if (!user?.id || !deleteConvTarget) return;
    setDeletingConv(true);
    try {
      await deleteDoc(doc(supabase, "users", user.id, "conversations", deleteConvTarget.id));
      if (activeConv?.id === deleteConvTarget.id) {
        startNewChat();
      }
      setDeleteConvTarget(null);
    } catch {
      Alert.alert("Error", "Could not delete conversation.");
    } finally {
      setDeletingConv(false);
    }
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

  const filteredConversations = useMemo(() => {
    if (!searchQuery.trim()) return conversations;
    return conversations.filter((c) => c.title.toLowerCase().includes(searchQuery.toLowerCase()));
  }, [conversations, searchQuery]);

  const userName = dbUser?.name || user?.user_metadata?.display_name || user?.email?.split("@")[0] || "User";
  const userInitial = userName.charAt(0).toUpperCase();
  const personaAvatar = activeConv?.personaId ? getAvatarSource(activeConv.personaId) : undefined;

  return (
    <View style={styles.container}>
      <StarsBackground />

      {/* ── TOPBAR ── */}
      <View style={[styles.topbar, { paddingTop: Math.max(insets.top + 8, 20) }]}>
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={() => setSidebarOpen(true)}
          activeOpacity={0.7}
          accessibilityLabel="Open chat history"
        >
          <Ionicons name="menu-outline" size={22} color={THEME.colors.ink} />
        </TouchableOpacity>

        {activeConv?.personaName ? (
          <View style={styles.personaBanner}>
            {personaAvatar ? <Image source={personaAvatar} style={styles.personaBannerImg} /> : null}
            <Text style={styles.modelBtnText} numberOfLines={1}>
              {activeConv.personaName}
            </Text>
          </View>
        ) : (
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
        )}

        <View style={styles.topbarRight}>
          <TouchableOpacity
            style={styles.quotaPill}
            onPress={() => router.push("/upgrade")}
            activeOpacity={0.8}
          >
            <Text style={styles.quotaPillText}>
              {activeQuota.unlimited ? "∞" : `${activeQuota.used}/${activeQuota.limit}`}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconBtn}
            onPress={startNewChat}
            activeOpacity={0.7}
            accessibilityLabel="Start new chat"
          >
            <Ionicons name="add" size={22} color={THEME.colors.accent} />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── MAIN CONTENT ── */}
      <GestureDetector gesture={openDrawerGesture}>
        <View
          ref={chatAreaRef}
          onLayout={onContainerLayout}
          style={[styles.chatArea, Platform.OS === "android" && keyboardPad > 0 ? { paddingBottom: keyboardPad } : null]}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            keyboardVerticalOffset={0}
            style={styles.chatArea}
          >
          {messages.length === 0 ? (
            <ScrollView contentContainerStyle={styles.emptyContainer} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              <View style={styles.emptyContent}>
                <View style={styles.heroEmblem}>
                  <BrandMark size={52} bordered={false} />
                </View>

                <Text style={styles.heroGreeting}>
                  Hey {userName.split(" ")[0]}
                </Text>
                <Text style={styles.emptyTitle}>
                  What can I help with<Text style={styles.accentText}>?</Text>
                </Text>

                <View style={styles.promptGrid}>
                  {[
                    { icon: "globe-outline" as const, label: "Search the web", fill: "/search " },
                    { icon: "bulb-outline" as const, label: "Explain an idea", fill: "/explain " },
                    { icon: "code-slash-outline" as const, label: "Write or debug", fill: "/code " },
                    { icon: "grid-outline" as const, label: "Compare in a table", fill: "/compare " },
                  ].map((item) => (
                    <TouchableOpacity
                      key={item.label}
                      style={styles.promptPill}
                      onPress={() => {
                        setInput(item.fill);
                        inputRef.current?.focus();
                      }}
                      activeOpacity={0.78}
                    >
                      <Ionicons name={item.icon} size={15} color={THEME.colors.accent} />
                      <Text style={styles.promptPillText} numberOfLines={1}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </ScrollView>
          ) : (
            <FlatList
              ref={flatListRef}
              data={messages}
              keyExtractor={(item, idx) => item.id || `msg-${idx}`}
              contentContainerStyle={styles.messagesList}
              keyboardShouldPersistTaps="handled"
              scrollEventThrottle={100}
              onScroll={(e) => {
                const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                const distFromBottom = contentSize.height - (contentOffset.y + layoutMeasurement.height);
                setShowScrollDown(distFromBottom > 160);
              }}
              ListHeaderComponent={
                <View style={styles.threadIndex}>
                  <Text style={styles.threadMeta}>
                    THREAD / {(activeConv?.id || "DRAFT").slice(0, 6).toUpperCase()}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                    <Text style={styles.threadMeta}>
                      {messages.filter((message) => message.role !== "routing").length.toString().padStart(2, "0")}{" "}
                      ENTRIES
                    </Text>
                    <TouchableOpacity onPress={handleExportThread} hitSlop={8}>
                      <Text style={[styles.threadMeta, { color: THEME.colors.accent }]}>EXPORT ↗</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              }
              onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
              renderItem={({ item, index }) => {
                const isUser = item.role === "user";
                const { thinking, answer } = parseThinking(item.content);
                const { answer: cleanAnswer, questions } = parseArtifactQuestions(answer);

                return (
                  <View style={styles.msgWrapper}>
                    <View style={styles.msgHeader}>
                      <View
                        style={[
                          styles.msgAvatar,
                          isUser ? styles.msgAvatarUser : styles.msgAvatarAssistant,
                        ]}
                      >
                        {isUser ? (
                          <Text style={styles.msgAvatarText}>{userInitial}</Text>
                        ) : personaAvatar ? (
                          <Image source={personaAvatar} style={styles.personaMsgAvatar} />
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

                    <View style={[styles.msgBubble, isUser ? styles.msgBubbleUser : styles.msgBubbleAssistant]}>
                      {item.images && item.images.length > 0 ? (
                        <Image source={{ uri: item.images[0] }} style={styles.msgImage} />
                      ) : null}

                      {item.streaming && !item.content ? (
                        <View style={styles.thinkingBox}>
                          <ActivityIndicator color={THEME.colors.accent} size="small" />
                          <Text style={styles.thinkingText}>
                            {item.searching ? "Searching the live web…" : "Thinking with precision…"}
                          </Text>
                        </View>
                      ) : null}

                      {thinking ? (
                        <View style={styles.planBox}>
                          <View style={styles.planHeader}>
                            <AppIcon name="sparkles" size={13} color={THEME.colors.accent} />
                            <Text style={styles.planTitle}>Build plan & reasoning</Text>
                          </View>
                          <MathMarkdown content={thinking} />
                        </View>
                      ) : null}

                      {item.content ? (
                        <MathMarkdown content={cleanAnswer || item.content} isUser={isUser} />
                      ) : null}

                      {item.sources && item.sources.length > 0 && !item.streaming ? (
                        <View style={styles.sourcesBox}>
                          <Text style={styles.sourcesHeader}>SOURCES</Text>
                          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.sourcesRow}>
                            {item.sources.map((src: WebSource, sIdx: number) => (
                              <TouchableOpacity
                                key={`${src.url}-${sIdx}`}
                                style={styles.sourceCard}
                                onPress={() => WebBrowser.openBrowserAsync(src.url).catch(() => {})}
                                activeOpacity={0.8}
                              >
                                <Text style={styles.sourceDomain} numberOfLines={1}>
                                  [{sIdx + 1}] {src.domain}
                                </Text>
                                <Text style={styles.sourceTitle} numberOfLines={2}>
                                  {src.title}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>
                      ) : null}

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

                      {item.failed ? (
                        <View style={styles.failedBox}>
                          <Text style={styles.failedText}>This response did not complete. Retry to continue.</Text>
                        </View>
                      ) : null}
                    </View>

                    {!item.streaming && (
                      <View style={styles.actionsRow}>
                        <TouchableOpacity
                          style={styles.actionBtn}
                          onPress={() => handleCopy(item.content)}
                          accessibilityRole="button"
                          accessibilityLabel="Copy message"
                        >
                          <AppIcon name="copy" size={13} color={THEME.colors.muted} />
                          <Text style={styles.actionBtnText}>Copy</Text>
                        </TouchableOpacity>

                        {isUser ? (
                          <>
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() => {
                                setInput(item.content);
                                inputRef.current?.focus();
                              }}
                              accessibilityRole="button"
                              accessibilityLabel="Edit message"
                            >
                              <Ionicons name="pencil-outline" size={13} color={THEME.colors.muted} />
                              <Text style={styles.actionBtnText}>Edit</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() => handleRemember(item)}
                              accessibilityRole="button"
                              accessibilityLabel="Save to memory"
                            >
                              <AppIcon name="save" size={13} color={THEME.colors.muted} />
                              <Text style={styles.actionBtnText}>Remember</Text>
                            </TouchableOpacity>
                            {messages[index + 1]?.role === "assistant" &&
                            !messages[index + 1]?.streaming &&
                            !messages.slice(index + 2).some((entry) => entry.role === "user") ? (
                              <TouchableOpacity
                                style={[styles.actionBtn, styles.actionBtnAccent]}
                                onPress={() =>
                                  retryAnswer(item.content, messages[index + 1]?.modelId, index, item.images)
                                }
                                accessibilityRole="button"
                                accessibilityLabel="Retry answer"
                              >
                                <AppIcon name="refresh" size={13} color={THEME.colors.accent} />
                                <Text style={[styles.actionBtnText, { color: THEME.colors.ink }]}>
                                  Retry
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </>
                        ) : (
                          <>
                            {item.id ? (
                              <>
                                <TouchableOpacity
                                  style={styles.actionBtn}
                                  onPress={() => handleRate(item, "up")}
                                  accessibilityRole="button"
                                  accessibilityLabel="Rate helpful"
                                >
                                  <Ionicons
                                    name={item.rating === "up" ? "thumbs-up" : "thumbs-up-outline"}
                                    size={14}
                                    color={item.rating === "up" ? THEME.colors.accent : THEME.colors.muted}
                                  />
                                </TouchableOpacity>
                                <TouchableOpacity
                                  style={styles.actionBtn}
                                  onPress={() => handleRate(item, "down")}
                                  accessibilityRole="button"
                                  accessibilityLabel="Rate not helpful"
                                >
                                  <Ionicons
                                    name={item.rating === "down" ? "thumbs-down" : "thumbs-down-outline"}
                                    size={14}
                                    color={item.rating === "down" ? THEME.colors.accent : THEME.colors.muted}
                                  />
                                </TouchableOpacity>
                              </>
                            ) : null}
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() => handleCreateArtifact(item)}
                              accessibilityRole="button"
                              accessibilityLabel="Open in Artifacts Studio"
                            >
                              <AppIcon name="document" size={13} color={THEME.colors.muted} />
                              <Text style={styles.actionBtnText}>Artifact</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.actionBtn}
                              onPress={() => handleShareMessage(item.content)}
                              accessibilityRole="button"
                              accessibilityLabel="Share response"
                            >
                              <Ionicons name="share-outline" size={13} color={THEME.colors.muted} />
                              <Text style={styles.actionBtnText}>Share</Text>
                            </TouchableOpacity>

                            {messages[index - 1]?.role === "user" &&
                            !messages.slice(index + 1).some((entry) => entry.role === "user") ? (
                              <TouchableOpacity
                                style={styles.actionBtn}
                                onPress={() =>
                                  retryAnswer(
                                    messages[index - 1]?.content || "",
                                    item.modelId,
                                    index - 1,
                                    messages[index - 1]?.images
                                  )
                                }
                                accessibilityRole="button"
                                accessibilityLabel="Regenerate response"
                              >
                                <AppIcon name="refresh" size={13} color={THEME.colors.muted} />
                                <Text style={styles.actionBtnText}>Retry</Text>
                              </TouchableOpacity>
                            ) : null}
                          </>
                        )}
                      </View>
                    )}
                  </View>
                );
              }}
            />
          )}

          {/* ── SCROLL TO BOTTOM BUTTON ── */}
          {showScrollDown && messages.length > 0 ? (
            <TouchableOpacity
              style={styles.scrollBottomBtn}
              onPress={() => flatListRef.current?.scrollToEnd({ animated: true })}
              accessibilityRole="button"
              accessibilityLabel="Scroll to latest message"
              activeOpacity={0.85}
            >
              <Ionicons name="arrow-down" size={18} color={THEME.colors.ink} />
            </TouchableOpacity>
          ) : null}

          {/* ── SLASH COMMAND AUTOCOMPLETE ── */}
          {slashMatches.length > 0 ? (
            <View style={styles.slashTray}>
              {slashMatches.slice(0, 5).map((cmd) => (
                <TouchableOpacity
                  key={cmd.name}
                  style={styles.slashItem}
                  onPress={() => {
                    setInput(`/${cmd.name} `);
                    inputRef.current?.focus();
                  }}
                >
                  <Text style={styles.slashItemName}>/{cmd.name}</Text>
                  <Text style={styles.slashItemDesc} numberOfLines={1}>
                    {cmd.description}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          ) : null}

          {/* ── INPUT AREA ── */}
          <View style={[styles.inputArea, { paddingBottom: Math.max(insets.bottom > 0 ? 8 : 10, 10) }]}>
            {selectedImage ? (
              <View style={styles.imgPreview}>
                <Image source={{ uri: selectedImage }} style={styles.previewThumbnail} />
                <Text style={styles.previewText}>Image attached</Text>
                <TouchableOpacity onPress={() => setSelectedImage(null)} style={styles.removeImgBtn}>
                  <Ionicons name="close-circle" size={20} color="#fca5a5" />
                </TouchableOpacity>
              </View>
            ) : null}

            <View style={styles.inputPill}>
              <TouchableOpacity onPress={pickImage} style={styles.attachBtn} accessibilityLabel="Attach image">
                <Ionicons name="image-outline" size={20} color={THEME.colors.muted} />
              </TouchableOpacity>

              <TextInput
                ref={inputRef}
                style={styles.textInput}
                placeholder="Ask anything, or type / for commands..."
                placeholderTextColor="#777"
                accessibilityLabel="Message Manshverse"
                multiline
                value={input}
                onChangeText={setInput}
                maxLength={4000}
              />

              {sending ? (
                <TouchableOpacity
                  style={styles.stopBtn}
                  onPress={handleStopGenerating}
                  activeOpacity={0.8}
                  accessibilityLabel="Stop generating"
                >
                  <Ionicons name="stop" size={16} color={THEME.colors.error} />
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.sendBtn,
                    !input.trim() && !selectedImage ? styles.sendBtnDisabled : null,
                  ]}
                  disabled={!input.trim() && !selectedImage}
                  onPress={() => sendChatMessage()}
                  activeOpacity={0.8}
                  accessibilityLabel="Send message"
                >
                  <Ionicons name="arrow-up" size={19} color="#ffffff" />
                </TouchableOpacity>
              )}
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickChipsRow}
            >
              <TouchableOpacity
                style={[styles.quickChip, webSearch ? styles.quickChipActive : null]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setWebSearch(!webSearch);
                }}
              >
                <Ionicons
                  name="globe-outline"
                  size={13}
                  color={webSearch ? "#ffffff" : THEME.colors.muted}
                />
                <Text style={[styles.quickChipText, webSearch ? styles.quickChipTextActive : null]}>
                  Web Search
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickChip, responseStyle !== "balanced" ? styles.quickChipActive : null]}
                onPress={() => setStyleSheetOpen(true)}
              >
                <Ionicons
                  name="options-outline"
                  size={13}
                  color={responseStyle !== "balanced" ? "#ffffff" : THEME.colors.muted}
                />
                <Text style={[styles.quickChipText, responseStyle !== "balanced" ? styles.quickChipTextActive : null]}>
                  {RESPONSE_STYLES.find((s) => s.id === responseStyle)?.label || "Balanced"}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickChip, shadowMode ? styles.quickChipActive : null]}
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {});
                  setShadowMode(!shadowMode);
                }}
              >
                <AppIcon name="eye" size={12} color={shadowMode ? "#ffffff" : THEME.colors.muted} />
                <Text style={[styles.quickChipText, shadowMode ? styles.quickChipTextActive : null]}>
                  Shadow Mode
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.quickChip, memoryEnabled ? styles.quickChipActive : null]}
                onPress={() => setMemoryModalOpen(true)}
              >
                <AppIcon name="save" size={12} color={memoryEnabled ? "#ffffff" : THEME.colors.muted} />
                <Text style={[styles.quickChipText, memoryEnabled ? styles.quickChipTextActive : null]}>
                  Memory ({memories.length})
                </Text>
              </TouchableOpacity>

              <TouchableOpacity style={styles.quickChip} onPress={() => router.push("/personas")}>
                <AppIcon name="mask" size={12} color={THEME.colors.muted} />
                <Text style={styles.quickChipText}>Personas</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
          </KeyboardAvoidingView>
        </View>
      </GestureDetector>

      {/* ── RESPONSE STYLE SHEET ── */}
      <Modal visible={styleSheetOpen} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setStyleSheetOpen(false)}
        >
          <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom + 16, 28) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Response Style</Text>
            {RESPONSE_STYLES.map((s) => {
              const active = responseStyle === s.id;
              return (
                <TouchableOpacity
                  key={s.id}
                  style={[styles.modelOption, active ? styles.modelOptionActive : null]}
                  onPress={() => {
                    setResponseStyle(s.id);
                    setStyleSheetOpen(false);
                  }}
                >
                  <View style={styles.modelOptionLeft}>
                    <View
                      style={[
                        styles.modelDot,
                        { backgroundColor: active ? THEME.colors.accent : "#555" },
                      ]}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modelOptionName}>{s.label}</Text>
                      <Text style={styles.modelOptionDesc}>{s.desc}</Text>
                    </View>
                  </View>
                  {active ? <Ionicons name="checkmark" size={18} color={THEME.colors.accent} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── IMAGE ATTACHMENT SHEET ── */}
      <Modal visible={attachSheetOpen} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setAttachSheetOpen(false)}
        >
          <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom + 16, 28) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Add Visual Context</Text>
            <Text style={styles.attachSubtitle}>Attach a photo or screenshot to analyze with Vision</Text>

            <TouchableOpacity
              style={styles.attachOption}
              activeOpacity={0.8}
              onPress={() => {
                setAttachSheetOpen(false);
                setTimeout(() => void launchImagePicker("library"), 150);
              }}
            >
              <View style={styles.attachOptionIcon}>
                <Ionicons name="images-outline" size={20} color={THEME.colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.attachOptionTitle}>Photo Library</Text>
                <Text style={styles.attachOptionDesc}>Choose an image or screenshot from your gallery</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={THEME.colors.quiet} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachOption}
              activeOpacity={0.8}
              onPress={() => {
                setAttachSheetOpen(false);
                setTimeout(() => void launchImagePicker("camera"), 150);
              }}
            >
              <View style={styles.attachOptionIcon}>
                <Ionicons name="camera-outline" size={20} color={THEME.colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.attachOptionTitle}>Take Photo</Text>
                <Text style={styles.attachOptionDesc}>Capture notes, equations, or objects directly</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={THEME.colors.quiet} />
            </TouchableOpacity>

            <TouchableOpacity style={styles.attachCancelBtn} onPress={() => setAttachSheetOpen(false)}>
              <Text style={styles.attachCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── MODEL SELECTION BOTTOM SHEET ── */}
      <Modal visible={modelSheetOpen} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModelSheetOpen(false)}
        >
          <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom + 16, 32) }]}>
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
                    <View style={{ flex: 1 }}>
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
                  {isSelected ? <Ionicons name="checkmark" size={18} color={THEME.colors.accent} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── MEMORY MANAGER MODAL ── */}
      <Modal visible={memoryModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.sheetContent, { maxHeight: "82%", paddingBottom: Math.max(insets.bottom + 16, 28) }]}>
            <View style={styles.sheetHandle} />
            <View style={styles.memHeader}>
              <View>
                <Text style={styles.sheetTitle}>Memory Manager</Text>
                <Text style={styles.memSubtitle}>{memories.length} / 30 saved context notes</Text>
              </View>
              <View style={styles.memToggleRow}>
                <Text style={styles.memToggleLabel}>{memoryEnabled ? "Active" : "Paused"}</Text>
                <Switch
                  value={memoryEnabled}
                  onValueChange={setMemoryEnabled}
                  trackColor={{ false: "#333", true: THEME.colors.accentBorder }}
                  thumbColor={memoryEnabled ? THEME.colors.accent : "#888"}
                />
              </View>
            </View>

            <View style={styles.memAddRow}>
              <TextInput
                style={styles.memInput}
                placeholder="Add a fact or preference to remember..."
                placeholderTextColor="#666"
                value={newMemoryText}
                onChangeText={setNewMemoryText}
              />
              <TouchableOpacity style={styles.memAddBtn} onPress={handleAddMemory}>
                <Text style={styles.memAddBtnText}>Add</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 300 }}>
              {memories.length === 0 ? (
                <Text style={styles.emptyConvText}>
                  No memories saved yet. Add one above or tap &quot;Remember&quot; under any prompt.
                </Text>
              ) : (
                memories.map((m) => (
                  <View key={m.id} style={styles.memRow}>
                    <Text style={styles.memText}>{m.text}</Text>
                    <TouchableOpacity onPress={() => handleDeleteMemory(m.id)} hitSlop={8}>
                      <Ionicons name="trash-outline" size={16} color={THEME.colors.error} />
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>

            <TouchableOpacity style={styles.memCloseBtn} onPress={() => setMemoryModalOpen(false)}>
              <Text style={styles.memCloseBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── CONVERSATIONS SIDEBAR DRAWER ── */}
      <Modal visible={sidebarOpen} transparent animationType="fade">
        <View style={styles.drawerOverlay}>
          <View
            style={[
              styles.drawerContainer,
              {
                paddingTop: Math.max(insets.top + 10, 24),
                paddingBottom: Math.max(insets.bottom + 12, 20),
              },
            ]}
          >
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

            <TouchableOpacity style={styles.newThoughtBtn} onPress={startNewChat}>
              <Ionicons name="add" size={18} color="#ffffff" />
              <Text style={styles.newThoughtBtnText}>New thought</Text>
            </TouchableOpacity>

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
                  router.push("/(tabs)/artifacts");
                }}
              >
                <AppIcon name="document" size={15} color="#67e8f9" />
                <Text style={styles.drawerLinkText}>Artifacts Studio</Text>
              </TouchableOpacity>
            </View>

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
                      <View style={{ flex: 1, marginRight: 6 }}>
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                          {c.pinned ? (
                            <Ionicons name="pin" size={11} color={THEME.colors.accent} />
                          ) : null}
                          <Text
                            style={[styles.convTitle, isActive ? styles.convTitleActive : null]}
                            numberOfLines={1}
                          >
                            {c.title || "Untitled Thought"}
                          </Text>
                        </View>
                        <Text style={styles.convMeta}>{c.model || "Mansh Mode"}</Text>
                      </View>

                      <TouchableOpacity
                        onPress={() => setConvMenuConv(c)}
                        style={styles.convMoreBtn}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Options for ${c.title || "conversation"}`}
                      >
                        <Ionicons name="ellipsis-horizontal" size={18} color={THEME.colors.muted} />
                      </TouchableOpacity>
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>

            <View style={styles.drawerFooter}>
              <TouchableOpacity
                style={styles.upgradeCard}
                onPress={() => {
                  setSidebarOpen(false);
                  router.push("/upgrade");
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <Text style={styles.upgradePlanName}>{userPlan.toUpperCase()} PLAN</Text>
                  <Text style={styles.upgradeLink}>
                    {activeQuota.unlimited
                      ? "Unlimited"
                      : `${activeQuota.used}/${activeQuota.limit} today · Upgrade ↗`}
                  </Text>
                </View>
                <View style={styles.progressBar}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        width: activeQuota.unlimited
                          ? "100%"
                          : `${Math.min(100, (activeQuota.used / Math.max(1, activeQuota.limit)) * 100)}%`,
                      },
                    ]}
                  />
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
          <TouchableOpacity style={styles.drawerBackdrop} onPress={() => setSidebarOpen(false)} />
        </View>
      </Modal>

      {/* ── THREAD ACTIONS SHEET ── */}
      <Modal visible={Boolean(convMenuConv)} transparent animationType="slide">
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setConvMenuConv(null)}
        >
          <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom + 16, 28) }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle} numberOfLines={1}>
              {convMenuConv?.title || "Untitled Thought"}
            </Text>

            <TouchableOpacity
              style={styles.attachOption}
              onPress={() => {
                const target = convMenuConv;
                setConvMenuConv(null);
                if (target) void togglePinConversation(target);
              }}
            >
              <View style={styles.attachOptionIcon}>
                <Ionicons name={convMenuConv?.pinned ? "pin" : "pin-outline"} size={18} color={THEME.colors.accent} />
              </View>
              <Text style={styles.attachOptionTitle}>
                {convMenuConv?.pinned ? "Unpin conversation" : "Pin to top"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.attachOption}
              onPress={() => {
                const target = convMenuConv;
                setConvMenuConv(null);
                if (target) {
                  setEditingConv(target);
                  setRenameText(target.title);
                  setRenameModalOpen(true);
                }
              }}
            >
              <View style={styles.attachOptionIcon}>
                <Ionicons name="pencil-outline" size={18} color={THEME.colors.ink} />
              </View>
              <Text style={styles.attachOptionTitle}>Rename conversation</Text>
            </TouchableOpacity>

              <TouchableOpacity
                style={[styles.attachOption, { borderColor: THEME.colors.errorBorder }]}
                onPress={() => {
                  const target = convMenuConv;
                  setConvMenuConv(null);
                  if (target) deleteConversation(target);
                }}
              >
              <View style={[styles.attachOptionIcon, { backgroundColor: THEME.colors.errorBg, borderColor: THEME.colors.errorBorder }]}>
                <Ionicons name="trash-outline" size={18} color={THEME.colors.error} />
              </View>
              <Text style={[styles.attachOptionTitle, { color: THEME.colors.error }]}>Delete conversation</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* ── DELETE CONVERSATION CONFIRMATION ── */}
      <ConfirmDialog
        visible={Boolean(deleteConvTarget)}
        title="Delete Conversation"
        message={`Delete "${deleteConvTarget?.title || "Untitled Thought"}"? This removes all messages in this thread.`}
        confirmLabel="Delete"
        loading={deletingConv}
        onCancel={() => setDeleteConvTarget(null)}
        onConfirm={() => void confirmDeleteConversation()}
      />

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
              <TouchableOpacity style={styles.renameCancelBtn} onPress={() => setRenameModalOpen(false)}>
                <Text style={styles.renameCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.renameSaveBtn} onPress={saveRenameConversation}>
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
  container: { flex: 1, backgroundColor: THEME.colors.bg },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: THEME.colors.bg,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.border,
    zIndex: 10,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    alignItems: "center",
    justifyContent: "center",
  },
  modelBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 14,
    minHeight: 40,
    maxWidth: 185,
  },
  personaBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    minHeight: 40,
    maxWidth: 195,
  },
  personaBannerImg: { width: 22, height: 22, borderRadius: 11 },
  modelAccentDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: THEME.colors.accent },
  modelBtnText: { fontFamily: THEME.fonts.bold, fontSize: 13, color: THEME.colors.ink },
  topbarRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  quotaPill: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 10,
    minHeight: 40,
    justifyContent: "center",
  },
  quotaPillText: { fontFamily: THEME.fonts.mono, fontSize: 11, color: THEME.colors.inkSoft },
  chatArea: { flex: 1, minHeight: 0 },
  emptyContainer: { flexGrow: 1, justifyContent: "center", paddingHorizontal: 22, paddingVertical: 24 },
  emptyContent: { width: "100%", maxWidth: 440, alignSelf: "center", alignItems: "center" },
  heroEmblem: {
    width: 68,
    height: 68,
    borderRadius: 20,
    backgroundColor: "#000",
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  heroGreeting: {
    fontFamily: THEME.fonts.medium,
    fontSize: 13.5,
    color: THEME.colors.muted,
    marginBottom: 6,
  },
  emptyTitle: {
    fontFamily: THEME.fonts.extraBold,
    fontSize: 28,
    lineHeight: 34,
    color: THEME.colors.ink,
    letterSpacing: -0.5,
    textAlign: "center",
    marginBottom: 24,
  },
  accentText: { color: THEME.colors.accent },
  promptGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 10,
    width: "100%",
  },
  promptPill: {
    width: "48%",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  promptPillText: {
    flex: 1,
    fontFamily: THEME.fonts.medium,
    fontSize: 13,
    color: THEME.colors.inkSoft,
  },
  messagesList: { padding: 16, paddingBottom: 24 },
  threadIndex: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
    paddingBottom: 10,
    marginBottom: 18,
  },
  threadMeta: { fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1, color: THEME.colors.quiet },
  msgWrapper: { marginBottom: 20 },
  msgHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  msgAvatar: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  msgAvatarUser: { backgroundColor: THEME.colors.surfaceRaised, borderWidth: 1, borderColor: THEME.colors.borderStrong },
  msgAvatarAssistant: { backgroundColor: "#000" },
  personaMsgAvatar: { width: 24, height: 24, borderRadius: 12 },
  msgAvatarText: { fontFamily: THEME.fonts.bold, fontSize: 11, color: "#fff" },
  msgAuthor: { fontFamily: THEME.fonts.bold, fontSize: 12.5 },
  msgAuthorUser: { color: THEME.colors.inkSoft },
  msgAuthorAssistant: { color: THEME.colors.accent },
  shadowBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: THEME.colors.warningBg,
    borderWidth: 1,
    borderColor: THEME.colors.warningBorder,
    borderRadius: THEME.radii.xs,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  shadowBadgeText: { fontFamily: THEME.fonts.bold, fontSize: 9.5, color: THEME.colors.warning },
  msgBubble: { borderRadius: THEME.radii.md, padding: 13 },
  msgBubbleUser: { backgroundColor: THEME.colors.surfaceRaised, borderWidth: 1, borderColor: THEME.colors.border },
  msgBubbleAssistant: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.borderSubtle },
  msgImage: { width: "100%", height: 200, borderRadius: THEME.radii.sm, marginBottom: 10, resizeMode: "cover" },
  thinkingBox: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  thinkingText: { fontFamily: THEME.fonts.medium, fontSize: 13, color: THEME.colors.muted },
  planBox: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    padding: 10,
    marginBottom: 10,
  },
  planHeader: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 6 },
  planTitle: { fontFamily: THEME.fonts.bold, fontSize: 11.5, color: THEME.colors.accent },
  mcqContainer: { marginTop: 12, gap: 10 },
  mcqHeader: { fontFamily: THEME.fonts.mono, fontSize: 10, letterSpacing: 1, color: THEME.colors.accent },
  mcqQuestionBox: { gap: 6 },
  mcqQuestionText: { fontFamily: THEME.fonts.semiBold, fontSize: 13, color: "#fff" },
  mcqOptionsRow: { gap: 6 },
  mcqOptionBtn: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  mcqOptionText: { fontFamily: THEME.fonts.medium, fontSize: 12.5, color: THEME.colors.ink },
  failedBox: {
    marginTop: 8,
    backgroundColor: THEME.colors.errorBg,
    borderWidth: 1,
    borderColor: THEME.colors.errorBorder,
    borderRadius: THEME.radii.sm,
    padding: 9,
  },
  failedText: { fontFamily: THEME.fonts.medium, fontSize: 12, color: THEME.colors.error },
  sourcesBox: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
  },
  sourcesHeader: {
    fontFamily: THEME.fonts.mono,
    fontSize: 9.5,
    letterSpacing: 1.2,
    color: THEME.colors.accent,
    marginBottom: 8,
  },
  sourcesRow: { gap: 8, paddingRight: 6 },
  sourceCard: {
    width: 175,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    padding: 10,
  },
  sourceDomain: {
    fontFamily: THEME.fonts.mono,
    fontSize: 9.5,
    color: THEME.colors.accent,
    marginBottom: 4,
  },
  sourceTitle: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 12,
    lineHeight: 16,
    color: THEME.colors.ink,
  },
  actionsRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8, marginTop: 10 },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
  },
  actionBtnAccent: {
    borderColor: THEME.colors.accentBorder,
    backgroundColor: THEME.colors.accentMuted,
  },
  actionBtnText: { fontFamily: THEME.fonts.medium, fontSize: 12, color: THEME.colors.muted },
  scrollBottomBtn: {
    position: "absolute",
    right: 18,
    bottom: 118,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 15,
    elevation: 4,
  },
  slashTray: {
    marginHorizontal: 14,
    marginBottom: 6,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    borderRadius: THEME.radii.md,
    overflow: "hidden",
  },
  slashItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
  },
  slashItemName: { fontFamily: THEME.fonts.bold, fontSize: 12.5, color: THEME.colors.accent, width: 92 },
  slashItemDesc: { flex: 1, fontFamily: THEME.fonts.regular, fontSize: 12, color: THEME.colors.muted },
  inputArea: {
    borderTopWidth: 1,
    borderTopColor: THEME.colors.borderSubtle,
    backgroundColor: THEME.colors.bg,
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  imgPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    padding: 8,
    marginBottom: 8,
  },
  previewThumbnail: { width: 40, height: 40, borderRadius: 6 },
  previewText: { flex: 1, fontFamily: THEME.fonts.medium, fontSize: 12.5, color: THEME.colors.ink },
  removeImgBtn: { padding: 4 },
  inputPill: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  attachBtn: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  textInput: {
    flex: 1,
    fontFamily: THEME.fonts.regular,
    fontSize: 15,
    color: "#fff",
    minHeight: 40,
    maxHeight: 120,
    paddingVertical: 8,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  sendBtnDisabled: { opacity: 0.4 },
  stopBtn: {
    width: 40,
    height: 40,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.errorBg,
    borderWidth: 1,
    borderColor: THEME.colors.errorBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipsRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 10, paddingBottom: 2 },
  quickChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 36,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  quickChipActive: { backgroundColor: THEME.colors.accent, borderColor: THEME.colors.accentHover },
  quickChipText: { fontFamily: THEME.fonts.semiBold, fontSize: 12, color: THEME.colors.muted },
  quickChipTextActive: { color: "#ffffff" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.72)", justifyContent: "flex-end" },
  sheetContent: {
    backgroundColor: THEME.colors.surface,
    borderTopLeftRadius: THEME.radii.lg,
    borderTopRightRadius: THEME.radii.lg,
    borderTopWidth: 1,
    borderColor: THEME.colors.border,
    padding: 20,
  },
  sheetHandle: { width: 38, height: 4, borderRadius: 2, backgroundColor: "#444", alignSelf: "center", marginBottom: 16 },
  sheetTitle: { fontFamily: THEME.fonts.bold, fontSize: 16, color: "#fff", marginBottom: 12 },
  attachSubtitle: { fontFamily: THEME.fonts.regular, fontSize: 12.5, color: THEME.colors.muted, marginTop: -8, marginBottom: 16 },
  attachOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.md,
    padding: 14,
    marginBottom: 10,
  },
  attachOptionIcon: {
    width: 40,
    height: 40,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.accentMuted,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
    alignItems: "center",
    justifyContent: "center",
  },
  attachOptionTitle: { fontFamily: THEME.fonts.bold, fontSize: 14, color: THEME.colors.ink },
  attachOptionDesc: { fontFamily: THEME.fonts.regular, fontSize: 12, color: THEME.colors.muted, marginTop: 2 },
  attachCancelBtn: {
    marginTop: 4,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: THEME.radii.sm,
    paddingVertical: 12,
    alignItems: "center",
  },
  attachCancelText: { fontFamily: THEME.fonts.semiBold, fontSize: 13.5, color: THEME.colors.muted },
  modelOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: THEME.radii.sm,
    marginBottom: 6,
  },
  modelOptionActive: { backgroundColor: THEME.colors.accentMuted },
  modelOptionLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  modelDot: { width: 8, height: 8, borderRadius: 4 },
  modelOptionName: { fontFamily: THEME.fonts.bold, fontSize: 14, color: THEME.colors.ink },
  modelOptionDesc: { fontFamily: THEME.fonts.regular, fontSize: 11.5, color: THEME.colors.muted, marginTop: 2 },
  visionBadge: {
    backgroundColor: THEME.colors.accentMuted,
    borderColor: THEME.colors.accentBorder,
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  visionBadgeText: { fontFamily: THEME.fonts.bold, fontSize: 9.5, color: THEME.colors.accent },
  memHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  memSubtitle: { fontFamily: THEME.fonts.mono, fontSize: 10.5, color: THEME.colors.quiet, marginTop: -8 },
  memToggleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  memToggleLabel: { fontFamily: THEME.fonts.semiBold, fontSize: 12, color: THEME.colors.ink },
  memAddRow: { flexDirection: "row", gap: 8, marginBottom: 12 },
  memInput: {
    flex: 1,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: THEME.fonts.regular,
    fontSize: 13,
    color: "#fff",
  },
  memAddBtn: {
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  memAddBtnText: { fontFamily: THEME.fonts.bold, fontSize: 12.5, color: "#ffffff" },
  memRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderWidth: 1,
    borderColor: THEME.colors.borderSubtle,
    borderRadius: THEME.radii.sm,
    padding: 11,
    marginBottom: 8,
  },
  memText: { flex: 1, fontFamily: THEME.fonts.regular, fontSize: 13, lineHeight: 18, color: THEME.colors.ink },
  memCloseBtn: {
    marginTop: 12,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    paddingVertical: 11,
    alignItems: "center",
  },
  memCloseBtnText: { fontFamily: THEME.fonts.bold, fontSize: 13, color: "#fff" },
  drawerOverlay: { flex: 1, flexDirection: "row", backgroundColor: "rgba(0, 0, 0, 0.75)" },
  drawerContainer: {
    width: "84%",
    maxWidth: 340,
    backgroundColor: THEME.colors.panel,
    borderRightWidth: 1,
    borderRightColor: THEME.colors.border,
    paddingHorizontal: 16,
  },
  drawerBackdrop: { flex: 1 },
  drawerHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  drawerBrandText: { fontFamily: THEME.fonts.bold, fontSize: 18, color: "#fff", letterSpacing: -0.5 },
  closeDrawerBtn: { padding: 4 },
  searchWrapper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontFamily: THEME.fonts.regular, fontSize: 13, color: "#fff", padding: 0 },
  newThoughtBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: THEME.colors.accent,
    borderRadius: THEME.radii.sm,
    paddingVertical: 10,
    marginBottom: 14,
  },
  newThoughtBtnText: { fontFamily: THEME.fonts.bold, fontSize: 13, color: "#ffffff" },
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
  drawerLinkText: { fontFamily: THEME.fonts.semiBold, fontSize: 12.5, color: THEME.colors.ink },
  historySectionLabel: {
    fontFamily: THEME.fonts.mono,
    fontSize: 10,
    letterSpacing: 1.4,
    color: THEME.colors.quiet,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  convList: { flex: 1 },
  emptyConvText: { fontFamily: THEME.fonts.regular, fontSize: 12, color: THEME.colors.muted, padding: 10 },
  convItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 54,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: THEME.radii.sm,
    marginBottom: 4,
  },
  convItemActive: {
    backgroundColor: THEME.colors.accentMuted,
    borderWidth: 1,
    borderColor: THEME.colors.accentBorder,
  },
  convTitle: { fontFamily: THEME.fonts.medium, fontSize: 13.5, color: THEME.colors.muted, flexShrink: 1 },
  convTitleActive: { fontFamily: THEME.fonts.bold, color: "#ffffff" },
  convMeta: { fontFamily: THEME.fonts.regular, fontSize: 11, color: "#666", marginTop: 3 },
  convMoreBtn: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
  drawerFooter: { borderTopWidth: 1, borderTopColor: THEME.colors.borderSubtle, paddingTop: 12, gap: 10 },
  upgradeCard: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    padding: 10,
  },
  upgradePlanName: { fontFamily: THEME.fonts.bold, fontSize: 11, color: THEME.colors.accent },
  upgradeLink: { fontFamily: THEME.fonts.bold, fontSize: 10.5, color: THEME.colors.accent },
  progressBar: { height: 4, backgroundColor: THEME.colors.border, borderRadius: 2, marginTop: 6, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: THEME.colors.accent },
  drawerUserRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 4 },
  drawerAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  drawerAvatarText: { fontFamily: THEME.fonts.bold, fontSize: 12, color: "#fff" },
  drawerUserName: { fontFamily: THEME.fonts.bold, fontSize: 13, color: "#fff" },
  drawerUserEmail: { fontFamily: THEME.fonts.regular, fontSize: 11, color: "#777" },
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
    borderRadius: THEME.radii.md,
    padding: 20,
  },
  renameTitle: { fontFamily: THEME.fonts.bold, fontSize: 16, color: "#fff", marginBottom: 14 },
  renameInput: {
    backgroundColor: THEME.colors.surfaceSubtle,
    borderColor: THEME.colors.borderSubtle,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    padding: 12,
    fontFamily: THEME.fonts.regular,
    fontSize: 14,
    color: "#fff",
    marginBottom: 18,
  },
  renameActions: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  renameCancelBtn: { paddingVertical: 8, paddingHorizontal: 14 },
  renameCancelText: { fontFamily: THEME.fonts.medium, fontSize: 13, color: THEME.colors.muted },
  renameSaveBtn: { backgroundColor: THEME.colors.accent, paddingVertical: 8, paddingHorizontal: 16, borderRadius: 6 },
  renameSaveText: { fontFamily: THEME.fonts.bold, fontSize: 13, color: "#ffffff" },
});
