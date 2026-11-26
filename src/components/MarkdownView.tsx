import React, { useState } from "react";
import { View, Text, TouchableOpacity, ScrollView, StyleSheet, Platform } from "react-native";
import Markdown from "react-native-markdown-display";
import * as Clipboard from "expo-clipboard";
import { Ionicons } from "@expo/vector-icons";
import { THEME } from "../lib/theme";

interface MarkdownViewProps {
  content: string;
  isUser?: boolean;
}

export const fixLatex = (val: string) => {
  return (
    val
      ?.replace(/\\\[/g, "\n$$\n")
      ?.replace(/\\\]/g, "\n$$\n")
      ?.replace(/\\\(/g, "$")
      ?.replace(/\\\)/g, "$")
      ?.trim() || ""
  );
};

export const parseThinking = (value: string) => {
  const artifactPlan = value?.match(/<artifact-plan>([\s\S]*?)<\/artifact-plan>/i)?.[1]?.trim() || null;
  const think = value?.match(/<think>([\s\S]*?)<\/think>/i)?.[1]?.trim() || null;
  const answer = String(value || "")
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<artifact-plan>[\s\S]*?<\/artifact-plan>/gi, "")
    .trim();
  return { thinking: artifactPlan || think, answer };
};

export const parseArtifactQuestions = (content: string) => {
  const questions: { question: string; options: string[] }[] = [];
  const answer = String(content || "")
    .replace(/\[\[MCQ:\s*([^|\]]+?)\s*\|\s*([^\]]+)\]\]/g, (_match, question, choices) => {
      const options = choices
        .split("|")
        .map((option: string) => option.trim())
        .filter(Boolean);
      if (options.length >= 2) questions.push({ question: question.trim(), options });
      return "";
    })
    .trim();
  return { answer, questions };
};

function CopyableCodeBlock({ code, language }: { code: string; language?: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await Clipboard.setStringAsync(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <View style={codeStyles.container}>
      <View style={codeStyles.header}>
        <Text style={codeStyles.langText}>{(language || "code").toUpperCase()}</Text>
        <TouchableOpacity onPress={handleCopy} style={codeStyles.copyBtn} hitSlop={8}>
          <Ionicons
            name={copied ? "checkmark" : "copy-outline"}
            size={13}
            color={copied ? THEME.colors.success : THEME.colors.muted}
          />
          <Text style={[codeStyles.copyText, copied && { color: THEME.colors.success }]}>
            {copied ? "Copied" : "Copy"}
          </Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={codeStyles.scroll}>
        <Text selectable style={codeStyles.codeText}>
          {code}
        </Text>
      </ScrollView>
    </View>
  );
}

const codeStyles = StyleSheet.create({
  container: {
    backgroundColor: "#080808",
    borderColor: THEME.colors.border,
    borderWidth: 1,
    borderRadius: THEME.radii.sm,
    marginVertical: 8,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: "#0e0e0e",
    borderBottomWidth: 1,
    borderBottomColor: THEME.colors.borderSubtle,
  },
  langText: {
    fontFamily: THEME.fonts.mono,
    fontSize: 10,
    letterSpacing: 1,
    color: THEME.colors.quiet,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  copyText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 11,
    color: THEME.colors.muted,
  },
  scroll: {
    padding: 12,
  },
  codeText: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    fontSize: 12.5,
    lineHeight: 19,
    color: "#f0eee3",
  },
});

const rules = {
  fence: (node: any) => {
    const code = String(node.content || "").replace(/\n$/, "");
    const lang = node.sourceInfo ? String(node.sourceInfo).trim().split(/\s+/)[0] : "";
    return <CopyableCodeBlock key={node.key} code={code} language={lang} />;
  },
  code_block: (node: any) => {
    const code = String(node.content || "").replace(/\n$/, "");
    return <CopyableCodeBlock key={node.key} code={code} />;
  },
  table: (node: any, children: any) => (
    <ScrollView
      key={node.key}
      horizontal
      showsHorizontalScrollIndicator
      style={tableStyles.scroll}
      contentContainerStyle={tableStyles.scrollContent}
    >
      <View style={tableStyles.table}>{children}</View>
    </ScrollView>
  ),
};

const tableStyles = StyleSheet.create({
  scroll: {
    marginVertical: 8,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: THEME.radii.sm,
    backgroundColor: "#080808",
  },
  scrollContent: {
    flexGrow: 1,
  },
  table: {
    minWidth: "100%",
  },
});

export default function MarkdownView({ content, isUser = false }: MarkdownViewProps) {
  const cleaned = fixLatex(content);

  const markdownStyles = {
    body: {
      color: isUser ? "#e4e0ea" : THEME.colors.ink,
      fontFamily: THEME.fonts.regular,
      fontSize: 14.5,
      lineHeight: 23,
    },
    heading1: {
      color: "#ffffff",
      fontFamily: THEME.fonts.bold,
      fontSize: 20,
      lineHeight: 27,
      marginVertical: 10,
    },
    heading2: {
      color: "#ffffff",
      fontFamily: THEME.fonts.bold,
      fontSize: 17.5,
      lineHeight: 24,
      marginVertical: 8,
    },
    heading3: {
      color: "#ffffff",
      fontFamily: THEME.fonts.semiBold,
      fontSize: 15.5,
      lineHeight: 22,
      marginVertical: 6,
    },
    paragraph: {
      marginTop: 0,
      marginBottom: 8,
    },
    link: {
      color: THEME.colors.accent,
      fontFamily: THEME.fonts.semiBold,
      textDecorationLine: "underline" as const,
    },
    code_inline: {
      backgroundColor: "#111111",
      borderColor: THEME.colors.border,
      borderWidth: 1,
      borderRadius: 4,
      color: "#f28b93",
      fontSize: 12.5,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    blockquote: {
      backgroundColor: "rgba(176, 28, 40, 0.08)",
      borderLeftColor: THEME.colors.accent,
      borderLeftWidth: 3,
      paddingHorizontal: 12,
      paddingVertical: 4,
      marginVertical: 8,
    },
    bullet_list: {
      marginVertical: 4,
    },
    ordered_list: {
      marginVertical: 4,
    },
    list_item: {
      flexDirection: "row" as const,
      marginVertical: 2,
    },
    table: {
      borderWidth: 0,
    },
    thead: {
      backgroundColor: "#111111",
    },
    tr: {
      flexDirection: "row" as const,
      borderBottomWidth: 1,
      borderBottomColor: THEME.colors.borderSubtle,
    },
    th: {
      minWidth: 110,
      flex: 1,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontFamily: THEME.fonts.bold,
      fontSize: 12.5,
      color: THEME.colors.accent,
      borderRightWidth: 1,
      borderRightColor: THEME.colors.borderSubtle,
    },
    td: {
      minWidth: 110,
      flex: 1,
      paddingHorizontal: 12,
      paddingVertical: 9,
      fontFamily: THEME.fonts.regular,
      fontSize: 13,
      lineHeight: 19,
      color: THEME.colors.ink,
      borderRightWidth: 1,
      borderRightColor: THEME.colors.borderSubtle,
    },
    hr: {
      backgroundColor: THEME.colors.border,
      height: 1,
      marginVertical: 12,
    },
  };

  return (
    <View style={{ width: "100%" }}>
      <Markdown style={markdownStyles} rules={rules}>
        {cleaned}
      </Markdown>
    </View>
  );
}
