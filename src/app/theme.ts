import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * The cyanotype preset.
 *
 * Documan's palette is Prussian ink on blueprint paper, so the whole surface
 * ramp is rebuilt in those colours rather than tinted on top of Aura's slate.
 * Two decisions carry the design:
 *
 *   `primary` is amber, not ink. In PrimeNG, primary is what marks a chosen
 *   option — which in this app is always part of the address. Making primary
 *   amber is what keeps the rule "amber marks the address" true for every
 *   component without per-component overrides. Actions that are not addresses
 *   (download, search) ask for the `contrast` severity, which is ink.
 *
 *   Corners are 2px throughout: a drafting-template corner, not a rounded UI
 *   corner. Aura's 6px default reads as consumer software and fights the
 *   technical-plate direction.
 */
export const Cyanotype = definePreset(Aura, {
  primitive: {
    borderRadius: {
      none: '0',
      xs: '2px',
      sm: '2px',
      md: '2px',
      lg: '2px',
      xl: '3px',
    },
    /**
     * Aura's `red` is Tailwind's, which on this palette reads as a warning
     * sticker rather than a drawing correction. Rebuilt around the brick red
     * the app already used by hand in six places — `--alarm` in styles.css —
     * so `severity="danger"` and a hand-drawn destructive control agree.
     */
    red: {
      50: '#fbf0f0',
      100: '#f6dcdd',
      200: '#eebabc',
      300: '#e08f92',
      400: '#c9575c',
      500: '#a4262c',
      600: '#8f2126',
      700: '#741b1f',
      800: '#571417',
      900: '#3b0e10',
      950: '#200708',
    },
    // Highlighter amber. 7.3:1 against ink at 500.
    amber: {
      50: '#fdf6e3',
      100: '#fbe9b8',
      200: '#f8d989',
      300: '#f4c855',
      400: '#f1b62c',
      500: '#eda200',
      600: '#d18f00',
      700: '#a87200',
      800: '#7d5600',
      900: '#553a00',
      950: '#2e2000',
    },
  },
  semantic: {
    primary: {
      50: '{amber.50}',
      100: '{amber.100}',
      200: '{amber.200}',
      300: '{amber.300}',
      400: '{amber.400}',
      500: '{amber.500}',
      600: '{amber.600}',
      700: '{amber.700}',
      800: '{amber.800}',
      900: '{amber.900}',
      950: '{amber.950}',
    },
    // Ink by default; panels drawn on ink switch this to amber in CSS.
    focusRing: {
      width: '2px',
      style: 'solid',
      color: '{surface.950}',
      offset: '2px',
      shadow: 'none',
    },
    formField: {
      borderRadius: '{border.radius.sm}',
      focusRing: { width: '2px', offset: '2px', color: '{surface.950}', shadow: 'none' },
    },
    /**
     * Aura defines `surface`, `text`, `content` and primary's four role
     * colours per colour scheme, not at the top of `semantic`. An override
     * placed one level too high is not an error — it is merged in and then
     * never read, so the palette silently stays Aura's slate. Every colour
     * that Aura scopes to a scheme has to be overridden here to take effect.
     *
     * Only `light` is defined: `darkModeSelector` is false in app.config, so
     * the dark scheme is never emitted.
     */
    colorScheme: {
      light: {
        primary: {
          color: '{amber.500}',
          // Amber is only ever legible with ink on top of it, never white.
          contrastColor: '{surface.950}',
          hoverColor: '{amber.400}',
          activeColor: '{amber.600}',
        },
        /**
         * Blueprint paper through to Prussian ink.
         *
         * The six steps the app names in `styles.css` are taken from there
         * rather than restated here — a preset value is emitted into CSS
         * verbatim, so `var()` resolves at paint like any other. That keeps one
         * definition of the palette: change `--paper` and both the hand-drawn
         * controls and every PrimeNG component move together. The unnamed steps
         * are interpolation between them, not decisions, so they stay literal.
         */
        surface: {
          0: 'var(--card)',
          50: 'var(--sheet)',
          100: 'var(--paper)',
          200: 'var(--wash)',
          300: '#c3cedd',
          400: '#9aa9bf',
          500: 'var(--slate)',
          600: '#47576f',
          700: '#33455c',
          800: '#22344a',
          900: '#16293e',
          950: 'var(--ink)',
        },
        text: {
          color: '{surface.950}',
          hoverColor: '{surface.950}',
          mutedColor: '{surface.500}',
          hoverMutedColor: '{surface.600}',
        },
        content: {
          background: '{surface.0}',
          hoverBackground: '{surface.50}',
          borderColor: '{surface.200}',
        },
      },
    },
  },
  components: {
    card: {
      root: { background: '{surface.0}', borderRadius: '{border.radius.sm}', shadow: 'none' },
      body: { padding: '1rem', gap: '0.25rem' },
    },
    tag: {
      root: {
        fontSize: '0.6875rem',
        fontWeight: '500',
        padding: '2px 0.5rem',
        borderRadius: '{border.radius.sm}',
      },
      // Theory / Lab markers: quiet, never competing with the address.
      secondary: { background: '{surface.100}', color: '{surface.500}' },
      // File extensions, set in ink as data rather than drawn as an icon.
      contrast: { background: '{surface.950}', color: '{surface.0}' },
    },
    // The current page is a position, not an address, so it is marked in ink.
    paginator: {
      navButton: {
        selectedBackground: '{surface.950}',
        selectedColor: '{surface.0}',
        borderRadius: '{border.radius.sm}',
      },
    },
    button: {
      root: {
        borderRadius: '{border.radius.sm}',
        paddingX: '1rem',
        paddingY: '0.5rem',
        label: { fontWeight: '500' },
      },
      /**
       * Every button in the app is solid, so `secondary` has to be a colour and
       * not an absence of one. Aura fills it with `surface.100`, which on this
       * palette is exactly `--paper` — a secondary button drawn on the page
       * background is invisible, and reads as text a reader will not think to
       * press. Filled with the rule wash instead, one step darker than the
       * paper it sits on, so it is quieter than an ink action without ceasing
       * to be a button.
       */
      colorScheme: {
        light: {
          root: {
            secondary: {
              background: '{surface.200}',
              hoverBackground: '{surface.300}',
              activeBackground: '{surface.400}',
              borderColor: '{surface.200}',
              hoverBorderColor: '{surface.300}',
              activeBorderColor: '{surface.400}',
              color: '{surface.900}',
              hoverColor: '{surface.950}',
              activeColor: '{surface.950}',
            },
          },
        },
      },
    },
    // DataView supplies the list/grid plumbing and the paginator; the chrome
    // around it is not wanted, so every surface it draws is made transparent.
    dataview: {
      root: { borderWidth: '0', borderRadius: '0', padding: '0' },
      header: { background: 'transparent', padding: '0 0 0.75rem 0', borderWidth: '0' },
      content: { background: 'transparent', padding: '0' },
      footer: { background: 'transparent', borderWidth: '0', padding: '0' },
      paginatorTop: { borderWidth: '0' },
      paginatorBottom: { borderWidth: '0' },
    },
    toolbar: {
      root: {
        background: '{surface.950}',
        borderColor: 'transparent',
        borderRadius: '0',
        padding: '1rem 0',
      },
    },
    message: {
      root: { borderRadius: '{border.radius.sm}' },
      content: { padding: '0.75rem 1rem' },
    },
    skeleton: { root: { borderRadius: '{border.radius.sm}', background: '{surface.200}' } },
  },
});
