import { Canvas, Path2D, Text, View } from "nsh";
import { Button } from "nsh/base";

export const colors = {
  paper: "#F7F6F0",
  surface: "#FFFEFA",
  aside: "#EFEEE6",
  ink: "#202D27",
  muted: "#5E6A61",
  rule: "#D8DCD1",
  accent: "#245846",
  wash: "#E5EBDE",
  dark: "#1A3028",
  darkRaised: "#2D4940",
  light: "#F4F5EA",
  lightMuted: "#ADBCAD",
  focus: "#91AC72",
  warn: "#8A4635",
};

export const serif = "Georgia, 'Times New Roman', serif";
export const focusRing = { outlineWidth: 2, outlineColor: colors.focus, outlineOffset: 2 };

const icons = {
  book: "M12 6C9 3 5 4 3 5V19C6 18 9 18 12 21C15 18 18 18 21 19V5C19 4 15 3 12 6V21",
  search: "M16 11A5 5 0 1 1 6 11A5 5 0 1 1 16 11M15 15L20 20",
  clock: "M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M12 7V12L15 14",
  bookmark: "M6 4H18V21L12 17L6 21Z",
  settings: "M4 7H10M14 7H20M14 17H20M4 17H10M10 4V10M14 14V20",
  volume: "M3 9H7L12 5V19L7 15H3ZM16 9Q19 12 16 15M19 6Q24 12 19 18",
  arrow: "M5 12H19M14 7L19 12L14 17",
  close: "M6 6L18 18M18 6L6 18",
  check: "M5 12L10 17L19 7",
};

type IconName = keyof typeof icons;

export function Icon(props: { name: IconName; color: string; size?: number }) {
  return <Canvas
    accessible={false}
    style={{ width: props.size ?? 17, height: props.size ?? 17, flexShrink: 0, pointerEvents: "none" }}
    draw={(cx, size) => {
      cx.scale(size.width / 24, size.height / 24);
      cx.strokeStyle = props.color;
      cx.lineWidth = 1.7;
      cx.lineCap = "round";
      cx.lineJoin = "round";
      cx.stroke(new Path2D(icons[props.name]));
    }}
  />;
}

const tones = {
  primary: { fill: colors.accent, active: colors.dark, text: colors.light },
  quiet: { fill: "transparent", active: colors.wash, text: colors.accent },
  chip: { fill: colors.wash, active: colors.rule, text: colors.accent },
  rail: { fill: "transparent", active: colors.darkRaised, text: colors.lightMuted },
};

export function Action(props: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  iconOnly?: boolean;
  tone?: keyof typeof tones;
  selected?: boolean;
  disabled?: boolean;
  class?: string;
  testID?: string;
}) {
  const tone = () => tones[props.tone ?? "quiet"];
  const textColor = () => props.selected && props.tone === "rail" ? colors.light : tone().text;
  return <Button
    testID={props.testID}
    accessibilityLabel={props.label}
    disabled={props.disabled}
    selected={props.selected}
    class={`min-h-9 flex-row items-center gap-2 rounded-md px-3 py-1.5 ${props.class ?? ""}`}
    style={{ backgroundColor: props.selected ? tone().active : tone().fill, cursor: props.disabled ? "default" : "pointer", userSelect: "none" }}
    hoverStyle={{ backgroundColor: tone().active }}
    activeStyle={{ backgroundColor: tone().active, opacity: 0.8 }}
    disabledStyle={{ opacity: 0.55 }}
    focusVisibleStyle={focusRing}
    onPress={props.onPress}
  >
    {props.icon && <Icon name={props.icon} color={textColor()} />}
    {!props.iconOnly && <Text class="shrink text-sm font-medium" style={{ color: textColor() }}>{props.label}</Text>}
  </Button>;
}

export function Rule() {
  return <View class="h-px w-full shrink-0" style={{ backgroundColor: colors.rule }} />;
}

export function Heading(props: { text: string }) {
  return <Text role="header" class="text-base font-semibold" style={{ color: colors.ink }}>{props.text}</Text>;
}

export function Note(props: { text: string; warning?: boolean }) {
  return <Text class="text-sm leading-6" style={{ color: props.warning ? colors.warn : colors.muted }}>{props.text}</Text>;
}
