import { Canvas, Path2D, Text, token, View } from "nsh";
import { Button as BaseButton, Tab, Tabs, Toggle, ToggleGroup } from "nsh/base";
import type { JSX } from "nsh/jsx-runtime";

/** A color role of the app's theme (`theme.json`); every color in the app comes from one. */
export type Role =
  | "background" | "foreground" | "card" | "muted" | "muted-foreground" | "secondary" | "secondary-foreground"
  | "primary" | "primary-foreground" | "primary-hover" | "primary-active" | "accent" | "accent-foreground"
  | "border" | "ring" | "destructive"
  | "sidebar" | "sidebar-foreground" | "sidebar-accent" | "sidebar-accent-foreground" | "sidebar-border"
  | "sidebar-primary" | "sidebar-primary-foreground" | "wash-hover" | "rail-hover";

const color = (role: Role): string => token(role) as string;

const icons = {
  book: "M12 6C9 3 5 4 3 5V19C6 18 9 18 12 21C15 18 18 18 21 19V5C19 4 15 3 12 6V21",
  search: "M16 11A5 5 0 1 1 6 11A5 5 0 1 1 16 11M15 15L20 20",
  clock: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L15 14",
  bookmark: "M6 4H18V21L12 17L6 21Z",
  heart: "M12 20.5C12 20.5 3 14.8 3 8.7C3 5.9 5.3 3.5 8.1 3.5C10 3.5 11.2 4.6 12 5.8C12.8 4.6 14 3.5 15.9 3.5C18.7 3.5 21 5.9 21 8.7C21 14.8 12 20.5 12 20.5Z",
  settings: "M4 7H10M14 7H20M14 17H20M4 17H10M10 4V10M14 14V20",
  sound: "M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q24 12 19 18",
  arrow: "M5 12H19M14 7L19 12L14 17",
  close: "M6 6L18 18M18 6L6 18",
  check: "M5 12L10 17L19 7"
};

type IconName = keyof typeof icons;

/** An icon from the app's single icon family, drawn in a theme color. */
export function Icon(props: { name: IconName; color?: Role; size?: number; filled?: boolean }) {
  return <Canvas
    accessible={false}
    style={{ width: props.size ?? 17, height: props.size ?? 17, flexShrink: 0, pointerEvents: "none" }}
    draw={(cx, size) => {
      cx.scale(size.width / 24, size.height / 24);
      const path = new Path2D(icons[props.name]);
      if (props.filled) {
        cx.fillStyle = color(props.color ?? "foreground");
        cx.fill(path);
        return;
      }
      cx.strokeStyle = color(props.color ?? "foreground");
      cx.lineWidth = 1.7;
      cx.lineCap = "round";
      cx.lineJoin = "round";
      cx.stroke(path);
    }}
  />;
}

type Variant = "primary" | "secondary" | "ghost" | "nav" | "chip";

const looks: Record<Variant, { bg: Role; fg: Role; hover: Role; active: Role; selectedBg: Role; selectedFg: Role; edge: Role | null }> = {
  primary: { bg: "primary", fg: "primary-foreground", hover: "primary-hover", active: "primary-active", selectedBg: "primary-active", selectedFg: "primary-foreground", edge: null },
  secondary: { bg: "card", fg: "foreground", hover: "muted", active: "secondary", selectedBg: "muted", selectedFg: "primary", edge: "border" },
  ghost: { bg: "background", fg: "foreground", hover: "muted", active: "secondary", selectedBg: "muted", selectedFg: "primary", edge: null },
  nav: { bg: "sidebar", fg: "sidebar-foreground", hover: "rail-hover", active: "sidebar-accent", selectedBg: "sidebar-accent", selectedFg: "sidebar-accent-foreground", edge: null },
  chip: { bg: "muted", fg: "primary", hover: "wash-hover", active: "secondary", selectedBg: "primary", selectedFg: "primary-foreground", edge: null }
};

/**
 * The app's button: one size that sets its height, padding, radius, text and gap together,
 * with `variant` for meaning, and hover, pressed, focus, selected and disabled states inside it.
 */
export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: IconName;
  iconOnly?: boolean;
  selected?: boolean;
  disabled?: boolean;
  class?: string;
  testID?: string;
}) {
  const look = () => looks[props.variant ?? "ghost"];
  const backgroundRole = () => props.selected ? look().selectedBg : look().bg;
  const foregroundRole = () => props.selected ? look().selectedFg : look().fg;
  const background = () => color(backgroundRole());
  const edge = () => {
    const role = look().edge;
    return role ? color(role) : "transparent";
  };
  const height = () => props.iconOnly ? "size-9 items-center justify-center rounded-md" : "min-h-9 flex-row items-center gap-2 rounded-md px-3";
  return <BaseButton
    testID={props.testID}
    accessibilityLabel={props.label}
    disabled={props.disabled}
    selected={props.selected}
    class={`${height()} transition-colors duration-150 motion-reduce:transition-none ${props.class ?? ""}`}
    style={{ backgroundColor: background(), borderColor: edge(), borderWidth: look().edge ? 1 : 0, cursor: "default", userSelect: "none" }}
    hoverStyle={{ backgroundColor: color(look().hover) }}
    activeStyle={{ backgroundColor: color(look().active) }}
    disabledStyle={{ opacity: 0.5, backgroundColor: background() }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 2 }}
    onPress={props.onPress}
  >
    {props.icon && <Icon name={props.icon} color={foregroundRole()} />}
    {!props.iconOnly && <Text class="shrink text-sm font-medium" style={{ color: color(foregroundRole()) }}>{props.label}</Text>}
  </BaseButton>;
}

/** The tab list around a set of senses, its selection indicator sliding natively. */
export function TabBar(props: { children?: JSX.Element; label: string }) {
  return <Tabs
    orientation="horizontal"
    accessibilityLabel={props.label}
    class="flex-row gap-1 border-b"
    style={{ borderColor: color("border") }}
  >{props.children}</Tabs>;
}

/** One tab of a `TabBar`: a numbered label and its part of speech. */
export function TabItem(props: { label: string; selected: boolean; onPress: () => void; children?: JSX.Element }) {
  return <Tab
    selected={props.selected}
    onPress={props.onPress}
    accessibilityLabel={props.label}
    class="group min-w-0 flex-1 items-start justify-center rounded-t-lg px-3 pt-2 pb-2.5 transition-colors duration-150 hover:bg-card motion-reduce:transition-none"
    style={{ borderBottomWidth: 2, borderBottomColor: "transparent" }}
    selectedStyle={{ backgroundColor: color("muted"), borderBottomColor: color("primary") }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 2 }}
  >{props.children}</Tab>;
}

/** A segmented control: one track, its choices joined, the chosen one raised on its own surface. */
export function Segmented(props: { children?: JSX.Element; class?: string }) {
  return <ToggleGroup
    class={`self-start flex-row gap-0.5 rounded-lg p-0.5 ${props.class ?? ""}`}
    style={{ backgroundColor: color("muted") }}
  >{props.children}</ToggleGroup>;
}

/** One choice in a `Segmented`. */
export function Segment(props: { label: string; testID?: string; selected: boolean; onPress: () => void }) {
  return <Toggle
    testID={props.testID}
    accessibilityLabel={props.label}
    pressed={props.selected}
    onChange={() => props.onPress()}
    class="group min-h-8 min-w-16 flex-row items-center justify-center rounded-md px-3 transition-colors duration-150 motion-reduce:transition-none"
    style={{ cursor: "default" }}
    pressedStyle={{ backgroundColor: color("card") }}
    hoverStyle={{ backgroundColor: props.selected ? color("card") : color("wash-hover") }}
    activeStyle={{ backgroundColor: color("secondary") }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 2 }}
  >
    <Text class="text-sm text-muted-foreground group-aria-pressed:text-primary group-aria-pressed:font-semibold">{props.label}</Text>
  </Toggle>;
}

/** A grouped surface: the related blocks and the example cards. */
export function Surface(props: { children?: JSX.Element; class?: string; tone?: "card" | "wash" }) {
  return <View
    class={`rounded-(--radius) ${props.class ?? ""}`}
    style={{ backgroundColor: color(props.tone === "wash" ? "muted" : "card") }}
  >{props.children}</View>;
}

/** A section title in the reading order. */
export function Section(props: { text: string; class?: string }) {
  return <Text role="header" class={`text-base font-semibold ${props.class ?? ""}`} style={{ color: color("foreground") }}>{props.text}</Text>;
}

/** A label above a group of content. */
export function Label(props: { text: string }) {
  return <Text class="text-sm font-semibold" style={{ color: color("foreground") }}>{props.text}</Text>;
}

/** Secondary text: help, provenance, empty states. */
export function Note(props: { text: string; warning?: boolean; class?: string }) {
  return <Text class={`text-sm leading-6 ${props.class ?? ""}`} style={{ color: color(props.warning ? "destructive" : "muted-foreground") }}>{props.text}</Text>;
}

/** A hairline between regions; the boundary's owner draws it. */
export function Rule(props: { class?: string }) {
  return <View class={`h-px w-full shrink-0 ${props.class ?? ""}`} style={{ backgroundColor: color("border") }} />;
}

/** A pressable row: a word in a list or in a related block, washed on hover. */
export function PressRow(props: { label: string; onPress: () => void; children?: JSX.Element; class?: string; testID?: string }) {
  return <BaseButton
    accessibilityLabel={props.label}
    testID={props.testID}
    class={`w-full items-start justify-start rounded-md px-2 py-1.5 transition-colors duration-150 motion-reduce:transition-none ${props.class ?? ""}`}
    style={{ cursor: "default" }}
    hoverStyle={{ backgroundColor: color("muted") }}
    activeStyle={{ backgroundColor: color("secondary") }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 2 }}
    onPress={props.onPress}
  >{props.children}</BaseButton>;
}
