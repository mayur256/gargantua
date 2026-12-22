# Development Guide

## Commands

```bash
pnpm install        # Install dependencies
pnpm dev            # Start Vite dev server (http://localhost:5173)
pnpm build          # TypeScript compile + Vite production build
pnpm lint           # Run ESLint
pnpm preview        # Preview production build locally
```

## Code Style & Conventions

### TypeScript
- **Strict mode** enabled with `noUnusedLocals`, `noUnusedParameters`
- **ES2022** target, bundler module resolution
- **`verbatimModuleSyntax`** — imports must use `type` keyword for type-only imports
- **`erasableSyntaxOnly`** — no enums or namespaces that require emit
- Named exports for components (e.g., `export const BlackHole = () => {}`)
- Interfaces preferred over types for object shapes

### React Patterns
- Functional components only (arrow functions with named export)
- `useRef` for mutable Three.js scene objects (no re-renders)
- `useEffect` for imperative WebGL setup/teardown
- `useState` for UI state (annotations toggle, speed)
- Cleanup functions in effects to dispose WebGL resources

### Three.js Patterns
- Imperative setup inside `useEffect` (not React Three Fiber)
- Store scene objects in a single ref (`sceneRef`) for coordinated access
- Proper cleanup: `renderer.dispose()`, `geometry.dispose()`, `material.dispose()`
- Handle window resize via `addEventListener` in effect, clean up on unmount
- Pixel ratio clamped: `Math.min(window.devicePixelRatio, 1.5)`

### Shader Development
- GLSL files live in `src/shaders/`
- Imported via Vite `?raw` suffix: `import frag from './shaders/blackhole.frag?raw'`
- Uniforms passed via `THREE.ShaderMaterial({ uniforms: {...} })`
- Current uniforms: `uSpaceTexture` (sampler2D), `uResolution` (vec2), `uCamPos` (vec3), `uCamBasis` (mat3), `uTanHalfFov` (float). See `SHADER_REFERENCE.md`

### Styling
- Inline styles (React `style` prop) — no CSS-in-JS or CSS modules
- CSS files for global resets only (`index.css`, `App.css`)
- Injected `<style>` tags for animations (e.g., pulse keyframes)
- All measurement in viewport units (`100vw`, `100vh`)
- Black background (`#000`) everywhere

### ESLint
- Flat config format (`eslint.config.js`)
- Extends: `js.configs.recommended`, `tseslint.configs.recommended`
- Plugins: `react-hooks` (recommended), `react-refresh` (vite rules)
- Ignores: `dist/`

## File Organization Rules

1. **One component per file** — named export matching filename
2. **Shaders in `src/shaders/`** — `.vert` and `.frag` extensions
3. **Custom hooks in `src/hooks/`** — `use` prefix
4. **Public assets in `public/`** — directly served at root URL
5. **Source assets in `src/assets/`** — processed by Vite bundler

## Performance Considerations

- Pixel ratio cap at 1.5 (mobile/4K performance)
- Ray march iterations at 256 (GPU-intensive, may need reduction for mobile)
- Space texture is 8K resolution (`space_8k.jpg`) — large download
- No LOD or adaptive quality currently implemented
- No `iTime` uniform in main component — avoids per-frame shader recompilation pressure

## Known Technical Debt

- `useBlackHole` hook is a stub (unused `config` parameter, empty `updateAnimationSpeed`)
- `Controls` component is built but commented out in main visualization
- `showAnnotations` defaults to `false` — annotations exist but are hidden
- `BlackHole.tsx` and `BlackHoleWithAnnotations.tsx` are earlier prototypes (may be removed)
- `index.html` title still says "Vite + React + TS" (should be "Gargantua")
- `src/assets/multi_colored.png` appears unused
