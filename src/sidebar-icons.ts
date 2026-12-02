import cozydict from "../assets/icons/cozydict.png";
import orange from "../assets/app-icon.png";
import gray from "../assets/icons/gray.png";
import siamese from "../assets/icons/siamese.png";
import white from "../assets/icons/white.png";

export const sidebarIcons = { cozydict, orange, gray, siamese, white } as const;
export type SidebarIcon = keyof typeof sidebarIcons;

export function isSidebarIcon(value: unknown): value is SidebarIcon {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(sidebarIcons, value);
}
