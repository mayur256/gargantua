# Gargantua - Project Overview

## What Is This?

Gargantua is a proof-of-concept interactive visualization of the Gargantua black hole (inspired by the film *Interstellar*). It renders a scientifically-inspired black hole with gravitational lensing, an accretion disk, photon sphere, and event horizon using custom GLSL shaders running on a Three.js WebGL canvas within a React application.

## Tech Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Framework | React | 19.1.0 |
| Language | TypeScript | 5.8.3 |
| 3D Engine | Three.js | 0.177.0 |
| Shaders | GLSL (custom) | - |
| Tooltips | react-tooltip | 5.29.1 |
| Build Tool | Vite | 7.0.0 |
| Package Manager | pnpm | - |
| Linting | ESLint 9 (flat config) | 9.29.0 |

## Architecture

```
src/
├── main.tsx                          → Entry point (React StrictMode, createRoot)
├── App.tsx                           → Root component, renders GargantuaVisualization
├── App.css / index.css               → Minimal fullscreen CSS reset
├── components/
│   ├── BlackHole.tsx                 → Basic shader component (orthographic, earlier prototype)
│   ├── BlackHoleWithAnnotations.tsx  → Prototype with tooltip annotations
│   ├── GargantuaVisualization.tsx    → **MAIN ACTIVE COMPONENT** (perspective camera, texture, full physics)
│   └── Controls.tsx                  → UI panel (built but currently commented out)
├── hooks/
│   └── useBlackHole.ts              → Custom hook (minimal/stub, for future use)
├── shaders/
│   ├── blackhole.vert               → Passthrough vertex shader
│   └── blackhole.frag               → Complex ray-marching fragment shader
├── assets/
│   └── multi_colored.png            → Unused asset (disk coloring experiment)
```

## Rendering Pipeline

1. **Entry**: `App.tsx` renders `GargantuaVisualization`
2. **Setup**: Creates Three.js scene with `PerspectiveCamera` (FOV 75)
3. **Texture**: Loads `public/space_8k.jpg` as background for gravitational lensing
4. **Geometry**: Fullscreen plane sized to match camera FOV
5. **Shader**: Custom GLSL fragment shader does all visual work via ray marching
6. **Loop**: `requestAnimationFrame` drives continuous rendering

## Shader Physics (Fragment Shader)

The fragment shader implements physically-inspired rendering:

- **Ray Marching**: 256 iterations, step size 0.1
- **Gravitational Lensing**: Schwarzschild-like deflection formula
- **Accretion Disk**: Detected via y-axis sign change during ray march
- **Doppler Shift**: Based on matter flow velocity relative to ray direction
- **Gravitational Redshift**: Proportional to distance from event horizon
- **FBM Noise**: Fractal Brownian Motion for disk density variation (5 octaves)
- **Temperature Gradient**: Orange → deep red coloring based on density
- **Optical Depth**: Disk opacity calculation
- **Fallback**: Space texture sampling when ray escapes the system

## Key Design Decisions

- **Imperative Three.js** (not React Three Fiber) — direct control over WebGL pipeline
- **Raw GLSL shaders** loaded via Vite's `?raw` imports
- **Pixel ratio clamped to 1.5** — performance optimization for high-DPI displays
- **Inline styles** throughout — no CSS modules or styled-components
- **No animation time uniform** in main component — static but dynamic-looking render
- **Prototype components retained** — `BlackHole.tsx` and `BlackHoleWithAnnotations.tsx` are earlier iterations
