import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { TrackballControls } from 'three/examples/jsm/controls/TrackballControls.js';
import { ContributeBadge } from './ContributeBadge';
import { InfoTooltip, type TooltipState } from './InfoTooltip';
import { traceTap } from '../physics/screenRay';
import { describeHit } from '../physics/describeHit';
import { findLabels, type ScreenLabel } from '../physics/findLabels';
import { InfoLabels, InfoToggle } from './InfoLabels';
import { ViewMenu } from './ViewMenu';
import { LoadingScreen, type LoadState } from './LoadingScreen';
import type { ViewPreset } from '../views';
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

// Tooltips: a press that moves less than this, and is released this fast, is a tap.
const TAP_MAX_MOVE = 8; // px
const TAP_MAX_MS = 450;
// A resting mouse shows its tooltip after this long.
const HOVER_DELAY_MS = 350;
// Finger taps also check this far around the tap, because the photon ring is thin.
const TOUCH_TAP_RADIUS = 10; // px
// One shared empty list, so clearing labels on every camera frame doesn't re-render.
const NO_LABELS: ScreenLabel[] = [];
// A finger tap nudges the trackball a tiny bit, and it then eases on for a moment.
// Moves smaller than this keep the tooltip and labels up instead of flickering them.
const SIGNIFICANT_TURN = THREE.MathUtils.degToRad(1.5);
const SIGNIFICANT_ZOOM = 0.02; // 2% of the distance to the hole
// How long the camera takes to glide to a picked view.
const GLIDE_MS = 1100;

export const GargantuaVisualization = () => {
  const mountRef = useRef<HTMLDivElement>(null);

  // The "Drag to orbit" hint fades out once the visitor has moved the camera.
  const [hasOrbited, setHasOrbited] = useState(false);

  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [showLabels, setShowLabels] = useState(false);
  const [labels, setLabels] = useState<ScreenLabel[]>(NO_LABELS);
  // Goes up each time the camera comes to rest, so labels are placed again.
  const [restCount, setRestCount] = useState(0);
  const viewCameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading-sky');
  // Set by the effect below; glides the camera to a picked view.
  const goToViewRef = useRef<(preset: ViewPreset) => void>(() => {});

  // Place the labels once the camera is still. This traces about a thousand rays in
  // JavaScript, once per stop, and only while labels are switched on.
  useEffect(() => {
    const camera = viewCameraRef.current;
    if (!showLabels || !camera) {
      setLabels(NO_LABELS);
      return;
    }
    const timer = window.setTimeout(() => {
      setLabels(findLabels(camera, window.innerWidth, window.innerHeight));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [showLabels, restCount]);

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
      setLoadState('no-webgl');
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
    viewCameraRef.current = viewCamera;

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
    let movedSinceRest = true; // the first still frame counts as a stop
    let firstFrameDrawn = false;

    // A glide to a picked view: turn the camera from one orientation to the other
    // around the hole while easing the distance. Position follows from orientation,
    // because the camera always looks at the hole.
    let glide: {
      fromRotation: THREE.Quaternion;
      toRotation: THREE.Quaternion;
      fromDistance: number;
      toDistance: number;
      start: number;
      duration: number;
    } | null = null;
    const glideRotation = new THREE.Quaternion();
    const stepGlide = (now: number) => {
      if (!glide) return;
      const t = glide.duration > 0 ? Math.min(1, (now - glide.start) / glide.duration) : 1;
      const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      glideRotation.slerpQuaternions(glide.fromRotation, glide.toRotation, eased);
      const distance = glide.fromDistance * (glide.toDistance / glide.fromDistance) ** eased;
      viewCamera.quaternion.copy(glideRotation);
      viewCamera.position
        .set(0, 0, 1)
        .applyQuaternion(glideRotation)
        .multiplyScalar(distance)
        .add(BLACK_HOLE_CENTER);
      viewCamera.up.set(0, 1, 0).applyQuaternion(glideRotation);
      if (t >= 1) glide = null;
    };

    const requestRender = () => {
      if (disposed || !textureLoaded || frameId) return;
      frameId = requestAnimationFrame(() => {
        frameId = 0;
        if (disposed) return;
        // The trackball only moves the camera inside update(), so call it every frame
        // while a drag is held or the camera is still easing to a stop. It fires
        // 'change' when the camera moved, which queues the next frame.
        cameraMoved = false;
        const gliding = glide !== null;
        if (gliding) {
          // The glide moves the camera itself, so leave the trackball out this frame.
          stepGlide(performance.now());
          handleCameraChange();
          setLowResWhileMoving(true);
        } else {
          controls.update();
        }
        if (userIsInteracting || gliding) {
          requestRender(); // keep polling until the pointer is released
        } else if (!cameraMoved) {
          // The camera has come to rest, so draw this frame at full resolution.
          setLowResWhileMoving(false);
          if (movedSinceRest) {
            movedSinceRest = false;
            markPlaced();
            setRestCount((n) => n + 1);
          }
        }
        if (!needsDraw) return;
        needsDraw = false;
        syncCameraUniforms();
        renderer.render(scene, quadCamera);
        if (!firstFrameDrawn) {
          firstFrameDrawn = true;
          setLoadState('ready');
        }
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

    // Where the camera was when the tooltip and labels were last placed. Only a real
    // move away from there hides them; the small drift after a tap does not.
    const placedAtPosition = viewCamera.position.clone();
    const placedAtRotation = viewCamera.quaternion.clone();
    const markPlaced = () => {
      placedAtPosition.copy(viewCamera.position);
      placedAtRotation.copy(viewCamera.quaternion);
    };
    const movedSignificantly = () =>
      viewCamera.quaternion.angleTo(placedAtRotation) > SIGNIFICANT_TURN ||
      Math.abs(viewCamera.position.length() - placedAtPosition.length()) >
        placedAtPosition.length() * SIGNIFICANT_ZOOM;

    const handleCameraChange = () => {
      cameraMoved = true;
      if (!movedSinceRest && movedSignificantly()) {
        movedSinceRest = true;
        setTooltip(null); // it described what was under the pointer before the move
        setLabels(NO_LABELS); // hidden while moving, placed again when it stops
      }
      if (movedSinceRest && userIsInteracting) {
        // Only a real drag or zoom drops to low resolution, so a tap doesn't flash
        // the picture to low resolution and back.
        setLowResWhileMoving(true);
      }
      redraw();
    };
    controls.addEventListener('change', handleCameraChange);

    // 'start' and 'end' bracket a drag, a pinch or a scroll-wheel step.
    const handleInteractionStart = () => {
      userIsInteracting = true;
      glide = null; // a drag or zoom takes over from a glide in progress
      setHasOrbited(true);
      requestRender(); // poll the trackball while the pointer is down
    };
    const handleInteractionEnd = () => {
      userIsInteracting = false;
      requestRender(); // keeps updating while the camera eases to a stop
    };
    controls.addEventListener('start', handleInteractionStart);
    controls.addEventListener('end', handleInteractionEnd);

    // Tap (or click) on any part of the image to learn what it is. A mouse that rests
    // over the image shows the same tooltip after a short pause. Each one traces just
    // that one ray in JavaScript, so it costs nothing on the GPU and draws nothing.
    const explainPoint = (x: number, y: number, mode: TooltipState['mode']) => {
      const hit = traceTap(
        viewCamera,
        window.innerWidth,
        window.innerHeight,
        x,
        y,
        mode === 'card' ? TOUCH_TAP_RADIUS : 0,
      );
      const description = describeHit(hit, viewCamera.position.length());
      setTooltip({ description, x, y, mode });
    };

    let press: { id: number; x: number; y: number; time: number } | null = null;
    let hoverTimer = 0;
    let hoverShownAt: { x: number; y: number } | null = null;
    const clearHover = () => {
      if (hoverTimer) window.clearTimeout(hoverTimer);
      hoverTimer = 0;
    };

    const handlePointerDown = (event: PointerEvent) => {
      clearHover();
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, time: performance.now() };
    };
    const handlePointerUp = (event: PointerEvent) => {
      if (!press || press.id !== event.pointerId) return;
      const moved = Math.hypot(event.clientX - press.x, event.clientY - press.y);
      const quick = performance.now() - press.time < TAP_MAX_MS;
      press = null;
      if (moved > TAP_MAX_MOVE || !quick) return; // that was a drag, not a tap
      explainPoint(event.clientX, event.clientY, event.pointerType === 'mouse' ? 'float' : 'card');
      if (event.pointerType === 'mouse') hoverShownAt = { x: event.clientX, y: event.clientY };
    };
    const handlePointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.buttons !== 0) return;
      if (
        hoverShownAt &&
        Math.hypot(event.clientX - hoverShownAt.x, event.clientY - hoverShownAt.y) > TAP_MAX_MOVE
      ) {
        hoverShownAt = null;
        setTooltip((current) => (current?.mode === 'float' ? null : current));
      }
      clearHover();
      const { clientX, clientY } = event;
      hoverTimer = window.setTimeout(() => {
        hoverTimer = 0;
        explainPoint(clientX, clientY, 'float');
        hoverShownAt = { x: clientX, y: clientY };
      }, HOVER_DELAY_MS);
    };
    const handlePointerLeave = () => {
      clearHover();
      hoverShownAt = null;
      setTooltip((current) => (current?.mode === 'float' ? null : current));
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // Double-click (or double-tap) goes back to the opening view.
    const handleDoubleClick = () => {
      glide = null;
      controls.reset();
    };

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    goToViewRef.current = (preset) => {
      const toRotation = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(preset.position, BLACK_HOLE_CENTER, preset.up),
      );
      glide = {
        fromRotation: viewCamera.quaternion.clone(),
        toRotation,
        fromDistance: viewCamera.position.distanceTo(BLACK_HOLE_CENTER),
        toDistance: preset.position.distanceTo(BLACK_HOLE_CENTER),
        start: performance.now(),
        duration: reduceMotion ? 0 : GLIDE_MS,
      };
      setHasOrbited(true);
      redraw();
    };
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);

    // 4K is enough: on a 1080p or 1440p screen the 8K version was being shrunk anyway,
    // and it used about 4x the GPU memory and download size.
    let firstDrawTimer = 0;
    new THREE.TextureLoader().load(
      './space_4k.jpg',
      (texture) => {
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
        // Compiling the shader for the first frame can hold up the page for a few
        // seconds on slow machines, so let "Drawing the black hole" show first.
        setLoadState('drawing');
        firstDrawTimer = window.setTimeout(redraw, 50);
      },
      undefined,
      (err) => {
        if (disposed) return;
        console.error('Could not load the sky texture', err);
        setLoadState('sky-error');
      },
    );

    const handleResize = () => {
      renderer.setPixelRatio(getPixelRatio());
      renderer.setSize(window.innerWidth, window.innerHeight);
      viewCamera.aspect = window.innerWidth / window.innerHeight;
      viewCamera.updateProjectionMatrix();
      controls.handleResize(); // the trackball maps drags using the screen size
      updateResolution();
      movedSinceRest = true;
      setTooltip(null);
      setLabels(NO_LABELS);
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
      window.clearTimeout(firstDrawTimer);
      goToViewRef.current = () => {};
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('change', handleCameraChange);
      controls.removeEventListener('start', handleInteractionStart);
      controls.removeEventListener('end', handleInteractionEnd);
      canvas.removeEventListener('dblclick', handleDoubleClick);
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerleave', handlePointerLeave);
      clearHover();
      controls.dispose();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      spaceTexture?.dispose();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      if (canvas.parentNode === mount) mount.removeChild(canvas);
      viewCameraRef.current = null;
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

      <ContributeBadge />

      <div
        className={`orbit-hint${hasOrbited ? ' orbit-hint--hidden' : ''}`}
        aria-hidden={hasOrbited}
      >
        Drag to rotate · Scroll or pinch to zoom · Tap any part to learn about it
      </div>

      <div className="app-title">
        Gargantua Black Hole
      </div>

      <ViewMenu onSelect={(preset) => goToViewRef.current(preset)} />
      <InfoToggle on={showLabels} onToggle={() => setShowLabels((on) => !on)} />
      {showLabels && (
        <InfoLabels
          labels={labels}
          onSelect={(label) => {
            const touch = window.matchMedia('(hover: none)').matches;
            setTooltip({
              description: describeHit(label.hit, viewCameraRef.current?.position.length() ?? 0),
              x: label.x,
              y: label.y,
              mode: touch ? 'card' : 'float',
            });
          }}
        />
      )}

      {tooltip && <InfoTooltip tooltip={tooltip} onClose={() => setTooltip(null)} />}

      <LoadingScreen state={loadState} />
    </div>
  );
};