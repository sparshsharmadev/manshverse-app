import React from "react";
import { ActivityIndicator, Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { THEME } from "../lib/theme";

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = "Delete",
  cancelLabel = "Cancel",
  destructive = true,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={loading ? undefined : onCancel}>
        <TouchableOpacity style={styles.card} activeOpacity={1}>
          <View style={styles.header}>
            <View style={[styles.iconBox, destructive ? styles.iconDanger : styles.iconAccent]}>
              <Ionicons
                name={destructive ? "trash-outline" : "alert-circle-outline"}
                size={20}
                color={destructive ? THEME.colors.error : THEME.colors.accentHover}
              />
            </View>
            <Text style={styles.title}>{title}</Text>
          </View>

          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onCancel}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel={cancelLabel}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.confirmBtn,
                destructive ? styles.confirmDanger : styles.confirmAccent,
                loading && styles.disabled,
              ]}
              onPress={onConfirm}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel={confirmLabel}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.confirmText}>{confirmLabel}</Text>
              )}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.82)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 360,
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.borderStrong,
    borderWidth: 1,
    borderRadius: THEME.radii.md,
    padding: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: THEME.radii.sm,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconDanger: {
    backgroundColor: THEME.colors.errorBg,
    borderColor: THEME.colors.errorBorder,
  },
  iconAccent: {
    backgroundColor: THEME.colors.accentMuted,
    borderColor: THEME.colors.accentBorder,
  },
  title: {
    flex: 1,
    fontFamily: THEME.fonts.bold,
    fontSize: 17,
    color: THEME.colors.ink,
  },
  message: {
    fontFamily: THEME.fonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: THEME.colors.muted,
    marginBottom: 20,
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
  },
  cancelBtn: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: THEME.radii.sm,
    backgroundColor: THEME.colors.surfaceRaised,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: {
    fontFamily: THEME.fonts.semiBold,
    fontSize: 13.5,
    color: THEME.colors.inkSoft,
  },
  confirmBtn: {
    minHeight: 42,
    minWidth: 96,
    paddingHorizontal: 18,
    borderRadius: THEME.radii.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmDanger: {
    backgroundColor: THEME.colors.accent,
  },
  confirmAccent: {
    backgroundColor: THEME.colors.accent,
  },
  confirmText: {
    fontFamily: THEME.fonts.bold,
    fontSize: 13.5,
    color: "#ffffff",
  },
  disabled: {
    opacity: 0.6,
  },
});
