import React from "react";
import { View, StyleSheet, Platform } from "react-native";
import Markdown from "react-native-markdown-display";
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

export default function MarkdownView({ content, isUser = false }: MarkdownViewProps) {
  const cleaned = fixLatex(content);

  const markdownStyles = {
    body: {
      color: isUser ? "#ded8e6" : THEME.colors.ink,
      fontFamily: THEME.fonts.regular,
      fontSize: 14.5,
      lineHeight: 23,
    },
    heading1: {
      color: "#ffffff",
      fontFamily: THEME.fonts.bold,
      fontSize: 21,
      lineHeight: 28,
      marginVertical: 10,
    },
    heading2: {
      color: "#ffffff",
      fontFamily: THEME.fonts.bold,
      fontSize: 18,
      lineHeight: 25,
      marginVertical: 8,
    },
    heading3: {
      color: "#ffffff",
      fontFamily: THEME.fonts.semiBold,
      fontSize: 16,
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
      backgroundColor: "#171512",
      borderColor: THEME.colors.border,
      borderWidth: 1,
      borderRadius: 4,
      color: "#e8fa9c",
      fontSize: 12.5,
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      paddingHorizontal: 5,
      paddingVertical: 1,
    },
    code_block: {
      backgroundColor: "#11100e",
      borderColor: THEME.colors.border,
      borderWidth: 1,
      borderRadius: 8,
      color: "#f0eee3",
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      fontSize: 12.5,
      lineHeight: 18,
      padding: 12,
      marginVertical: 8,
    },
    fence: {
      backgroundColor: "#11100e",
      borderColor: THEME.colors.border,
      borderWidth: 1,
      borderRadius: 8,
      color: "#f0eee3",
      fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
      fontSize: 12.5,
      lineHeight: 18,
      padding: 12,
      marginVertical: 8,
    },
    blockquote: {
      backgroundColor: "rgba(216, 240, 90, 0.04)",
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
      borderWidth: 1,
      borderColor: THEME.colors.border,
      borderRadius: 6,
      marginVertical: 8,
    },
    th: {
      backgroundColor: "#181814",
      padding: 8,
      fontFamily: THEME.fonts.semiBold,
      color: "#fff",
    },
    td: {
      padding: 8,
      borderTopWidth: 1,
      borderTopColor: THEME.colors.border,
      color: THEME.colors.ink,
    },
    hr: {
      backgroundColor: THEME.colors.border,
      height: 1,
      marginVertical: 12,
    },
  };

  return (
    <View style={styles.container}>
      <Markdown style={markdownStyles}>{cleaned}</Markdown>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
});
