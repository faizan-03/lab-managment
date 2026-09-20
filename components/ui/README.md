# LabTrack design system

Reference for composing pages. Read this before editing any screen.

## Principles

1. **Reach for a component before a `className`.** If three pages need the same
   thing, it belongs here, not repeated three times.
2. **One idea per surface.** A card that shows a class, its instructor, its
   counts and six buttons is why screens feel complex. Push secondary actions
   into a `RowActions` group or a toolbar.
3. **State is a colour, not a sentence.** Use the semantic tokens so "complete"
   reads as complete before the label is read.
4. **Empty is a question.** Answer it with `EmptyState`, including what to do
   next or who can do it.

## Tokens

Set in `app/globals.css`. Never hard-code an `hsl()` that one of these covers.

### Elevation — use the utility, not a shadow
`elev-1` resting card · `elev-2` raised/hover · `elev-3` modal, popover ·
`elev-4` tooltip. `elev-hover` adds a lift transition for interactive surfaces.

Depth in a dark UI comes from the surface getting **lighter**, not darker
shadow.

If you need a surface colour on its own, reference one variable at a time —
`--surface-1`, `--surface-2`, `--surface-3` or `--surface-4`. Do not write a
range: Tailwind v4 scans this file too, so `1..4` inside a class-shaped string
is emitted as real, invalid CSS and breaks every page.

### Semantic colour
Each has a text colour, a `-surface` and a `-border`:

```
--success  --success-surface  --success-border
--warning  --warning-surface  --warning-border
--info     --info-surface     --info-border
--destructive  --danger-surface  --danger-border
```

### Role accent
`--accent-role` is set by the layout per portal (indigo admin, amber
instructor, sky class admin, emerald student). Use
`hsl(var(--accent-role))` for anything that should carry the portal's identity —
primary buttons, focus rings, active states. **Do not hard-code indigo.**

### Type
`t-display` `t-h1` `t-h2` `t-body` `t-caption`. Prefer these to ad-hoc
`text-lg font-semibold` so hierarchy stays consistent.

### Motion
`lib/ui/motion.ts` exports `fade`, `rise`, `stagger`, `dialog`, `slideIn`,
`pop`, `press`, `liftOnHover`, plus `DUR`/`EASE_OUT`.

Gate JS animation on `useReducedMotion()` from framer-motion — the CSS already
honours the setting, but JS does not.

```tsx
const reduce = useReducedMotion();
<motion.div variants={reduce ? undefined : rise} initial="hidden" animate="show" />
```

Keep travel small (≈6px). A long entrance delays the moment content is readable.

## Components

All from `@/components/ui/<file>`.

| Component | Props | Use for |
|---|---|---|
| `Card` `CardHeader` `CardTitle` `CardDescription` `CardContent` `CardFooter` | `interactive?` on `Card` | Any surface. `interactive` only when the whole card is a click target. |
| `Button` | `variant`: default/destructive/outline/secondary/ghost/link/success · `size`: default/sm/lg/icon/xs · `asChild` | Actions. `default` carries the role accent. |
| `Badge` | `variant`: default/secondary/destructive/outline/success/warning/info | Short status. |
| `Input` `Label` | native props | Forms. |
| `Select` (`select-dark`) | native `<select>` props | Dropdowns. |
| `Modal` | `isOpen` `onClose` `title` `description?` `maxWidth?` | Forms in an overlay. |
| `AlertDialog` | `isOpen` `onClose` `onConfirm` `title` `description` `confirmText?` `cancelText?` `isDestructive?` `isLoading?` | Confirmations. |
| `PageHeader` | `title` `description?` `actions?` | **Every page starts with this.** |
| `SectionHeading` | `children` `count?` `action?` | A labelled band within a page. |
| `EmptyState` | `icon?` `title` `hint?` `action?` `tone?`: neutral/blocked | Any empty list. `blocked` when the user cannot fix it themselves. |
| `StatCard` | `icon?` `label` `value` `hint?` `tone?`: accent/success/warning/info/neutral | Dashboard figures. |
| `Tabs` | `items: {value,label,badge?,icon?}[]` `value` `onChange` | Controlled — the page keeps owning its state. |
| `Toolbar` | `children` `end?` | Search/filters above a list. |
| `RowActions` | `children` | Row buttons; fades in on hover at desktop, always visible on touch. Parent row needs `group`. |
| `Avatar` | `name` `src?` `size?`: sm/md/lg | People. Initials + hashed hue when no photo. |
| `Tooltip` | `label` `side?` `children` | Icon-button labels. Still give the button a real `aria-label`. |
| `StatusDot` | `tone`: success/warning/danger/info/neutral/accent · `pulse?` | Inline state where text already says what it is. |
| `Skeleton` `CardSkeleton` `StatSkeleton` `TableSkeleton` | — | Loading. |

## Accessibility

- Every icon-only button needs `aria-label`.
- Never remove focus styling; the global `:focus-visible` ring is deliberate.
- Don't convey state by colour alone — pair a `StatusDot` with text.
- Interactive elements are `<button>` or `<Link>`, never a `<div onClick>`.
