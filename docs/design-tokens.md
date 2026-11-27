# Design Tokens — ALLAM Textile ERP

Extracted from `C:\Users\Muhammad Allam\Downloads\stitch_garment_factory_erp_desktop_ui\stitch_garment_factory_erp_desktop_ui\garment_erp_desktop\DESIGN.md` and HTML exports (`_1`, `_2`, `_3`, `dtf`).

## 1. Colors
- **Surface & Background**:
  - `surface` / `background` / `surface-bright`: `#f7f9fb`
  - `surface-container-lowest`: `#ffffff`
  - `surface-container-low`: `#f2f4f6`
  - `surface-container`: `#eceef0`
  - `surface-container-high`: `#e6e8ea`
  - `surface-container-highest` / `surface-variant`: `#e0e3e5`
  - `surface-dim`: `#d8dadc`
  - `inverse-surface`: `#2d3133` (used in HTML shell title bar & status bar; prose spec also mentions `#0F172A`)
  - `inverse-on-surface`: `#eff1f3`
- **Brand / Primary**:
  - `primary`: `#00288e`, `on-primary`: `#ffffff`
  - `primary-container`: `#1e40af`, `on-primary-container`: `#a8b8ff`
  - `primary-fixed`: `#dde1ff`, `primary-fixed-dim`: `#b8c4ff`, `on-primary-fixed`: `#001453`
- **Secondary**:
  - `secondary`: `#565e74`, `on-secondary`: `#ffffff`
  - `secondary-container` / `secondary-fixed`: `#dae2fd`, `on-secondary-fixed`: `#131b2e`
- **Tertiary / Alerts**:
  - `tertiary`: `#5b2400`, `tertiary-container`: `#7f3500`, `tertiary-fixed`: `#ffdbca`, `on-tertiary-fixed`: `#341100`
  - Semantic prose accents: Emerald `#10B981`, Amber `#F59E0B`, Orange `#F97316`, Rose `#EF4444`
- **Error & Outline**:
  - `error`: `#ba1a1a`, `on-error`: `#ffffff`, `error-container`: `#ffdad6`, `on-error-container`: `#93000a`
  - `outline`: `#757684`, `outline-variant`: `#c4c5d5`

## 2. Typography
- **Font Family**: `Cairo` (bundled locally via `@fontsource/cairo`, Western digits `0-9`, `tabular-nums`)
- **Scale**:
  - `title-bar`: 12px / 16px (600)
  - `headline-lg`: 22px / 30px (700)
  - `headline-md`: 18px / 26px (600)
  - `headline-sm`: 15px / 22px (600)
  - `body-lg`: 14px / 22px (500)
  - `body-md`: 13px / 20px (400)
  - `body-sm`: 11.5px / 17px (400)
  - `table-data`: 12.5px / 18px (500)
  - `label-md`: 12px / 16px (600)
  - `label-sm`: 10.5px / 14px (600)
  - `status-bar`: 11px / 14px (500)

## 3. Border Radius
- `DEFAULT`: `0.25rem` (4px)
- `lg`: `0.5rem` (8px)
- `xl`: `0.75rem` (12px)
- `full`: `9999px`

## 4. Spacing
- `space-xs`: `0.25rem` (4px)
- `space-sm`: `0.375rem` (6px)
- `space-md`: `0.75rem` (12px)
- `space-lg`: `1.125rem` (18px)
- `space-xl`: `1.5rem` (24px)
- `gutter-compact`: `0.5rem`, `gutter`: `0.75rem`, `margin`: `1rem`

## 5. Shadows / Elevation
- Level 1 (Cards & Header/Sidebar): `shadow-sm` / `0 1px 8px rgba(0, 0, 0, 0.04)` / `0 1px 3px rgba(15, 23, 42, 0.05)`
- Level 2 (Dropdowns/Flyouts): `0 4px 12px rgba(15, 23, 42, 0.10)`
- Level 3 (Modals): `0 12px 28px rgba(15, 23, 42, 0.18)`
