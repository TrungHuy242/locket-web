// Unified icon entry point: delegates every <Icon /> and <SymbolIcon /> to Lucide-based AppIcon.jsx
// so the entire application uses one consistent SF-Symbols-inspired vector icon system.
import { AppIcon, AppSymbolIcon, ICON_REGISTRY, SYMBOL_REGISTRY } from '../components/icons/AppIcon.jsx';

export const ICONS = ICON_REGISTRY;
export const SYMBOLS = SYMBOL_REGISTRY;
export { AppIcon };

export function Icon({ name, size, strokeWidth, color, fill, className = '', style, ...rest }) {
  return (
    <AppIcon
      name={name}
      size={size}
      strokeWidth={strokeWidth}
      color={color}
      fill={fill}
      className={className}
      style={style}
      {...rest}
    />
  );
}

export function SymbolIcon({ name, size, strokeWidth, className = '', ...rest }) {
  return (
    <AppSymbolIcon
      name={name}
      size={size}
      strokeWidth={strokeWidth}
      className={className}
      {...rest}
    />
  );
}
