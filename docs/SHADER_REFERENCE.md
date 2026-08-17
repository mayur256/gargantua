# Shader Reference

## Overview

The visualization is driven by a custom GLSL fragment shader (`src/shaders/blackhole.frag`) that implements ray marching through a simulated black hole gravitational field.

## Vertex Shader (`blackhole.vert`)

Simple passthrough — transforms position and passes UV coordinates to fragment shader.

```glsl
varying vec2 vUv;
void main() {
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vUv = uv;
}
```

## Fragment Shader (`blackhole.frag`)

### Uniforms

| Uniform | Type | Description |
|---------|------|-------------|
| `uSpaceTexture` | `sampler2D` | 8K space background for lensing fallback |
| `uResolution` | `vec2` | Viewport resolution × pixel ratio |

### Constants

| Constant | Value | Purpose |
|----------|-------|---------|
| `MAX_ITERATIONS` | 256 | Ray march step count |
| `STEP_SIZE` | 0.1 | Ray march step length |
| `camPos` | (0, 2, -10) | Camera position in world space |
| `blackholePos` | (0, 0, 0) | Black hole center |
| `innerDiskRadius` | 2.0 | Accretion disk inner edge |
| `outerDiskRadius` | 5.0 | Accretion disk outer edge |
| `diskTwist` | 10.0 | Spiral twist factor |
| `flowRate` | 0.6 | Matter flow speed |

### Algorithm

1. **UV → Ray Direction**: Map screen UV to normalized ray direction with aspect correction
2. **Angular Momentum**: `h² = |cross(rayPos, rayDir)|²` — conserved quantity for deflection
3. **Ray March Loop** (256 iterations):
   - Check if ray hit event horizon (`dist < 1.0`) → return black
   - Apply gravitational deflection: `rayDir += -1.5 * h² * rayPos / dist⁵ * stepSize`
   - Check disk intersection via y-sign change
   - If in disk: compute Doppler shift, gravitational redshift, density (FBM), color
   - Advance ray position
4. **Escape**: Sample space texture with final ray direction

### Physics Functions

#### Noise & FBM
- `hash(n)` — simple hash for pseudo-random values
- `noise(x)` — 3D value noise with cubic interpolation
- `fbm(pos, octaves, scale, detail, weight)` — fractal Brownian motion for disk density

#### Disk Coloring
- Base color: `mix(vec3(1.0, 0.6, 0.3), vec3(1.0, 0.3, 0.0), density)` — orange to red
- Modulated by: Doppler shift × gravitational shift × optical depth
- Glow additive layer with distance falloff

### Tuning Parameters

To modify the visual appearance:

- **Disk size**: Adjust `innerDiskRadius` / `outerDiskRadius`
- **Spiral tightness**: Modify `diskTwist`
- **Matter speed**: Change `flowRate`
- **Disk density**: Modify FBM parameters in the `fbm()` call
- **Color palette**: Change the `baseColor` mix vectors
- **Glow intensity**: Adjust the `0.6` multiplier in `glowIntensity`
- **Event horizon size**: The `1.0` threshold in `dist < 1.0`

### Potential Improvements

- Add `iTime` uniform for animated disk rotation
- Implement Kerr metric for spinning black hole
- Add relativistic beaming
- Implement proper Einstein ring rendering
- Multi-pass rendering for glow/bloom post-processing
- Adaptive step size based on distance to black hole
