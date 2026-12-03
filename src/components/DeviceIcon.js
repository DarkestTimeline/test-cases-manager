import {
  CpuIcon,
  DesktopIcon,
  LaptopIcon,
  PhoneIcon,
  TabletIcon,
} from "./icons";

const ICONS = {
  phone: PhoneIcon,
  tablet: TabletIcon,
  laptop: LaptopIcon,
  desktop: DesktopIcon,
};

// Just the icon for a device type (no badge around it).
export function DeviceTypeIcon({ type, size = 18, className }) {
  const Icon = ICONS[type] ?? CpuIcon;
  return <Icon size={size} className={className} />;
}

// A device type icon in a small rounded badge.
export default function DeviceIcon({ type, size = "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-md" : "h-10 w-10 rounded-lg";

  return (
    <span
      className={`flex shrink-0 items-center justify-center bg-primary-light text-primary ${box}`}
    >
      <DeviceTypeIcon type={type} size={size === "sm" ? 18 : 22} />
    </span>
  );
}
