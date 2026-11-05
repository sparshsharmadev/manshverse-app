import React from "react";
import Svg, { Path, Rect, Circle, Ellipse, G } from "react-native-svg";

export interface AppIconProps {
  name: string;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

const personaIconMap: Record<string, string> = {
  founder: "star",
  stoic: "columns",
  mathematician: "calculator",
  doctor: "medical",
  dev: "code",
  gym: "dumbbell",
  lawyer: "scales",
  chef: "chef",
  finance: "chart",
  therapist: "heart",
  mechanic: "wrench",
  electrician: "bolt",
  professor: "book",
  data: "chart",
  sherlock: "search",
  ironman: "shield",
  hermione: "book",
  yoda: "leaf",
  tyrion: "wine",
  hannibal: "mask",
  spock: "atom",
  walter: "flask",
};

export default function AppIcon({
  name = "star",
  size = 18,
  color = "currentColor",
  strokeWidth = 1.8,
}: AppIconProps) {
  const iconName = personaIconMap[name] || name;

  const renderPaths = () => {
    switch (iconName) {
      case "sparkles":
        return (
          <>
            <Path d="m12 3 1.4 5.6L19 10l-5.6 1.4L12 17l-1.4-5.6L5 10l5.6-1.4L12 3Z" />
            <Path d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8L19 14ZM5 3l.6 1.8L7 5.5l-1.4.7L5 8l-.6-1.8L3 5.5l1.4-.7L5 3Z" />
          </>
        );
      case "mail":
        return (
          <>
            <Rect x="3" y="5" width="18" height="14" rx="2" />
            <Path d="m4 7 8 6 8-6" />
          </>
        );
      case "check":
        return <Path d="m5 12 4 4L19 6" />;
      case "close":
        return <Path d="m6 6 12 12M18 6 6 18" />;
      case "alert":
        return (
          <>
            <Path d="M12 3 2.8 19h18.4L12 3Z" />
            <Path d="M12 9v4m0 3h.01" />
          </>
        );
      case "ban":
        return (
          <>
            <Circle cx="12" cy="12" r="9" />
            <Path d="m5.6 5.6 12.8 12.8" />
          </>
        );
      case "trash":
        return (
          <>
            <Path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
          </>
        );
      case "refresh":
        return (
          <>
            <Path d="M20 7v5h-5M4 17v-5h5" />
            <Path d="M5.5 9a7 7 0 0 1 12-2L20 12M4 12l2.5 5a7 7 0 0 0 12-2" />
          </>
        );
      case "save":
        return (
          <>
            <Path d="M5 3h12l4 4v14H3V3h2Z" />
            <Path d="M7 3v6h10V3M7 21v-8h10v8" />
          </>
        );
      case "copy":
        return (
          <>
            <Rect x="8" y="8" width="13" height="13" rx="2" />
            <Path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3" />
          </>
        );
      case "pointer":
        return <Path d="m5 3 14 10-7 1-3 7L5 3Z" />;
      case "shield":
        return (
          <>
            <Path d="M12 3 20 6v5c0 5-3.4 8.5-8 10-4.6-1.5-8-5-8-10V6l8-3Z" />
            <Path d="m9 12 2 2 4-4" />
          </>
        );
      case "bolt":
        return <Path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z" />;
      case "columns":
        return (
          <>
            <Path d="M4 21h16M5 8h14M7 8v13m5-13v13m5-13v13M3 8l9-5 9 5" />
          </>
        );
      case "calculator":
        return (
          <>
            <Rect x="4" y="3" width="16" height="18" rx="2" />
            <Path d="M8 7h8v3H8zM8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01" />
          </>
        );
      case "medical":
        return (
          <>
            <Path d="M8 3v5a4 4 0 0 0 8 0V3M6 3h4m4 0h4M12 12v9m-4-4h8" />
          </>
        );
      case "code":
        return <Path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14" />;
      case "dumbbell":
        return (
          <>
            <Path d="M3 9v6m4-9v12m10-12v12m4-9v6M7 12h10M1 10v4m22-4v4" />
          </>
        );
      case "scales":
        return (
          <>
            <Path d="M12 3v18M5 6h14M8 6l-4 8h8L8 6Zm8 0-4 8h8l-4-8ZM5 21h14" />
          </>
        );
      case "chef":
        return (
          <>
            <Path d="M6 11a4 4 0 1 1 1-7 5 5 0 0 1 10 0 4 4 0 1 1 1 7v9H6v-9Zm0 4h12" />
          </>
        );
      case "chart":
        return (
          <>
            <Path d="M4 20V4m0 16h17M8 16l4-5 3 2 5-7" />
            <Path d="M16 6h4v4" />
          </>
        );
      case "heart":
        return <Path d="M20.8 8.8c0 5.2-8.8 10.2-8.8 10.2S3.2 14 3.2 8.8A4.8 4.8 0 0 1 12 6a4.8 4.8 0 0 1 8.8 2.8Z" />;
      case "thumbUp":
        return (
          <>
            <Path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 1.5 2 4l-1 4h6a2 2 0 0 1 2 2l-1.5 7a2 2 0 0 1-2 2H7" />
          </>
        );
      case "thumbDown":
        return (
          <>
            <Path d="M7 14V3H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3Zm0 0 5 8c2 0 3-1.5 2-4l-1-4h6a2 2 0 0 0 2-2l-1.5-7a2 2 0 0 0-2-2H7" />
          </>
        );
      case "edit":
        return (
          <>
            <Path d="M12 20h9" />
            <Path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
          </>
        );
      case "wrench":
        return (
          <>
            <Path d="M14 6a5 5 0 0 0-6 6l-5 5a2 2 0 0 0 3 3l5-5a5 5 0 0 0 6-6l-3 3-3-3 3-3Z" />
          </>
        );
      case "book":
        return (
          <>
            <Path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4V4Z" />
            <Path d="M8 20V8a4 4 0 0 1 4-4m-4 9h9" />
          </>
        );
      case "leaf":
        return (
          <>
            <Path d="M20 4C10 4 5 7 5 14a6 6 0 0 0 6 6c7 0 9-7 9-16Z" />
            <Path d="M4 21c3-5 7-8 12-11" />
          </>
        );
      case "wine":
        return (
          <>
            <Path d="M7 3h10v5a5 5 0 0 1-10 0V3Zm5 10v8m-4 0h8M7 7h10" />
          </>
        );
      case "mask":
        return (
          <>
            <Path d="M4 5c5-2 11-2 16 0v7c0 5-4 8-8 9-4-1-8-4-8-9V5Z" />
            <Path d="M7 11h3m4 0h3m-7 4h4" />
          </>
        );
      case "flask":
        return (
          <>
            <Path d="M9 3h6m-5 0v7l-6 9a2 2 0 0 0 2 3h12a2 2 0 0 0 2-3l-6-9V3M7 16h10" />
          </>
        );
      case "search":
        return (
          <>
            <Circle cx="10.5" cy="10.5" r="6.5" />
            <Path d="m16 16 5 5" />
          </>
        );
      case "atom":
        return (
          <>
            <Circle cx="12" cy="12" r="2" />
            <Ellipse cx="12" cy="12" rx="10" ry="4.5" />
            <G transform="rotate(60 12 12)">
              <Ellipse cx="12" cy="12" rx="10" ry="4.5" />
            </G>
          </>
        );
      case "council":
        return (
          <>
            <Path d="m5 4 13 16M19 4 6 20M3 3l4 1-1 4M21 3l-4 1 1 4M3 21l4-1-1-4m15 5-4-1 1-4" />
          </>
        );
      case "image":
        return (
          <>
            <Rect x="3" y="3" width="18" height="18" rx="2" />
            <Circle cx="8.5" cy="8.5" r="1.5" />
            <Path d="m21 15-5-5L5 21" />
          </>
        );
      case "document":
        return (
          <>
            <Path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10z" />
            <Path d="M13 3v7h7M8 14h8m-8 4h8" />
          </>
        );
      case "download":
        return (
          <>
            <Path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <Path d="m7 10 5 5 5-5m-5 5V3" />
          </>
        );
      case "print":
        return (
          <>
            <Path d="M6 9V3h12v6M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
            <Path d="M6 14h12v7H6zM18 12h.01" />
          </>
        );
      case "eye":
        return (
          <>
            <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
            <Circle cx="12" cy="12" r="3" />
          </>
        );
      case "star":
      default:
        return <Path d="m12 3 2.5 5.2 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8L12 3Z" />;
    }
  };

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {renderPaths()}
    </Svg>
  );
}
