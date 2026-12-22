import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import { Tooltip } from 'react-tooltip';
// import { Controls } from './Controls';
import { ContributeBadge } from './ContributeBadge';
import vertexShader from '../shaders/blackhole.vert?raw';
import fragmentShader from '../shaders/blackhole.frag?raw';

// Close to the old fixed shader camera: 90 degree vertical field of view, 2 units
// above the disk and 10 units back. The old camera looked straight ahead; this one
// looks at the hole, so the hole now sits in the middle of the screen.
const VIEW_FOV = 90;
const INITIAL_CAMERA_POSITION = new THREE.Vector3(0, 2, -10);
const BLACK_HOLE_CENTER = new THREE.Vector3(0, 0, 0);
// Closest the camera may get: just outside the disk's outer edge (5). Any closer and
// the camera could sit inside the disk, where every ray would count as a disk hit.
const MIN_CAMERA_DISTANCE = 6;
const MAX_CAMERA_DISTANCE = 30;

interface Annotation {
  id: string;
  position: { x: number; y: number };
  title: string;
  description: string;
}

export const GargantuaVisualization = () => {
  const mountRef = useRef<HTMLDivElement>(null);

  const [showAnnotations] = useState(false);
  // The "Drag to orbit" hint fades out once the visitor has moved the camera.
  const [hasOrbited, setHasOrbited] = useState(false);

  const annotations: Annotation[] = [
    {
      id: 'event-horizon',
      position: { x: 50, y: 50 },
      title: 'Event Horizon',
      description: 'The boundary beyond which nothing can escape the black hole\'s gravitational pull. Located at the Schwarzschild radius (Rs = 2GM/c²).'
    },
    {
      id: 'photon-sphere',
      position: { x: 42, y: 42 },
      title: 'Photon Sphere',
      description: 'The spherical region where photons can orbit the black hole. Located at 1.5 times the Schwarzschild radius (1.5Rs).'
    },
    {
      id: 'accretion-disk',
      position: { x: 35, y: 65 },
      title: 'Accretion Disk',
      description: 'Hot, rotating disk of matter spiraling into the black hole. Material heats up due to friction, glowing at millions of degrees.'
    },
    {
      id: 'gravitational-lensing',
      position: { x: 25, y: 25 },
      title: 'Gravitational Lensing',
      description: 'The bending of light rays due to the black hole\'s intense gravitational field, creating the characteristic distortion effect.'
    }
  ];

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // The ray march runs once per pixel, so pixel count is the main cost.
    // Rendering above 1x device pixels costs 2.25x more at 1.5x for little visible gain.
    const MAX_PIXEL_RATIO = 1;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: false, // MSAA does nothing for a full-screen shader, it only costs memory
        powerPreference: 'high-performance', // pick the discrete GPU on dual-GPU laptops
      });
    } catch (err) {
      console.error('WebGL is not available', err);
      return;
    }

    // On Linux, Chrome often falls back to software rendering (SwiftShader / llvmpipe)
    // when the GPU driver is blocklisted. There the shader runs on the CPU, so render
    // at half resolution to keep the page responsive.
    const gl = renderer.getContext();
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    const gpuName = debugInfo
      ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))
      : String(gl.getParameter(gl.RENDERER));
    const isSoftware = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpuName);
    if (isSoftware) {
      console.warn(`Software WebGL detected (${gpuName}); rendering at reduced resolution.`);
    }

    // While the camera is moving, draw at half resolution (a quarter of the pixels)
    // so dragging stays smooth, then draw one sharp frame once it comes to rest.
    const MOVING_RESOLUTION_SCALE = 0.5;
    let lowResWhileMoving = false;

    const getPixelRatio = () =>
      Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO) *
      (isSoftware ? 0.5 : 1) *
      (lowResWhileMoving ? MOVING_RESOLUTION_SCALE : 1);

    renderer.setPixelRatio(getPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    // A full-screen quad in clip space: no FOV maths, and resizing cannot distort it.
    const scene = new THREE.Scene();
    const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);

    // The 3D view. The shader ray-marches from this camera, so moving it moves the
    // viewer around the black hole. The opening view is close to the old fixed camera.
    const viewCamera = new THREE.PerspectiveCamera(
      VIEW_FOV,
      window.innerWidth / window.innerHeight,
      0.1,
      100,
    );
    viewCamera.position.copy(INITIAL_CAMERA_POSITION);
    viewCamera.lookAt(BLACK_HOLE_CENTER);

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uSpaceTexture: { value: null },
        uResolution: { value: new THREE.Vector2() },
        uCamPos: { value: new THREE.Vector3() },
        uCamBasis: { value: new THREE.Matrix3() },
        uTanHalfFov: { value: 1 },
      },
    });
    scene.add(new THREE.Mesh(geometry, material));

    // Copy the view camera into the shader before each draw.
    const syncCameraUniforms = () => {
      viewCamera.updateMatrixWorld();
      material.uniforms.uCamPos.value.copy(viewCamera.position);
      material.uniforms.uCamBasis.value.setFromMatrix4(viewCamera.matrixWorld);
      material.uniforms.uTanHalfFov.value = Math.tan(
        THREE.MathUtils.degToRad(viewCamera.fov) / 2,
      );
    };

    let disposed = false;
    let textureLoaded = false;
    let spaceTexture: THREE.Texture | null = null;
    let frameId = 0;

    const updateResolution = () => {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      material.uniforms.uResolution.value.copy(size);
    };

    // Nothing in the shader depends on time, so render only when the camera moves or
    // the window changes, instead of re-running the heavy shader 60 times a second.
    // needsDraw says the picture is out of date; cameraMoved says the controls moved
    // the camera during this frame's update().
    let needsDraw = true;
    let cameraMoved = false;

    const requestRender = () => {
      if (disposed || !textureLoaded || frameId) return;
      frameId = requestAnimationFrame(() => {
        frameId = 0;
        if (disposed) return;
        // The trackball only moves the camera inside update(), so call it every frame
        // while a drag is held or the camera is still easing to a stop. It fires
        // 'change' when the camera moved, which queues the next frame.
        cameraMoved = false;
        controls.update();
        if (userIsInteracting) {
          requestRender(); // keep polling until the pointer is released
        } else if (!cameraMoved) {
          // The camera has come to rest, so draw this frame at full resolution.
          setLowResWhileMoving(false);
        }
        if (!needsDraw) return;
        needsDraw = false;
        syncCameraUniforms();
        renderer.render(scene, quadCamera);
      });
    };

    const redraw = () => {
      needsDraw = true;
      requestRender();
    };

    updateResolution();

    const setLowResWhileMoving = (lowRes: boolean) => {
      if (lowResWhileMoving === lowRes) return;
      lowResWhileMoving = lowRes;
      renderer.setPixelRatio(getPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      updateResolution();
      needsDraw = true; // resizing the drawing buffer clears the canvas
    };
    let userIsInteracting = false;

    // A trackball turns the view freely in every direction: sideways, up and over the
    // poles, and a circular drag rolls it. Scroll or pinch zooms. Frames are drawn only
    // when the camera moves, so an idle page costs nothing.
    const controls = new TrackballControls(viewCamera, renderer.domElement);
    controls.target.copy(BLACK_HOLE_CENTER);
    controls.noPan = true; // keep the hole in the middle of the screen
    controls.rotateSpeed = 2.5;
    controls.zoomSpeed = 1.0;
    controls.dynamicDampingFactor = 0.15; // eases to a stop after you let go
    controls.minDistance = MIN_CAMERA_DISTANCE;
    controls.maxDistance = MAX_CAMERA_DISTANCE;
    // The trackball remembers the camera as it is now, so reset() returns here.
    const handleCameraChange = () => {
      cameraMoved = true;
      redraw();
    };
    controls.addEventListener('change', handleCameraChange);

    // 'start' and 'end' bracket a drag, a pinch or a scroll-wheel step.
    const handleInteractionStart = () => {
      userIsInteracting = true;
      setHasOrbited(true);
      // Resizing the drawing buffer clears the canvas, so redraw straight away
      // rather than showing black until the pointer first moves.
      setLowResWhileMoving(true);
      redraw();
    };
    const handleInteractionEnd = () => {
      userIsInteracting = false;
      requestRender(); // keeps updating while the camera eases to a stop
    };
    controls.addEventListener('start', handleInteractionStart);
    controls.addEventListener('end', handleInteractionEnd);

    // Double-click (or double-tap) goes back to the opening view.
    const handleDoubleClick = () => controls.reset();
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);

    // 4K is enough: on a 1080p or 1440p screen the 8K version was being shrunk anyway,
    // and it used about 4x the GPU memory and download size.
    new THREE.TextureLoader().load('./space_4k.jpg', (texture) => {
      if (disposed) {
        texture.dispose();
        return;
      }
      // The sky is equirectangular and the shader picks its mip level by hand,
      // so it needs mipmaps and must wrap across the seam.
      texture.wrapS = THREE.RepeatWrapping;
      spaceTexture = texture;
      material.uniforms.uSpaceTexture.value = texture;
      textureLoaded = true;
      redraw();
    });

    const handleResize = () => {
      renderer.setPixelRatio(getPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      viewCamera.aspect = window.innerWidth / window.innerHeight;
      viewCamera.updateProjectionMatrix();
      controls.handleResize(); // the trackball maps drags using the screen size
      updateResolution();
      redraw();
    };
    window.addEventListener('resize', handleResize);

    // If the GPU resets (a long frame can trip the driver watchdog), draw again once
    // the context comes back instead of leaving a black screen.
    const canvas = renderer.domElement;
    const handleContextLost = (event: Event) => {
      event.preventDefault();
      console.warn('WebGL context lost');
    };
    const handleContextRestored = () => redraw();
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    // Cleanup runs even if the texture has not loaded yet. Before, an early cleanup
    // (React StrictMode mounts twice in dev) left a second renderer looping forever.
    return () => {
      disposed = true;
      if (frameId) cancelAnimationFrame(frameId);
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('change', handleCameraChange);
      controls.removeEventListener('start', handleInteractionStart);
      controls.removeEventListener('end', handleInteractionEnd);
      canvas.removeEventListener('dblclick', handleDoubleClick);
      controls.dispose();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      spaceTexture?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (canvas.parentNode === mount) mount.removeChild(canvas);
    };
  }, []);


  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh', overflow: 'hidden' }}>
      <div
        ref={mountRef}
        style={{
          width: '100%',
          height: '100%',
          background: '#000'
        }}
      />

      {/* Controls */}
      {/* <Controls
        onToggleAnnotations={setShowAnnotations}
        onSpeedChange={setAnimationSpeed}
      /> */}

      <ContributeBadge />

      <div
        className={`orbit-hint${hasOrbited ? ' orbit-hint--hidden' : ''}`}
        aria-hidden={hasOrbited}
      >
        Drag to rotate any way · Scroll or pinch to zoom · Double-click to reset
      </div>

      {/* Title */}
      <div style={{
        position: 'absolute',
        top: '20px',
        left: '20px',
        color: 'white',
        fontSize: '24px',
        fontWeight: 'bold',
        textShadow: '2px 2px 4px rgba(0,0,0,0.8)',
        zIndex: 100
      }}>
        Gargantua Black Hole
      </div>

      {/* Annotation overlays */}
      {showAnnotations && annotations.map((annotation) => (
        <div
          key={annotation.id}
          data-tooltip-id={annotation.id}
          data-tooltip-content={annotation.description}
          style={{
            position: 'absolute',
            left: `${annotation.position.x}%`,
            top: `${annotation.position.y}%`,
            width: '12px',
            height: '12px',
            borderRadius: '50%',
            backgroundColor: 'rgba(255, 255, 255, 0.9)',
            border: '2px solid rgba(255, 255, 255, 1)',
            cursor: 'pointer',
            transform: 'translate(-50%, -50%)',
            zIndex: 10,
            animation: 'pulse 2s infinite',
            boxShadow: '0 0 10px rgba(255, 255, 255, 0.5)'
          }}
        />
      ))}

      {/* Tooltips */}
      {annotations.map((annotation) => (
        <Tooltip
          key={`tooltip-${annotation.id}`}
          id={annotation.id}
          place="top"
          style={{
            backgroundColor: 'rgba(0, 0, 0, 0.95)',
            color: 'white',
            borderRadius: '8px',
            padding: '16px',
            maxWidth: '320px',
            fontSize: '14px',
            lineHeight: '1.5',
            border: '1px solid rgba(255, 255, 255, 0.2)',
            boxShadow: '0 4px 20px rgba(0, 0, 0, 0.5)'
          }}
        />
      ))}

      {/* CSS for animations */}
      <style>{`
        @keyframes pulse {
          0% {
            box-shadow: 0 0 0 0 rgba(255, 255, 255, 0.7);
          }
          70% {
            box-shadow: 0 0 0 10px rgba(255, 255, 255, 0);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(255, 255, 255, 0);
          }
        }
      `}</style>
    </div>
  );
};