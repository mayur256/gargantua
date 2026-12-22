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
| `uSpaceTexture` | `sampler2D` | 4K equirectangular sky, sampled by ray direction |
| `uResolution` | `vec2` | Drawing buffer size (viewport × pixel ratio) |
| `uCamPos` | `vec3` | Camera position, from the Three.js `PerspectiveCamera` |
| `uCamBasis` | `mat3` | Camera-to-world rotation (columns: right, up, back) |
| `uTanHalfFov` | `float` | `tan(vertical FOV / 2)` |

### Constants

| Constant | Value | Purpose |
|----------|-------|---------|
| `MAX_ITERATIONS` | 256 | Ray march step count |
| `STEP_SIZE` | 0.1 | Ray march step length |
| `ESCAPE_RADIUS` | 20.0 | Rays beyond this, heading outward, see only the sky |
| `MIRROR_X` | (-1, 1, 1) | Maps Three.js world space to the shader's (mirrored on X) |
| `blackholePos` | (0, 0, 0) | Black hole center |
| `innerDiskRadius` | 2.0 | Accretion disk inner edge |
| `outerDiskRadius` | 5.0 | Accretion disk outer edge |
| `diskTwist` | 10.0 | Spiral twist factor |
| `flowRate` | 0.6 | Matter flow speed |

### Algorithm

1. **Camera ray**: Map screen UV to a view-space direction (`-Z` forward, scaled by `uTanHalfFov` and aspect), rotate it to world space with `uCamBasis`, start at `uCamPos`
   - If the camera is outside `ESCAPE_RADIUS`, jump the ray straight to that sphere (or return the sky if it misses)
2. **Angular Momentum**: `h² = |cross(rayPos, rayDir)|²` — conserved quantity for deflection
3. **Ray March Loop** (256 iterations):
   - Check if ray hit event horizon (`dist < 1.0`) → return black
   - Apply gravitational deflection: `rayDir += -1.5 * h² * rayPos / dist⁵ * stepSize`
   - Check disk intersection via y-sign change
   - If in disk: compute Doppler shift, gravitational redshift, density (FBM), color
   - Advance ray position
4. **Escape**: Sample the equirectangular sky with the final ray direction. Mip gradients come from the camera ray in `main()` (where derivatives are defined), using whichever of `u` or a seam-shifted `u` changes less, so there is no line at the seam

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

## Camera and interaction

`GargantuaVisualization.tsx` keeps a `PerspectiveCamera` (90° vertical FOV, starting at
`(0, 2, -10)` looking at the hole) driven by Three.js `TrackballControls`, so the view turns
freely in every direction: sideways, up and over the poles, and a circular drag rolls it.
Scroll or pinch zooms between 6 and 30 units (6 keeps the camera outside the disk's outer edge),
and double-click resets. Panning is off so the hole stays centred. The camera's position and
full orientation are copied into the shader uniforms before each frame, so the lensing is the
same from any angle.

The trackball only moves the camera inside `update()`, so the frame loop polls it every frame
while a drag is held or the camera is easing to a stop, and draws only on frames where the camera
actually moved. While the camera is moving, the drawing buffer drops to half resolution; the
frame after it comes to rest is drawn at full resolution. An idle page draws nothing.

## Tooltips (JavaScript copy of the ray march)

`src/physics/traceRay.ts` repeats the shader's march for a single ray, with the same constants,
force law, step sizes, escape jump and disk test. A tap or hover builds the ray for that pixel the
way `main()` does (`screenRay.ts`) and classifies what it hit: event horizon, photon ring (escaped
after coming within ~1.6 horizon radii, the photon sphere being at 1.5), near or far side of the
disk (with the shader's Doppler factor), bent sky or plain sky. `describeHit.ts` turns that into the
tooltip text. **If you change a constant in `blackhole.frag`, change it in `traceRay.ts` too.**

The "i" labels trace a coarse grid (about 1,000 rays) once each time the camera stops, so they sit
on the lensed image. None of this touches the GPU or causes a redraw.
