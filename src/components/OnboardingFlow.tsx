import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentRef,
} from "react";
import {
  Animated,
  Easing,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useI18n } from "../i18n";
import { C } from "../theme/colors";
import { S } from "../theme/styles";
import { applyBrandTypography } from "../theme/typography";

const ONBOARDING_ART_1 = require("../../assets/images/onboarding-1.png");
const ONBOARDING_ART_2 = require("../../assets/images/onboarding-2.png");
const ONBOARDING_ART_3 = require("../../assets/images/onboarding-3.png");

const SLIDE_COUNT = 3;
const FINAL_UNLOCK_MS = 2500;

export function OnboardingFlow({
  onComplete,
  onJoinWithCode,
  onOpenImport,
}: {
  onComplete: () => void;
  onJoinWithCode: () => void;
  onOpenImport: () => void;
}) {
  const { tr, isBusiness } = useI18n();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [containerWidth, setContainerWidth] = useState(windowWidth);
  const [pillWidth, setPillWidth] = useState(Math.max(240, windowWidth - 44));
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  activeIndexRef.current = activeIndex;
  const [hasUnlockedFinal, setHasUnlockedFinal] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const unlockAnim = useRef(new Animated.Value(0)).current;

  const pageWidth = Math.max(280, containerWidth || windowWidth);
  const isCompact = windowHeight < 740;
  const isExpanded = pageWidth >= 600;
  const heroArtSize = Math.round(
    Math.max(
      140,
      Math.min(pageWidth - 48, windowHeight * 0.28, isCompact ? 204 : 284),
    ),
  );
  const compactHeroArtSize = Math.round(
    Math.max(
      120,
      Math.min(pageWidth - 96, windowHeight * 0.22, isCompact ? 148 : 208),
    ),
  );

  // Keep pager aligned to the active slide when folding/unfolding or rotating iPhone Duo.
  useEffect(() => {
    if (pageWidth <= 0) return;
    scrollRef.current?.scrollTo({
      x: activeIndexRef.current * pageWidth,
      animated: false,
    });
  }, [pageWidth]);

  const isLastSlide = activeIndex === SLIDE_COUNT - 1;
  const isFinalLocked = isLastSlide && !hasUnlockedFinal;

  useEffect(() => {
    if (!isLastSlide) {
      if (!hasUnlockedFinal) {
        unlockAnim.stopAnimation();
        unlockAnim.setValue(0);
      }
      return;
    }
    if (hasUnlockedFinal) {
      unlockAnim.setValue(1);
      return;
    }
    unlockAnim.setValue(0);
    const anim = Animated.timing(unlockAnim, {
      toValue: 1,
      duration: FINAL_UNLOCK_MS,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) {
        setHasUnlockedFinal(true);
      }
    });
    return () => {
      anim.stop();
    };
  }, [isLastSlide, hasUnlockedFinal, unlockAnim]);

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (nextWidth > 0) {
      setContainerWidth(nextWidth);
    }
  }, []);

  const handlePillLayout = useCallback((e: LayoutChangeEvent) => {
    const nextWidth = e.nativeEvent.layout.width;
    if (nextWidth > 0) {
      setPillWidth(nextWidth);
    }
  }, []);

  const goToSlide = useCallback(
    (index: number) => {
      const clamped = Math.max(0, Math.min(SLIDE_COUNT - 1, index));
      setActiveIndex(clamped);
      scrollRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
    },
    [pageWidth],
  );

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pageWidth <= 0) return;
      const raw = e.nativeEvent.contentOffset.x / pageWidth;
      const next = Math.max(0, Math.min(SLIDE_COUNT - 1, Math.round(raw)));
      if (next !== activeIndex) {
        setActiveIndex(next);
      }
    },
    [activeIndex, pageWidth],
  );

  const handlePrimaryPress = () => {
    if (activeIndex < SLIDE_COUNT - 1) {
      goToSlide(activeIndex + 1);
    } else if (hasUnlockedFinal) {
      onComplete();
    }
  };

  const fillTranslateX = unlockAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-pillWidth, 0],
  });

  const featureChips = [
    {
      icon: "link-outline" as const,
      label: tr("Samlegrupper", "Linked groups"),
    },
    {
      icon: "people-outline" as const,
      label: tr("Personer og avdelinger", "People & departments"),
    },
    {
      icon: "briefcase-outline" as const,
      label: tr("Privat & Bedrift", "Personal & Business"),
    },
  ];

  return (
    <View style={styles.root} onLayout={handleLayout}>
      {/* Top progress pills (centered, no skip button) */}
      <View style={styles.topBar}>
        <View
          style={styles.dotsRow}
          accessibilityRole="adjustable"
          accessibilityLabel={tr(
            `Steg ${activeIndex + 1} av ${SLIDE_COUNT}`,
            `Step ${activeIndex + 1} of ${SLIDE_COUNT}`,
          )}
        >
          {[0, 1, 2].map((idx) => {
            const active = idx === activeIndex;
            return (
              <Pressable
                key={idx}
                onPress={() => goToSlide(idx)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={tr(
                  `Gå til side ${idx + 1}`,
                  `Go to slide ${idx + 1}`,
                )}
                style={[styles.dot, active && styles.dotActive]}
              />
            );
          })}
        </View>
      </View>

      {/* Horizontal 3-slide carousel */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEventThrottle={16}
        onScroll={handleScroll}
        onMomentumScrollEnd={handleScroll}
        style={styles.pager}
        contentContainerStyle={styles.pagerContent}
      >
        {/* SLIDE 1 */}
        <View style={[styles.slide, { width: pageWidth }]}>
          <ScrollView
            style={styles.slideScroll}
            contentContainerStyle={[
              styles.slideInner,
              isCompact && styles.slideInnerCompact,
              isExpanded && {
                width: "100%",
                maxWidth: 560,
                alignSelf: "center",
              },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.copyBlock}>
              <Text
                style={[styles.headline, isCompact && styles.headlineCompact]}
              >
                {tr(
                  "Full oversikt over hele økonomien",
                  "Full clarity over your finances",
                )}
              </Text>
              <Text
                style={[styles.subtitle, isCompact && styles.subtitleCompact]}
              >
                {tr(
                  "Planlegg budsjetter, se året under ett og oppdag hva faste utgifter koster deg.",
                  "Plan your budgets, view the full year at once, and see what recurring expenses really cost you.",
                )}
              </Text>
            </View>

            <View style={styles.artStage}>
              <Image
                source={ONBOARDING_ART_1}
                style={{ width: heroArtSize, height: heroArtSize }}
                resizeMode="contain"
                accessible
                accessibilityLabel={tr(
                  "Illustrasjon av økonomisk oversikt og balanse",
                  "Illustration of financial overview and balance",
                )}
              />
            </View>
          </ScrollView>
        </View>

        {/* SLIDE 2 */}
        <View style={[styles.slide, { width: pageWidth }]}>
          <ScrollView
            style={styles.slideScroll}
            contentContainerStyle={[
              styles.slideInner,
              isCompact && styles.slideInnerCompact,
              isExpanded && {
                width: "100%",
                maxWidth: 560,
                alignSelf: "center",
              },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.copyBlock}>
              <Text
                style={[styles.headline, isCompact && styles.headlineCompact]}
              >
                {tr("Skjulte superkrefter", "Hidden superpowers")}
              </Text>
              <Text
                style={[styles.subtitle, isCompact && styles.subtitleCompact]}
              >
                {tr(
                  "Del budsjetter i sanntid med dem du ønsker. Knytt sammen poster som hører sammen, fordel mellom personer og skreddersy oversikten din.",
                  "Share budgets in real time with anyone you choose. Group related items, split costs across people, and customize your overview.",
                )}
              </Text>
            </View>

            <View style={styles.artStage}>
              <Image
                source={ONBOARDING_ART_2}
                style={{ width: heroArtSize, height: heroArtSize }}
                resizeMode="contain"
                accessible
                accessibilityLabel={tr(
                  "Illustrasjon av delte budsjetter og samlegrupper",
                  "Illustration of shared budgets and linked groups",
                )}
              />
              <View style={styles.chipRow}>
                {featureChips.map((chip) => (
                  <View key={chip.label} style={styles.featureChip}>
                    <Ionicons name={chip.icon} size={13} color={C.green} />
                    <Text style={styles.featureChipText}>{chip.label}</Text>
                  </View>
                ))}
              </View>
            </View>
          </ScrollView>
        </View>

        {/* SLIDE 3 */}
        <View style={[styles.slide, { width: pageWidth }]}>
          <ScrollView
            style={styles.slideScroll}
            contentContainerStyle={[
              styles.slideInner,
              isCompact && styles.slideInnerCompact,
              isExpanded && {
                width: "100%",
                maxWidth: 560,
                alignSelf: "center",
              },
            ]}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            <View style={styles.copyBlock}>
              <Text
                style={[styles.headline, isCompact && styles.headlineCompact]}
              >
                {tr("Kom i gang", "Get started")}
              </Text>
              <Text
                style={[styles.subtitle, isCompact && styles.subtitleCompact]}
              >
                {tr(
                  "Har du allerede et budsjett? Last opp regnearket ditt direkte, eller bruk Overs sin ferdige KI-mal for å gjøre om et budsjett til tekst i din valgfrie KI-modell og lim inn.",
                  "Already have a budget? Upload your spreadsheet directly, or use Overs' built-in AI prompt to turn your budget into text in your preferred AI model and paste it in.",
                )}
              </Text>
            </View>

            <View style={styles.artStageCompact}>
              <Image
                source={ONBOARDING_ART_3}
                style={{
                  width: compactHeroArtSize,
                  height: compactHeroArtSize,
                }}
                resizeMode="contain"
                accessible
                accessibilityLabel={tr(
                  "Illustrasjon av regneark som importeres til Overs",
                  "Illustration of a spreadsheet imported into Overs",
                )}
              />
            </View>

            {/* Two bento-box buttons matching the existing onboarding split cards */}
            <View style={[S.onboardingSplitRow, styles.bentoRow]}>
              <Pressable
                onPress={onJoinWithCode}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.onboardingSplitCard,
                  pressed && S.pressedSubtle,
                ]}
              >
                <View style={S.onboardingSplitTop}>
                  <View style={S.onboardingNumber}>
                    <Ionicons name="keypad-outline" size={18} color={C.green} />
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={C.muted} />
                </View>
                <View>
                  <Text style={S.cardTitle} numberOfLines={1}>
                    {tr("Invitasjonskode", "Invite code")}
                  </Text>
                  <Text style={S.cardSub} numberOfLines={2}>
                    {tr("Bli med i et delt budsjett.", "Join a shared budget.")}
                  </Text>
                </View>
              </Pressable>

              <Pressable
                onPress={onOpenImport}
                accessibilityRole="button"
                style={({ pressed }) => [
                  S.onboardingSplitCard,
                  pressed && S.pressedSubtle,
                ]}
              >
                <View style={S.onboardingSplitTop}>
                  <View style={S.onboardingNumber}>
                    <Ionicons
                      name="download-outline"
                      size={18}
                      color={C.green}
                    />
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={C.muted} />
                </View>
                <View>
                  <Text style={S.cardTitle} numberOfLines={1}>
                    {tr("Importer", "Import")}
                  </Text>
                  <Text style={S.cardSub} numberOfLines={2}>
                    {isBusiness
                      ? tr(
                          "Last opp et regneark eller CSV.",
                          "Upload a spreadsheet or CSV.",
                        )
                      : tr("Last opp Excel eller CSV.", "Upload Excel or CSV.")}
                  </Text>
                </View>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </ScrollView>

      {/* Anchored bottom CTA pill */}
      <View
        style={[
          styles.footer,
          isCompact && styles.footerCompact,
          isExpanded && {
            width: "100%",
            maxWidth: 560,
            alignSelf: "center",
          },
        ]}
      >
        <Pressable
          onPress={handlePrimaryPress}
          onLayout={handlePillLayout}
          disabled={isFinalLocked}
          accessibilityRole="button"
          accessibilityState={{ disabled: isFinalLocked }}
          style={({ pressed }) => [
            styles.primaryPill,
            isFinalLocked && styles.primaryPillUnlocking,
            pressed && !isFinalLocked && S.pressedSoft,
          ]}
        >
          {isFinalLocked ? (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.primaryPillFill,
                { transform: [{ translateX: fillTranslateX }] },
              ]}
            />
          ) : null}
          <Text
            style={[
              styles.primaryPillText,
              isFinalLocked && styles.primaryPillTextUnlocking,
            ]}
          >
            {isLastSlide
              ? tr("Åpne Overs", "Open Overs")
              : tr("Fortsett", "Continue")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create(applyBrandTypography({
  root: {
    flex: 1,
    backgroundColor: C.bg,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 10,
  },
  dotsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 5,
    borderRadius: 999,
    backgroundColor: "rgba(11, 52, 39, 0.2)",
  },
  dotActive: {
    width: 24,
    backgroundColor: C.dark,
  },
  pager: {
    flex: 1,
  },
  pagerContent: {
    flexGrow: 1,
  },
  slide: {
    flex: 1,
  },
  slideScroll: {
    flex: 1,
  },
  slideInner: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 10,
    justifyContent: "space-between",
  },
  slideInnerCompact: {
    paddingTop: 10,
    paddingBottom: 6,
  },
  copyBlock: {
    alignItems: "center",
    paddingHorizontal: 6,
  },
  headline: {
    fontSize: 26,
    lineHeight: 33,
    fontWeight: "800",
    color: C.ink,
    letterSpacing: -0.65,
    textAlign: "center",
    maxWidth: 330,
  },
  headlineCompact: {
    fontSize: 23,
    lineHeight: 29,
  },
  subtitle: {
    marginTop: 12,
    fontSize: 14.5,
    lineHeight: 21.5,
    color: C.sub,
    textAlign: "center",
    maxWidth: 336,
  },
  subtitleCompact: {
    marginTop: 9,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  artStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
  },
  artStageCompact: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 7,
    marginTop: 4,
    paddingHorizontal: 4,
  },
  featureChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  featureChipText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: C.ink,
  },
  bentoRow: {
    marginTop: 6,
    marginBottom: 4,
  },
  footer: {
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 22,
  },
  footerCompact: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  primaryPill: {
    backgroundColor: C.dark,
    minHeight: 54,
    borderRadius: 999,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    shadowColor: C.dark,
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  primaryPillUnlocking: {
    backgroundColor: "rgba(11, 52, 39, 0.22)",
    shadowOpacity: 0.04,
  },
  primaryPillFill: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: C.dark,
  },
  primaryPillText: {
    zIndex: 1,
    color: C.white,
    fontSize: 15.5,
    fontWeight: "700",
    letterSpacing: -0.2,
  },
  primaryPillTextUnlocking: {
    opacity: 0.92,
  },
}));
