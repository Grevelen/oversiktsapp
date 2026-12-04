import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import { FONT_ASSETS } from "../src/theme/typography";

export default function Layout() {
  useFonts(FONT_ASSETS);
  return <Stack screenOptions={{ headerShown: false }} />;
}
