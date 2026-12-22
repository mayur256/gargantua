# Gargantua Black Hole Visualization

An interactive, scientifically inspired visualization of the Gargantua black hole built with React, TypeScript, Three.js, and custom GLSL shaders.

## Features

- **3D camera**: Drag to turn the view any way (sideways, over the poles, or roll it), scroll or pinch to zoom, double-click to reset
- **Gravitational Lensing**: Simulates light bending around the black hole
- **Event Horizon**: Accurate representation of the point of no return
- **Accretion Disk**: Animated rotating disk with temperature gradients
- **Photon Sphere**: Glowing ring where photons orbit the black hole
- **Tap to explain**: Tap, click or hover over any part of the image to learn what it is (event horizon, photon ring, bright or dim side of the disk, the lensed far side, bent starlight), with a live number for that spot
- **Labels**: The "i" button shows named dots that follow the view
- **Views**: The Views button glides the camera to a classic, edge-on, top, bottom, close-up or far view
- **Loading screen**: Shown while the sky loads and the first frame is drawn, with a clear message if WebGL or the sky can't load
- **Real-time Animation**: Time-based shader uniforms for dynamic effects
- **Responsive**: Fullscreen rendering that adapts to window resizing
- **Controls**: Toggle annotations and adjust animation speed

## Setup

1. Install dependencies:
```bash
pnpm install
```

2. Start development server:
```bash
pnpm dev
```

3. Open http://localhost:5173 in your browser

## Project Structure

```
src/
├── components/
│   ├── BlackHole.tsx              # Basic Three.js component
│   ├── BlackHoleWithAnnotations.tsx # Component with tooltips
│   ├── GargantuaVisualization.tsx # Complete visualization
│   ├── InfoTooltip.tsx            # Tap/hover tooltip and phone card
│   ├── InfoLabels.tsx             # "i" button and labelled dots
│   └── Controls.tsx               # UI controls
├── hooks/
│   └── useBlackHole.ts           # Custom hook for state management
├── physics/
│   ├── traceRay.ts               # One-ray copy of the shader's ray march
│   ├── describeHit.ts            # Plain-language text for each kind of spot
│   ├── screenRay.ts              # Screen point -> ray, like the shader builds it
│   └── findLabels.ts             # Places the labelled dots on the lensed image
├── shaders/
│   ├── blackhole.vert            # Vertex shader
│   └── blackhole.frag            # Fragment shader with physics
├── App.tsx                       # Root component
└── main.tsx                     # Entry point
```

## App SC

<img width="1870" height="912" alt="image" src="https://github.com/user-attachments/assets/a23273fe-a46e-478e-9452-7eb359ab5782" />

<img width="1074" height="804" alt="image" src="https://github.com/user-attachments/assets/1f06eda5-2c62-4325-9a57-d15952c4d8c0" />


## Shader Physics

The fragment shader implements:

- **Schwarzschild Metric**: Simplified gravitational lensing
- **Keplerian Rotation**: Realistic accretion disk dynamics
- **Temperature Gradients**: Color-coded disk temperature
- **Spacetime Distortion**: Light ray bending approximation

## Future Enhancements

### Planned Features
- Interactive annotations for event horizon, photon sphere, and accretion disk
- Hover-based tooltips with scientific explanations
- Kerr metric for rotating black hole effects
- Relativistic Doppler shift simulation
- Ray-casting for 3D annotations

### Technical Improvements
- Performance optimization for mobile devices
- HDR rendering pipeline
- Post-processing effects
- Advanced gravitational lensing algorithms

## Usage

The visualization runs automatically on load. The black hole rotates in real-time, showing:

- **Black Center**: Event horizon (point of no return)
- **Orange Glow**: Photon sphere where light orbits
- **Rotating Disk**: Hot accretion material spiraling inward
- **Lensing Effects**: Background distortion from gravity

## Dependencies

- React 19.1.0
- Three.js 0.177.0
- react-tooltip 5.29.1
- TypeScript 5.8.3
- Vite 7.0.0

## License

MIT
