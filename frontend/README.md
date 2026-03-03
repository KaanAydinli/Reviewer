# Frontend

Next.js application serving the client UI.

## Run

```bash
npm install
npm run dev
```

Runs on [http://localhost:3000](http://localhost:3000).

## Project Structure

```
src/
├── app/              # Pages (file-based routing)
│   ├── layout.tsx    # Root layout (shared across all pages)
│   ├── page.tsx      # Home page (/)
│   ├── globals.css   # Global styles
│   └── dashboard/    # /dashboard route
│       └── page.tsx
├── components/       # Reusable UI components
│   ├── ui/           # Base primitives (buttons, inputs, etc.)
│   └── Header.tsx
├── hooks/            # Custom React hooks
└── lib/              # Utilities, API clients, helpers
```

### `app/` — Pages & Routing

Next.js uses file-based routing. Every folder inside `app/` becomes a URL route, and the `page.tsx` inside it defines what renders at that route. `layout.tsx` files wrap child pages with shared UI (navbar, sidebar, etc.).

### `components/` — Reusable UI

Shared React components used across multiple pages. Keep them focused and self-contained. The `ui/` subfolder is for base primitives (buttons, modals, inputs) while top-level files are feature-specific components.

### `hooks/` — Custom React Hooks

Reusable stateful logic extracted out of components. Any function that uses React internals (`useState`, `useEffect`, `useRef`, etc.) and is shared across components belongs here.

Examples:

- `useAuth()` — check login state, get current user session
- `useProject(id)` — fetch and cache project data
- `useDebounce(value, delay)` — debounce a rapidly changing value (e.g. search input)
- `useMediaQuery(query)` — respond to viewport size changes

### `lib/` — Utilities & API Clients

Plain TypeScript logic that has nothing to do with React. Helper functions, API wrappers, constants, type definitions, and configuration.

Examples:

- `api.ts` — fetch/axios wrapper with base URL, auth headers, error handling
- `utils.ts` — date formatting, string manipulation, general helpers
- `constants.ts` — app-wide constants (roles, status enums, etc.)
- `types.ts` — shared TypeScript interfaces and types

**Rule of thumb**: if it uses React hooks → `hooks/`. If it's pure logic → `lib/`.

## Adding a New Page

Create a folder under `src/app/` with a `page.tsx`:

```
src/app/settings/page.tsx        →  /settings
src/app/project/[id]/page.tsx    →  /project/:id (dynamic route)
src/app/project/[id]/edit/page.tsx → /project/:id/edit (nested)
```

## Adding a Component

Place reusable components in `src/components/`:

```
src/components/ProjectCard.tsx
src/components/ui/Modal.tsx
```

## Conventions

- **File naming**: PascalCase for components (`AuthCard.tsx`, `Header.tsx`)
- **Component naming**: PascalCase export matching the filename (`export function AuthCard()`)
- **Pages**: Always export a `default` function from `page.tsx`
- **Layouts**: Use `layout.tsx` in a route folder to wrap child pages with shared UI
- **Styles**: Use `globals.css` for global styles, component-level CSS modules or inline styles otherwise
