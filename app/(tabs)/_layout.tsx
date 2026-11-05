import React from "react";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import AppIcon from "../../src/components/AppIcon";
import { THEME } from "../../src/lib/theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: THEME.colors.panel,
          borderTopColor: THEME.colors.borderSubtle,
          borderTopWidth: 1,
          height: Platform.OS === "ios" ? 84 : 64,
          paddingTop: 8,
          paddingBottom: Platform.OS === "ios" ? 28 : 10,
        },
        tabBarActiveTintColor: THEME.colors.accent,
        tabBarInactiveTintColor: "#827b89",
        tabBarLabelStyle: {
          fontFamily: THEME.fonts.semiBold,
          fontSize: 10.5,
          letterSpacing: 0.3,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color }) => <AppIcon name="sparkles" size={19} color={color} />,
        }}
      />
      <Tabs.Screen
        name="models"
        options={{
          title: "Models",
          tabBarIcon: ({ color }) => <AppIcon name="pointer" size={19} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color }) => <AppIcon name="shield" size={19} color={color} />,
        }}
      />
    </Tabs>
  );
}
