import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { getTerrainHeight } from '../../utils/noise';

const SPIRAL_DURATION = 4.6;

/**
 * Dedicated camera configurations per viewport class (not simply scaled desktop).
 */
export function getViewportCameraConfig(aspect) {
  if (aspect < 0.68) {
    // Mobile portrait (e.g., 390x844, 430x932, 360x640)
    return {
      tier: 'mobile',
      fov: aspect < 0.52 ? 72 : 68,
      pos: [0.0, getTerrainHeight(0.0, 10.2) + 1.12, aspect < 0.52 ? 10.2 : 9.6],
      look: [aspect < 0.52 ? -1.35 : -1.25, 5.4, -36.0],
      driftX: 0.65,
      driftLookX: 0.35,
    };
  }
  if (aspect < 1.25) {
    // Tablet (portrait 3:4 & landscape 4:3)
    const t = THREE.MathUtils.clamp((aspect - 0.68) / (1.25 - 0.68), 0, 1);
    const z = THREE.MathUtils.lerp(8.8, 7.4, t);
    return {
      tier: 'tablet',
      fov: THREE.MathUtils.lerp(62, 52, t),
      pos: [0.0, getTerrainHeight(0.0, z) + THREE.MathUtils.lerp(1.05, 1.0, t), z],
      look: [THREE.MathUtils.lerp(-1.15, -0.75, t), THREE.MathUtils.lerp(5.2, 5.3, t), -36.0],
      driftX: THREE.MathUtils.lerp(0.9, 1.25, t),
      driftLookX: 0.6,
    };
  }
  // Desktop landscape
  return {
    tier: 'desktop',
    fov: 48,
    pos: [0.0, getTerrainHeight(0.0, 6.2) + 0.9, 6.2],
    look: [-0.35, 5.4, -36.0],
    driftX: 2.1,
    driftLookX: 1.2,
  };
}

/**
 * Pass 1 Camera Choreography:
 * - Smooth spiral-down intro camera when OPEN MY GIFT or Replay is triggered:
 *   starts high above the meadow and spirals smoothly down via k = 1 - ease(t / 4.6)
 *   into an intimate low eye-level angle inside the flowers.
 * - Transitions dusk/sunset -> starry winter midnight smoothly.
 * - Gently drifts/orbits in Cinematic mode once landed, preserving Free Exploration controls.
 */
export default function CameraRig({
  giftOpened,
  cinematicMode,
  manualNightTarget,
  atmospherePreset = null,
  cameraPreset = 'garden',
  cameraPresetNonce = 0,
  resetViewNonce = 0,
  replaySignal,
  jumpToSceneSignal,
  nightProgressRef,
  treeLightProgressRef,
  snowRevealRef,
  heartFormProgressRef,
  onSceneChange,
  onRevealStageChange,
  onDayNightSync,
}) {
  const { camera, gl, size } = useThree();

  const timelineRef = useRef(null);
  const manualTweenRef = useRef(null);
  const lastJumpNonceRef = useRef(0);
  const animState = useRef({
    introT: 0,      // 0..SPIRAL_DURATION seconds for spiral-down descent
    driftTime: 0,   // gentle post-landing orbit drift
    night: 0.16,    // starts at warm golden dusk -> sunset -> midnight (1.0)
    treeLight: 0.12,
    snowReveal: 0.0,
    heartForm: 0.0,
  });

  const pointerNorm = useRef({ x: 0, y: 0 });
  const parallaxSmoothed = useRef({ x: 0, y: 0 });

  const isDragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const dragOffset = useRef({ yaw: 0, pitch: 0 });
  const freeLook = useRef({ yaw: 0, pitch: 0.12 });
  const freePos = useRef(new THREE.Vector3(0.0, getTerrainHeight(0, 6.2) + 0.92, 6.2));
  const keysPressed = useRef(new Set());
  const pinchDistRef = useRef(null);

  const prevCinematicRef = useRef(cinematicMode);
  const giftOpenedRef = useRef(giftOpened);
  const cinematicModeRef = useRef(cinematicMode);
  giftOpenedRef.current = giftOpened;
  cinematicModeRef.current = cinematicMode;

  const anchorTarget = useMemo(() => new THREE.Vector3(-0.35, 5.4, -36.0), []);
  const landPos = useMemo(
    () => new THREE.Vector3(0.0, getTerrainHeight(0.0, 6.2) + 0.9, 6.2),
    []
  );

  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);
  const reducedMotion = useMemo(
    () => typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false),
    []
  );

  // Build GSAP spiral-down opening & twilight-to-midnight progression
  useEffect(() => {
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
      manualTweenRef.current = null;
    }
    if (timelineRef.current) {
      timelineRef.current.kill();
    }

    const state = animState.current;
    state.introT = 0;
    state.driftTime = 0;
    state.night = 0.16;
    state.treeLight = 0.12;
    state.snowReveal = 0.0;
    state.heartForm = 0.0;

    onSceneChange?.(1);
    onRevealStageChange?.(0);
    onDayNightSync?.(false);

    const tl = gsap.timeline({ paused: true });

    // 1. Spiral-down descent into the intimate low eye-level meadow position (4.6s)
    tl.to(state, {
      introT: SPIRAL_DURATION,
      duration: SPIRAL_DURATION,
      ease: 'none',
    }, 0);

    // 2. Smooth golden dusk -> sunset -> starry winter midnight transition
    tl.to(state, {
      night: 1.0,
      duration: 9.2,
      ease: 'power1.inOut',
      onComplete: () => onDayNightSync?.(true),
    }, 0.2);

    // 3. Tree lights illuminate progressively from base to star topper
    tl.to(state, {
      treeLight: 1.0,
      duration: 4.5,
      ease: 'power2.inOut',
    }, 1.0);

    // 4. Snow begins falling softly
    tl.to(state, {
      snowReveal: 1.0,
      duration: 3.2,
      ease: 'sine.out',
    }, 1.5);

    // 5. Heart particles form & brighten in the night sky
    tl.to(state, {
      heartForm: 1.0,
      duration: 4.8,
      ease: 'power2.out',
      onStart: () => onSceneChange?.(2),
    }, 3.4);

    // 6. Romantic typography reveals cleanly
    tl.call(() => onRevealStageChange?.(1), null, 5.8);
    tl.call(() => {
      onSceneChange?.(3);
      onRevealStageChange?.(2);
    }, null, 7.6);

    timelineRef.current = tl;
    if (giftOpenedRef.current && cinematicModeRef.current) {
      tl.play(0);
    }

    return () => tl.kill();
  }, [replaySignal]);

  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl || !giftOpened) return;

    if (cinematicMode) {
      tl.play();
    } else {
      tl.pause();
    }

    if (prevCinematicRef.current && !cinematicMode) {
      freePos.current.copy(camera.position);
      camera.getWorldDirection(tempDir);
      freeLook.current.yaw = Math.atan2(-tempDir.x, -tempDir.z);
      freeLook.current.pitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.8, 0.85));
    }
    prevCinematicRef.current = cinematicMode;
  }, [giftOpened, cinematicMode, camera, tempDir]);

  // Jump directly to Chapter I / II / III
  useEffect(() => {
    if (!jumpToSceneSignal || !timelineRef.current) return;
    const { scene, nonce } = jumpToSceneSignal;
    if (!nonce || nonce === lastJumpNonceRef.current) return;
    lastJumpNonceRef.current = nonce;

    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
      manualTweenRef.current = null;
    }

    const tl = timelineRef.current;
    if (scene === 1) {
      tl.seek(0.2);
      onSceneChange?.(1);
      onDayNightSync?.(false);
    } else if (scene === 2) {
      tl.seek(4.8);
      onSceneChange?.(2);
      onRevealStageChange?.(2);
      onDayNightSync?.(true);
    } else if (scene === 3) {
      tl.seek(9.5);
      onSceneChange?.(3);
      onRevealStageChange?.(2);
      onDayNightSync?.(true);
    }

    if (cinematicMode) {
      tl.play();
    } else {
      freePos.current.copy(landPos);
      tempDir.copy(anchorTarget).sub(freePos.current).normalize();
      freeLook.current.yaw = Math.atan2(-tempDir.x, -tempDir.z);
      freeLook.current.pitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.8, 0.85));
    }
  }, [jumpToSceneSignal, cinematicMode, onSceneChange, onRevealStageChange, onDayNightSync, landPos, anchorTarget, tempDir]);

  // Manual Dusk / Midnight toggle (legacy)
  useEffect(() => {
    if (manualNightTarget === null) return;
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
    }
    manualTweenRef.current = gsap.to(animState.current, {
      night: manualNightTarget ? 1.0 : 0.08,
      duration: 2.0,
      ease: 'power2.inOut',
    });
  }, [manualNightTarget]);

  // Three-stage Atmosphere Presets (Sunset / Twilight / Christmas Night)
  useEffect(() => {
    if (atmospherePreset === null) return;
    const targetNight =
      atmospherePreset === 'sunset' ? 0.08 : atmospherePreset === 'twilight' ? 0.52 : 1.0;
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
    }
    manualTweenRef.current = gsap.to(animState.current, {
      night: targetNight,
      duration: 2.4,
      ease: 'power2.inOut',
    });
  }, [atmospherePreset]);

  // Camera Presets (Main Garden / Christmas Tree / Romantic Heart) & Reset View
  const lastPresetNonceRef = useRef(0);
  const lastResetNonceRef = useRef(0);
  useEffect(() => {
    if (!cameraPresetNonce && !resetViewNonce) return;
    const isReset = resetViewNonce !== lastResetNonceRef.current;
    const isPreset = cameraPresetNonce !== lastPresetNonceRef.current;
    if (!isReset && !isPreset) return;
    lastResetNonceRef.current = resetViewNonce;
    lastPresetNonceRef.current = cameraPresetNonce;

    const targetPreset = isReset ? 'garden' : cameraPreset;
    const aspect = size.width / Math.max(1, size.height);
    const vpCfg = getViewportCameraConfig(aspect);
    let destPos;
    let destLook;
    if (targetPreset === 'tree') {
      const tz = vpCfg.tier === 'mobile' ? -11.2 : -13.2;
      destPos = new THREE.Vector3(-2.6, getTerrainHeight(-2.6, tz) + 1.9, tz);
      destLook = new THREE.Vector3(-5.3, 3.6, -22.5);
    } else if (targetPreset === 'heart') {
      const hz = vpCfg.tier === 'mobile' ? -12.5 : -16.0;
      destPos = new THREE.Vector3(1.2, getTerrainHeight(1.2, hz) + 1.8, hz);
      destLook = new THREE.Vector3(2.4, 10.6, -50.0);
    } else {
      destPos = new THREE.Vector3(...vpCfg.pos);
      destLook = new THREE.Vector3(...vpCfg.look);
    }

    const dir = destLook.clone().sub(destPos).normalize();
    const targetYaw = Math.atan2(-dir.x, -dir.z);
    const targetPitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dir.y, -0.45, 0.72)), -0.28, 0.68);

    dragOffset.current.yaw = 0;
    dragOffset.current.pitch = 0;

    gsap.to(freePos.current, {
      x: destPos.x,
      y: destPos.y,
      z: destPos.z,
      duration: 1.5,
      ease: 'power2.inOut',
    });
    gsap.to(freeLook.current, {
      yaw: targetYaw,
      pitch: targetPitch,
      duration: 1.5,
      ease: 'power2.inOut',
    });
  }, [cameraPreset, cameraPresetNonce, resetViewNonce, size.width, size.height]);

  // Pointer, Touch & Keyboard Listeners
  useEffect(() => {
    const dom = gl.domElement;

    const handlePointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      pointerNorm.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNorm.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      if (!isDragging.current || !giftOpened) return;
      const dx = e.clientX - lastPointer.current.x;
      const dy = e.clientY - lastPointer.current.y;
      lastPointer.current.x = e.clientX;
      lastPointer.current.y = e.clientY;

      const sensitivity = e.pointerType === 'touch' ? 0.0046 : 0.0032;
      if (cinematicMode) {
        dragOffset.current.yaw = THREE.MathUtils.clamp(
          dragOffset.current.yaw - dx * sensitivity,
          -0.85,
          0.85
        );
        dragOffset.current.pitch = THREE.MathUtils.clamp(
          dragOffset.current.pitch - dy * sensitivity,
          -0.35,
          0.48
        );
      } else {
        freeLook.current.yaw -= dx * sensitivity;
        freeLook.current.pitch = THREE.MathUtils.clamp(
          freeLook.current.pitch - dy * sensitivity,
          -0.32,
          0.82
        );
      }
    };

    const handlePointerDown = (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      isDragging.current = true;
      lastPointer.current.x = e.clientX;
      lastPointer.current.y = e.clientY;
    };

    const handlePointerUp = () => {
      isDragging.current = false;
    };

    const handleWheel = (e) => {
      if (cinematicMode || !giftOpened) return;
      const step = -e.deltaY * 0.004;
      const forward = new THREE.Vector3(
        -Math.sin(freeLook.current.yaw),
        0,
        -Math.cos(freeLook.current.yaw)
      );
      freePos.current.addScaledVector(forward, step);
    };

    const handleTouchMove = (e) => {
      if (e.touches.length === 2 && !cinematicMode && giftOpened) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        if (pinchDistRef.current != null) {
          const delta = (dist - pinchDistRef.current) * 0.03;
          const forward = new THREE.Vector3(
            -Math.sin(freeLook.current.yaw),
            0,
            -Math.cos(freeLook.current.yaw)
          );
          freePos.current.addScaledVector(forward, delta);
        }
        pinchDistRef.current = dist;
      }
    };

    const handleTouchEnd = () => {
      pinchDistRef.current = null;
    };

    const handleKeyDown = (e) => keysPressed.current.add(e.code);
    const handleKeyUp = (e) => keysPressed.current.delete(e.code);

    const handleOrientation = () => {
      // Gently update projection without jarring camera jump on rotation
      requestAnimationFrame(() => {
        camera.updateProjectionMatrix();
      });
    };

    dom.addEventListener('pointermove', handlePointerMove);
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: true });
    dom.addEventListener('touchmove', handleTouchMove, { passive: true });
    dom.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('orientationchange', handleOrientation);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      dom.removeEventListener('pointermove', handlePointerMove);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('touchmove', handleTouchMove);
      dom.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('orientationchange', handleOrientation);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gl, camera, cinematicMode, giftOpened]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // Dedicated viewport configuration (desktop / tablet / mobile portrait)
    const aspect = size.width / Math.max(1, size.height);
    const vpCfg = getViewportCameraConfig(aspect);
    if (Math.abs(camera.fov - vpCfg.fov) > 0.08) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, vpCfg.fov, Math.min(1, dt * 6.5));
      camera.updateProjectionMatrix();
    }

    nightProgressRef.current = animState.current.night;
    treeLightProgressRef.current = animState.current.treeLight;
    snowRevealRef.current = animState.current.snowReveal;
    heartFormProgressRef.current = animState.current.heartForm;

    parallaxSmoothed.current.x = THREE.MathUtils.lerp(
      parallaxSmoothed.current.x,
      pointerNorm.current.x,
      dt * 3.5
    );
    parallaxSmoothed.current.y = THREE.MathUtils.lerp(
      parallaxSmoothed.current.y,
      pointerNorm.current.y,
      dt * 3.5
    );

    if (cinematicMode) {
      if (!isDragging.current) {
        dragOffset.current.yaw = THREE.MathUtils.lerp(dragOffset.current.yaw, 0, dt * 1.4);
        dragOffset.current.pitch = THREE.MathUtils.lerp(dragOffset.current.pitch, 0, dt * 1.4);
      }

      // Eased spiral-down intro: k = 1 - easeOutCubic(t / 4.6)
      const u = THREE.MathUtils.clamp(animState.current.introT / SPIRAL_DURATION, 0, 1);
      const eased = 1.0 - Math.pow(1.0 - u, 3.0);
      const k = 1.0 - eased;

      if (u >= 0.999 && giftOpened) {
        animState.current.driftTime += dt;
      }
      const drift = animState.current.driftTime;

      // Angular rotation around UP axis spiraling smoothly into low eye-level meadow position
      const spiralAngle = k * 1.85;
      const spiralRadius = k * 16.5;
      const spiralHeight = k * 13.5;

      // Gentle breathing drift/orbit once landed using viewport-specific bounds (calmer if prefers-reduced-motion)
      const motionMul = reducedMotion ? 0.25 : 1.0;
      const driftX = Math.sin(drift * 0.16) * vpCfg.driftX * motionMul;
      const driftZ = (Math.cos(drift * 0.13) * (vpCfg.tier === 'mobile' ? 0.7 : 1.4) - (vpCfg.tier === 'mobile' ? 0.7 : 1.4) * (1.0 - Math.cos(drift * 0.13))) * motionMul;
      const driftY = Math.sin(drift * 0.25) * 0.14 * motionMul;

      tempPos.set(
        vpCfg.pos[0] + Math.sin(spiralAngle) * spiralRadius + driftX + parallaxSmoothed.current.x * 0.3,
        vpCfg.pos[1] + spiralHeight + driftY + parallaxSmoothed.current.y * 0.1,
        vpCfg.pos[2] + Math.cos(spiralAngle) * spiralRadius * 0.65 + driftZ
      );

      // Keep cleanly above terrain at all times
      const floorY = getTerrainHeight(tempPos.x, tempPos.z) + 0.72;
      if (tempPos.y < floorY) tempPos.y = floorY;

      camera.position.lerp(tempPos, Math.min(1, dt * 5.0));

      // Look down across the meadow during spiral, tilting gracefully up toward heart & moon on landing
      tempLook.set(
        vpCfg.look[0] + Math.sin(drift * 0.11) * vpCfg.driftLookX,
        THREE.MathUtils.lerp(vpCfg.look[1], 1.4, k * 0.72),
        THREE.MathUtils.lerp(vpCfg.look[2], -16.0, k * 0.45)
      );

      tempDir.copy(tempLook).sub(camera.position).normalize();
      const baseYaw = Math.atan2(-tempDir.x, -tempDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.85, 0.85));

      const finalYaw = baseYaw + dragOffset.current.yaw - parallaxSmoothed.current.x * 0.08;
      const finalPitch = THREE.MathUtils.clamp(
        basePitch + dragOffset.current.pitch + parallaxSmoothed.current.y * 0.05,
        -0.75,
        0.85
      );

      camera.rotation.order = 'YXZ';
      camera.rotation.y = finalYaw;
      camera.rotation.x = finalPitch;
      camera.rotation.z = parallaxSmoothed.current.x * -0.012;
    } else {
      const moveSpeed = 5.2 * dt;
      const yaw = freeLook.current.yaw;
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const keys = keysPressed.current;
      if (keys.has('KeyW') || keys.has('ArrowUp')) {
        freePos.current.x += fwdX * moveSpeed;
        freePos.current.z += fwdZ * moveSpeed;
      }
      if (keys.has('KeyS') || keys.has('ArrowDown')) {
        freePos.current.x -= fwdX * moveSpeed;
        freePos.current.z -= fwdZ * moveSpeed;
      }
      if (keys.has('KeyD') || keys.has('ArrowRight')) {
        freePos.current.x += rightX * moveSpeed;
        freePos.current.z += rightZ * moveSpeed;
      }
      if (keys.has('KeyA') || keys.has('ArrowLeft')) {
        freePos.current.x -= rightX * moveSpeed;
        freePos.current.z -= rightZ * moveSpeed;
      }

      freePos.current.x = THREE.MathUtils.clamp(freePos.current.x, -18, 18);
      freePos.current.z = THREE.MathUtils.clamp(freePos.current.z, -16, 18);
      // Prevent clipping directly into the Christmas tree trunk/foliage core (-5.3, -22.5)
      const tdx = freePos.current.x - -5.3;
      const tdz = freePos.current.z - -22.5;
      const tDist = Math.hypot(tdx, tdz);
      if (tDist < 3.4) {
        const pushA = Math.atan2(tdz, tdx) || 0;
        freePos.current.x = -5.3 + Math.cos(pushA) * 3.4;
        freePos.current.z = -22.5 + Math.sin(pushA) * 3.4;
      }
      const groundH = getTerrainHeight(freePos.current.x, freePos.current.z);
      freePos.current.y = THREE.MathUtils.lerp(freePos.current.y, groundH + 1.15, dt * 4.5);

      camera.position.lerp(freePos.current, Math.min(1, dt * 6.0));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = freeLook.current.yaw - parallaxSmoothed.current.x * 0.06;
      camera.rotation.x = THREE.MathUtils.clamp(
        freeLook.current.pitch + parallaxSmoothed.current.y * 0.04,
        -0.28,
        0.68
      );
      camera.rotation.z = 0;
    }
  });

  return null;
}
