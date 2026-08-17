# Critical Findings & Action Items

Items worth tracking and potentially committing fixes for.

## High Priority

### 1. No Time-Based Animation in Main Component
**File**: `src/components/GargantuaVisualization.tsx`  
**Issue**: The main visualization does NOT pass an `iTime` uniform to the shader. The accretion disk is static. The earlier `BlackHole.tsx` prototype has `iTime` but it's not the active component.  
**Impact**: No visible rotation/flow in the accretion disk.  
**Fix**: Add `iTime` uniform to the shader material and update it in the animation loop.

### 2. Controls Component Commented Out
**File**: `src/components/GargantuaVisualization.tsx` (lines with `{/* <Controls ... /> */}`)  
**Issue**: The Controls component is fully built but commented out. `showAnnotations` is hardcoded to `false`.  
**Impact**: Users cannot interact with the visualization (no speed control, no annotation toggle).  
**Fix**: Uncomment Controls, wire up state properly.

### 3. `useBlackHole` Hook is a Stub
**File**: `src/hooks/useBlackHole.ts`  
**Issue**: The hook accepts a `config` object but `updateAnimationSpeed` is empty and the hook isn't used anywhere.  
**Impact**: Dead code. No shared state management for the visualization.  
**Fix**: Either implement it properly or remove it to reduce confusion.

---

## Medium Priority

### 4. HTML Title Not Updated
**File**: `index.html`  
**Issue**: `<title>Vite + React + TS</title>` — should be "Gargantua Black Hole"  
**Fix**: Update the title tag.

### 5. Large Asset in Public Directory
**File**: `public/space_8k.jpg`  
**Issue**: An 8K resolution texture will be a large download for users. No loading indicator exists.  
**Impact**: Slow initial load, blank screen while texture loads.  
**Fix**: Add a loading state/spinner, consider a lower-res preview texture, or implement progressive loading.

### 6. Prototype Components Still Present
**Files**: `src/components/BlackHole.tsx`, `src/components/BlackHoleWithAnnotations.tsx`  
**Issue**: These are earlier iterations that use a different camera setup (orthographic) and different uniforms (`iTime`, `iResolution`). They're not rendered anywhere.  
**Impact**: Code confusion, increased bundle size (tree-shaking should handle it, but source noise remains).  
**Fix**: Move to a `/prototypes` folder or remove if no longer needed.

### 7. Unused Asset
**File**: `src/assets/multi_colored.png`  
**Issue**: Not imported or referenced anywhere in the codebase.  
**Fix**: Remove or document its intended purpose.

---

## Low Priority

### 8. No Error Boundary
**Issue**: If Three.js or shader compilation fails, the app will crash without user feedback.  
**Fix**: Add a React Error Boundary around the visualization.

### 9. No Mobile/Performance Adaptation
**Issue**: 256 ray march iterations at 8K texture resolution is GPU-intensive. No detection of device capability.  
**Fix**: Consider adaptive quality settings, reduced iterations on mobile, or a quality selector.

### 10. Accessibility
**Issue**: No `aria-label` on interactive annotation dots. No keyboard navigation for tooltips. No reduced-motion media query.  
**Fix**: Add ARIA attributes, keyboard support, and `prefers-reduced-motion` handling.

---

## Tracking Summary

| # | Issue | Severity | Effort |
|---|-------|----------|--------|
| 1 | No iTime animation | High | Low |
| 2 | Controls commented out | High | Low |
| 3 | Stub hook | High | Low |
| 4 | Wrong HTML title | Medium | Trivial |
| 5 | Large texture, no loading | Medium | Medium |
| 6 | Prototype components | Medium | Low |
| 7 | Unused asset | Medium | Trivial |
| 8 | No error boundary | Low | Low |
| 9 | No mobile adaptation | Low | High |
| 10 | Accessibility gaps | Low | Medium |
