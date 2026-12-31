import { computed, createMotion, Image, reduceMotion, Text, token, View } from "nsh";
import { Button as BaseButton, Combobox, Slider as BaseSlider, Switch as BaseSwitch, Tab, Tabs, Toggle, ToggleGroup } from "nsh/base";
import { Icon as Glyph } from "nsh-icon";
import { ArrowLeft, ArrowRight, BookOpen, Bookmark, Check, ChevronDown, Clock, Heart, PanelLeftClose, PanelLeftOpen, Search, SlidersHorizontal, Trash2, Volume2, X } from "nsh-icon-lucide";
import type { JSX } from "nsh/jsx-runtime";
import type { SidebarIcon } from "./sidebar-icons";
import { sidebarIcons } from "./sidebar-icons";

// Lucide's Heart is a data URI; retain its path and change its fill for the saved state.
const filledHeart = Heart.replace("fill='none'", "fill='currentColor'");

/** A color role of the app's theme (`theme.json`); every color in the app comes from one. */
export type Role =
  | "background" | "foreground" | "card" | "muted" | "muted-foreground" | "secondary" | "secondary-foreground"
  | "primary" | "primary-foreground" | "primary-hover" | "primary-active" | "accent" | "accent-foreground"
  | "border" | "ring" | "destructive" | "favorite"
  | "sidebar" | "sidebar-foreground" | "sidebar-accent" | "sidebar-accent-foreground" | "sidebar-border"
  | "sidebar-primary" | "sidebar-primary-foreground" | "wash-hover" | "rail-hover";

const readToken = (name: string): string | undefined => {
  const value = (token as (name: string) => unknown)(name);
  return typeof value === "string" ? value : undefined;
};

const mixColor = (a: string | undefined, b: string | undefined, bPercent: number): string | undefined => {
  if (!a || !b) return a ?? b;
  return `color-mix(in srgb, ${a} ${100 - bPercent}%, ${b} ${bPercent}%)`;
};

/** A theme role's color, deriving app-only roles from the base tokens when a theme omits them. */
export function color(role: Role): string {
  const value = readToken(role);
  if (value) return value;
  switch (role) {
    case "primary-hover": return mixColor(readToken("primary"), readToken("foreground"), 14) ?? readToken("primary") ?? "transparent";
    case "primary-active": return mixColor(readToken("primary"), readToken("foreground"), 26) ?? readToken("primary") ?? "transparent";
    case "favorite": return readToken("destructive") ?? readToken("danger") ?? "transparent";
    case "sidebar-accent": return readToken("accent") ?? readToken("selection") ?? readToken("muted") ?? "transparent";
    case "sidebar-accent-foreground": return readToken("accent-foreground") ?? readToken("foreground") ?? "inherit";
    case "sidebar-primary": return readToken("primary") ?? "transparent";
    case "sidebar-primary-foreground": return readToken("primary-foreground") ?? readToken("foreground") ?? "inherit";
    case "sidebar-border": return readToken("border") ?? "transparent";
    case "wash-hover": return readToken("accent") ?? readToken("selection") ?? readToken("muted") ?? "transparent";
    case "rail-hover": return readToken("accent") ?? readToken("selection") ?? readToken("muted") ?? "transparent";
    default: return "transparent";
  }
}

/** The app's icons, one per job, from the single family the app uses (Lucide). */
const glyphs = {
  book: BookOpen,
  search: Search,
  clock: Clock,
  bookmark: Bookmark,
  heart: Heart,
  settings: SlidersHorizontal,
  sound: Volume2,
  back: ArrowLeft,
  arrow: ArrowRight,
  close: X,
  check: Check,
  chevron: ChevronDown,
  sidebarClose: PanelLeftClose,
  sidebarOpen: PanelLeftOpen,
  trash: Trash2
} as const;

type IconName = keyof typeof glyphs;

const tintClass = (role: Role): string => {
  if (readToken(role)) return `text-${role}`;
  switch (role) {
    case "sidebar-accent-foreground": return "text-accent-foreground";
    case "sidebar-accent": return "text-accent";
    case "sidebar-primary": return "text-primary";
    case "sidebar-primary-foreground": return "text-primary-foreground";
    case "sidebar-border": return "text-border";
    case "favorite": return "text-destructive";
    case "wash-hover": case "rail-hover": return "text-accent";
    case "primary-hover": case "primary-active": return "text-primary";
    default: return "text-foreground";
  }
};

/** An icon of the app's family, drawn in a theme color and hidden from screen readers. */
export function Icon(props: { name: IconName; color?: Role; size?: number }) {
  return <Glyph
    icon={glyphs[props.name]}
    size={props.size ?? 17}
    class={tintClass(props.color ?? "foreground")}
    style={{ pointerEvents: "none" }}
  />;
}

type Variant = "primary" | "secondary" | "ghost" | "nav" | "chip" | "plain";

const looks: Record<Variant, { bg: Role | null; fg: Role; hover: Role; active: Role; selectedBg: Role; selectedFg: Role; edge: Role | null }> = {
  primary: { bg: "primary", fg: "primary-foreground", hover: "primary-hover", active: "primary-active", selectedBg: "primary-active", selectedFg: "primary-foreground", edge: null },
  secondary: { bg: "card", fg: "foreground", hover: "muted", active: "secondary", selectedBg: "muted", selectedFg: "primary", edge: "border" },
  ghost: { bg: "background", fg: "foreground", hover: "muted", active: "secondary", selectedBg: "muted", selectedFg: "primary", edge: null },
  nav: { bg: null, fg: "sidebar-foreground", hover: "rail-hover", active: "sidebar-accent", selectedBg: "sidebar-accent", selectedFg: "sidebar-accent-foreground", edge: null },
  chip: { bg: "muted", fg: "primary", hover: "wash-hover", active: "secondary", selectedBg: "primary", selectedFg: "primary-foreground", edge: null },
  /** No surface of its own: an icon inside a field or a row, which the surface around it draws. */
  plain: { bg: null, fg: "primary", hover: "wash-hover", active: "secondary", selectedBg: "muted", selectedFg: "primary", edge: null }
};

/**
 * The app's button: one size that sets its height, padding, radius, text and gap together,
 * with `variant` for meaning, and hover, pressed, focus, selected and disabled states inside it.
 */
export function Button(props: {
  label: string;
  onPress: () => void;
  variant?: Variant;
  size?: "sm" | "md";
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
  const background = () => {
    const role = backgroundRole();
    return role ? color(role) : "transparent";
  };
  const edge = () => {
    const role = look().edge;
    return role ? color(role) : "transparent";
  };
  const height = () => props.size === "sm"
    ? props.iconOnly ? "size-7 items-center justify-center rounded-md" : "min-h-7 flex-row items-center gap-1.5 rounded-md px-2.5"
    : props.iconOnly ? "size-9 items-center justify-center rounded-md" : "min-h-9 flex-row items-center gap-2 rounded-md px-3";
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
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}
    onPress={props.onPress}
  >
    {props.icon && <Icon name={props.icon} color={foregroundRole()} size={props.size === "sm" ? 15 : 17} />}
    {!props.iconOnly && <Text class="shrink text-sm font-medium" style={{ color: color(foregroundRole()) }}>{props.label}</Text>}
  </BaseButton>;
}

/** A single-value slider with the app's track, thumb, and keyboard focus styles. */
export function Slider(props: {
  label: string; value: number; min: number; max: number; step: number; disabled?: boolean;
  testID?: string; onChange: (value: number) => void; onChangeEnd: (value: number) => void;
}) {
  return <BaseSlider testID={props.testID} accessibilityLabel={props.label} value={props.value}
    min={props.min} max={props.max} step={props.step} disabled={props.disabled}
    class="w-full" trackClass="h-8 justify-center disabled:opacity-50"
    indicatorClass="h-1.5 rounded-full bg-muted" rangeClass="rounded-full bg-primary"
    thumbClass="size-4 rounded-full border border-border bg-card focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50"
    onChange={({ value }) => { if (typeof value === "number") props.onChange(value); }}
    onChangeEnd={({ value }) => { if (typeof value === "number") props.onChangeEnd(value); }} />;
}

/** A save toggle with a brief heart acknowledgement, independent of storage timing. */
export function FavoriteButton(props: {
  selected: boolean; label: string; onPress: () => void; size?: "sm" | "md"; testID?: string; disabled?: boolean;
}) {
  const heart = createMotion();
  const press = () => {
    if (props.disabled) return;
    const adding = !props.selected;
    props.onPress();
    if (!reduceMotion()) {
      void heart.play({ keyframes: { scale: adding ? [1, 0.84, 1.18, 1] : [1, 0.88, 1] }, duration: 260, easing: "easeOut" });
    }
  };
  const small = () => props.size === "sm";
  return <BaseButton testID={props.testID ?? "favorite-word"} accessibilityLabel={props.label} selected={props.selected}
    disabled={props.disabled}
    onPress={press}
    class={`${small() ? "size-8" : "size-12"} items-center justify-center rounded-full transition duration-150 active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100`}
    style={{ backgroundColor: "transparent", cursor: "default" }}
    hoverStyle={{ backgroundColor: color("wash-hover") }}
    activeStyle={{ backgroundColor: color("secondary") }}
    disabledStyle={{ opacity: 0.5 }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}>
    <View style={heart.style}>
      <Glyph icon={props.selected ? filledHeart : Heart} size={small() ? 18 : 30} class={tintClass(props.selected ? "favorite" : "muted-foreground")} style={{ pointerEvents: "none" }} />
    </View>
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
export function TabItem(props: { label: string; selected: boolean; onPress: () => void; testID?: string; children?: JSX.Element }) {
  return <Tab
    testID={props.testID}
    selected={props.selected}
    onPress={props.onPress}
    accessibilityLabel={props.label}
    class="group min-w-0 flex-1 items-start justify-center rounded-t-lg px-3 pt-2 pb-2.5 transition-colors duration-150 hover:bg-card motion-reduce:transition-none"
    style={{ borderBottomWidth: 2, borderBottomColor: "transparent" }}
    selectedStyle={{ backgroundColor: color("muted"), borderBottomColor: color("primary") }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}
  >{props.children}</Tab>;
}

export function Switch(props: { label: string; checked: boolean; onChange: (checked: boolean) => void; testID?: string; disabled?: boolean }) {
  return <BaseSwitch testID={props.testID} accessibilityLabel={props.label}
    checked={props.checked} disabled={props.disabled} onChange={({ checked }) => props.onChange(checked)}
    class="min-h-8 self-start flex-row items-center gap-3 rounded-md"
    trackClass="w-11 rounded-full bg-muted-foreground p-0.5 transition-colors duration-150 motion-reduce:transition-none checked:bg-primary active:bg-foreground checked:active:bg-primary"
    thumbClass="size-5 rounded-full bg-card transition-transform duration-150 motion-reduce:transition-none checked:translate-x-5"
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}>
    <Text class="text-sm font-medium text-foreground">{props.label}</Text>
  </BaseSwitch>;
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
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}
  >
    <Text class="text-sm text-muted-foreground group-aria-pressed:text-primary group-aria-pressed:font-semibold">{props.label}</Text>
  </Toggle>;
}

/** A pictured choice for a sidebar icon, with a visible and accessible selected state. */
export function IconChoice(props: { image: SidebarIcon; label: string; selected: boolean; onPress: () => void; testID: string }) {
  return <Toggle testID={props.testID} accessibilityLabel={props.label} pressed={props.selected}
    onChange={props.onPress} class="items-center gap-1 rounded-lg border p-2"
    style={{ borderColor: color(props.selected ? "primary" : "border"), backgroundColor: color(props.selected ? "muted" : "card") }}
    hoverStyle={{ backgroundColor: color("wash-hover") }}
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}>
    <Image src={sidebarIcons[props.image]} accessible={false} style={{ width: 64, height: 64 }} />
    <Text class="text-xs" style={{ color: color("foreground") }}>{props.label}</Text>
    {props.selected && <Icon name="check" color="primary" />}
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

/** A compact numbered label for a dictionary sense. */
export function SenseNumber(props: { number: number }) {
  return <View testID={`sense-number-${props.number}`} class="min-w-7 shrink-0 items-center justify-center rounded-md px-2 py-1"
    style={{ backgroundColor: color("muted") }}>
    <Text class="text-xs font-semibold tabular-nums" style={{ color: color("primary") }}>{props.number}</Text>
  </View>;
}

type LevelTagKind = "level" | "zk" | "gk" | "cet4" | "cet6" | "ky";

/** A color-coded, noninteractive dictionary level or exam label. */
const labelColors = (kind: LevelTagKind): [string, string] => {
  const bg = readToken(`label-${kind}-bg`);
  const fg = readToken(`label-${kind}-fg`);
  if (bg && fg) return [bg, fg];
  const base = ({
    level: readToken("chart-1") ?? readToken("primary"),
    zk: readToken("chart-5") ?? readToken("success"),
    gk: readToken("chart-4") ?? readToken("warning"),
    cet4: readToken("chart-2") ?? readToken("primary"),
    cet6: readToken("chart-3") ?? readToken("destructive"),
    ky: readToken("chart-2") ?? readToken("accent"),
  } as const)[kind];
  return [
    mixColor(base, readToken("background"), 18) ?? readToken("muted") ?? "transparent",
    mixColor(base, readToken("foreground"), 30) ?? readToken("foreground") ?? "inherit",
  ];
};

export function LevelTag(props: { text: string; kind: LevelTagKind }) {
  const colors = labelColors(props.kind);
  return <View class="shrink-0 rounded-md px-2 py-1" style={{ backgroundColor: colors[0] }}>
    <Text class="text-xs font-semibold" style={{ color: colors[1] }}>{props.text}</Text>
  </View>;
}

/** A compact dictionary grammar label alongside a definition. */
export function GrammarTag(props: { text: string }) {
  return <Text class="shrink-0 text-xs font-semibold leading-7" style={{ color: color("primary") }}>[{props.text}]</Text>;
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

/** A history entry: the favorite control and the word stay together as the list recycles cells. */
export function HistoryRow(props: {
  word: string; detail?: string; selected: boolean; favorite: boolean; favoriteLabel: string;
  disabledFavorite?: boolean; testID?: string; favoriteTestID?: string;
  removeLabel?: string; removeTestID?: string; onRemove?: () => void;
  onSelect: () => void; onToggleFavorite: () => void;
}) {
  return <View testID={props.testID ? `${props.testID}-surface` : undefined}
    class="w-full min-w-0 flex-row items-center gap-1 rounded-lg pr-1 transition-colors duration-150 motion-reduce:transition-none"
    style={{ backgroundColor: props.selected ? color("muted") : "transparent" }}
    hoverStyle={{ backgroundColor: props.selected ? color("muted") : color("wash-hover") }}
    activeStyle={{ backgroundColor: props.selected ? color("muted") : color("secondary") }}>
    <FavoriteButton selected={props.favorite} label={props.favoriteLabel} size="sm"
      disabled={props.disabledFavorite} testID={props.favoriteTestID} onPress={props.onToggleFavorite} />
    <BaseButton testID={props.testID} accessibilityLabel={props.word} selected={props.selected} onPress={props.onSelect}
      class="min-w-0 flex-1 flex-row items-center gap-2 rounded-lg px-2 py-2"
      style={{ cursor: "default", backgroundColor: "transparent" }}
      focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}>
      <View class="min-w-0 flex-1 gap-0.5">
        <Text class="min-w-0 text-base font-semibold"
          style={{ color: color(props.selected ? "primary" : "foreground"), numberOfLines: 1, textOverflow: "ellipsis" }}>{props.word}</Text>
        {Boolean(props.detail) && <Text class="min-w-0 text-sm leading-5"
          style={{ color: color("muted-foreground"), numberOfLines: 1, textOverflow: "ellipsis" }}>{props.detail}</Text>}
      </View>
    </BaseButton>
    {props.onRemove && <Button label={props.removeLabel ?? props.word} icon="trash" iconOnly size="sm"
      variant="plain" testID={props.removeTestID} onPress={props.onRemove} />}
  </View>;
}


/**
 * A searchable picker over the installed font families: typing filters the list, each row is drawn in its
 * own family, and clearing the choice (or choosing nothing) means the system font. A saved family that is no
 * longer installed stays in the list so the current choice still shows. Choosing saves at once.
 */
export function FontPicker(props: {
  label: string;
  value: string;
  families: string[];
  placeholder: string;
  clearLabel: string;
  emptyLabel: string;
  testID: string;
  onSave: (value: string) => void;
}) {
  const items = computed(() => {
    const current = props.value;
    const families = current && !props.families.includes(current)
      ? [current, ...props.families]
      : props.families;
    return families.map((family) => ({ value: family, title: family }));
  });
  return <Combobox
    testID={props.testID}
    inputTestID={props.testID}
    accessibilityLabel={props.label}
    items={items()}
    value={props.value ? [props.value] : []}
    placeholder={props.placeholder}
    cleanable
    clearButtonAccessibilityLabel={props.clearLabel}
    clearButton={<View testID={`${props.testID}-clear`}><Icon name="close" color="muted-foreground" size={15} /></View>}
    triggerButton={<View class="px-1"><Icon name="chevron" color="muted-foreground" size={16} /></View>}
    offset={4}
    onChange={({ value }) => props.onSave(value[0] ?? "")}
    class="min-h-10 min-w-44 flex-1 flex-row items-center gap-1 rounded-(--radius) border px-3"
    style={{ backgroundColor: color("card"), borderColor: color("border") }}
    inputClass="min-w-0 flex-1 text-base"
    inputStyle={{ color: color("foreground"), placeholderColor: color("muted-foreground") }}
    popupClass="rounded-lg border border-border bg-card p-1 shadow-md"
    itemClass="group rounded-md px-2 py-1.5 focus:bg-accent"
    renderItem={(item) => <View class="flex-row items-center gap-2">
      <Text class="min-w-0 flex-1 text-sm" style={{ color: color("foreground"), fontFamily: item.value }}>{item.title}</Text>
      <View class="opacity-0 group-selected:opacity-100"><Icon name="check" color="primary" size={15} /></View>
    </View>}
    empty={<Text class="px-2 py-1.5 text-sm" style={{ color: color("muted-foreground") }}>{props.emptyLabel}</Text>}
  />;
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
    focusVisibleStyle={{ outlineWidth: 2, outlineColor: color("ring"), outlineOffset: 0 }}
    onPress={props.onPress}
  >{props.children}</BaseButton>;
}
