import React, { useEffect } from "react";
import { Tabs, router } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import AppIcon from "../../src/components/AppIcon";
import { supabase } from "../../src/lib/supabase";
import { THEME } from "../../src/lib/theme";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, Platform.OS === "ios" ? 24 : 10);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) {
        router.replace("/(auth)/login");
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        router.replace("/(auth)/login");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          backgroundColor: THEME.colors.bg,
          borderTopColor: THEME.colors.border,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingTop: 8,
          paddingBottom: bottomPad,
        },
        tabBarActiveTintColor: THEME.colors.accentHover,
        tabBarInactiveTintColor: THEME.colors.quiet,
        tabBarLabelStyle: {
          fontFamily: THEME.fonts.semiBold,
          fontSize: 11.5,
          letterSpacing: 0.2,
          marginTop: 3,
        },
      }}
    >
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color }) => <AppIcon name="sparkles" size={20} color={String(color ?? THEME.colors.ink)} />,
        }}
      />
      <Tabs.Screen
        name="spaces"
        options={{
          title: "Spaces",
          tabBarIcon: ({ color }) => <AppIcon name="council" size={20} color={String(color ?? THEME.colors.ink)} />,
        }}
      />
      <Tabs.Screen
        name="artifacts"
        options={{
          title: "Artifacts",
          tabBarIcon: ({ color }) => <AppIcon name="document" size={20} color={String(color ?? THEME.colors.ink)} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => <AppIcon name="shield" size={20} color={String(color ?? THEME.colors.ink)} />,
        }}
      />
      <Tabs.Screen
        name="models"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}
