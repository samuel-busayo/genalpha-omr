# GenAlpha OMR Mobile Companion — Directory Structure

This document details the folder structure and responsibilities of the `mobile` codebase.

```
mobile/
├── .github/                # GitHub workflows and actions
│   └── workflows/
│       └── ci.yml          # Automated typecheck, linter, tests, doctor CI
├── app/                    # Expo Router file-based screens and group layouts
│   ├── (app)/              # Authenticated session tab screens group
│   │   ├── _layout.tsx     # bottom navigation bar tabs navigator
│   │   ├── dashboard.tsx   # home dashboard
│   │   ├── scanner.tsx     # capture scanner view placeholder
│   │   ├── sync.tsx        # offline sync dashboard placeholder
│   │   └── settings.tsx    # examiner options & sign out flow
│   ├── (auth)/             # Unauthenticated stack navigator screen group
│   │   ├── _layout.tsx
│   │   └── login.tsx       # sign-in portal
│   ├── _layout.tsx         # root app gate navigator, initialization gate
│   ├── +not-found.tsx      # routing fallbacks screen
│   └── modal.tsx           # overlay sheets stack
├── assets/                 # App assets (icons, splash screens, logos)
├── docs/                   # Platform engineering and architectural manuals
└── src/                    # App source code core
    ├── components/         # Shared global UI components library
    │   └── ui/             # Buttons, Cards, Inputs, StatusChips, Spinners
    ├── config/             # Config variables validators (Zod)
    ├── database/           # SQLite client singleton, migrations and base repository
    │   └── repositories/   # Entity queries database interfaces
    ├── hooks/              # Custom shared React hooks
    │   └── animations/     # Reanimated fade, scale, slide, shake, success anims
    ├── localization/       # String localization translation registries (i18n)
    ├── providers/          # Global context providers (Theme, TanStack Query)
    ├── store/              # Zustand global store engines (Auth, UI, Settings)
    ├── storage/            # Device filesystem and secure storage helpers
    └── utils/              # Generic utility helpers (Logger, Error Handlers)
```
