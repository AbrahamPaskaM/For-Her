import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { GARDEN_CONFIG } from '../../config/gardenConfig';
import { getTerrainHeight } from '../../utils/noise';

/**
 * Orchestrates the GSAP 3-scene Christmas sequence, smooth mouse parallax,
 * drag-to-look (mouse + touch), and gentle free-exploration movement.
 */
export default function CameraRig({
  cinematicMode,
  manualNightTarget,
  replaySignal,
  jumpToSceneSignal,
  nightProgressRef,
  scene3ProgressRef,
  onSceneChange,
  onDayNightSync,
}) {
  const { camera, gl, size } = useThree();

  const timelineRef = useRef(null);
  const manualTweenRef = useRef(null);
  const lastJumpNonceRef = useRef(0);
  const animState = useRef({
    pathT: 0,
    night: 0.85,
    scene3: 1,
  });

  const pointerNorm = useRef({ x: 0, y: 0 });
  const parallaxSmoothed = useRef({ x: 0, y: 0 });

  const isDragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const dragOffset = useRef({ yaw: 0, pitch: 0 });
  const freeLook = useRef({ yaw: 0, pitch: 0.08 });
  const freePos = useRef(new THREE.Vector3(0.3, 1.8, 21));
  const keysPressed = useRef(new Set());
  const pinchDistRef = useRef(null);

  const prevCinematicRef = useRef(cinematicMode);

  // Smooth flight path framing foreground flowers, glowing Christmas tree (mid-left), Moon & Giant Heart (sky)
  const { posCurve, lookCurve } = useMemo(() => {
    const posPoints = [
      new THREE.Vector3(0.45, getTerrainHeight(0.45, 20.5) + 1.48, 20.5),
      new THREE.Vector3(-0.35, getTerrainHeight(-0.35, 13.5) + 1.56, 13.5),
      new THREE.Vector3(0.55, getTerrainHeight(0.55, 6.0) + 1.72, 6.0),
      new THREE.Vector3(-0.6, getTerrainHeight(-0.6, -1.5) + 1.98, -1.5),
      new THREE.Vector3(0.35, getTerrainHeight(0.35, -6.0) + 2.25, -6.0),
      new THREE.Vector3(0.15, getTerrainHeight(0.15, -8.5) + 2.4, -8.5),
    ];

    const lookPoints = [
      new THREE.Vector3(-0.9, 6.4, -32.0),
      new THREE.Vector3(-1.3, 6.3, -34.0),
      new THREE.Vector3(-1.6, 6.4, -36.0),
      new THREE.Vector3(-1.0, 7.6, -42.0),
      new THREE.Vector3(0.2, 9.6, -48.0),
      new THREE.Vector3(0.7, 10.6, -52.0),
    ];

    return {
      posCurve: new THREE.CatmullRomCurve3(posPoints, false, 'catmullrom', 0.5),
      lookCurve: new THREE.CatmullRomCurve3(lookPoints, false, 'catmullrom', 0.5),
    };
  }, []);

  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);

  // Build / rebuild GSAP Cinematic Timeline
  useEffect(() => {
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
      manualTweenRef.current = null;
    }
    if (timelineRef.current) {
      timelineRef.current.kill();
    }

    const { scene1Duration, scene2Duration, scene3Duration } = GARDEN_CONFIG.timings;
    const state = animState.current;
    state.pathT = 0;
    state.night = 0.84; // Start directly in dreamy Christmas Midnight Purple
    state.scene3 = 1;

    onSceneChange?.(1);
    onDayNightSync?.(true);

    const tl = gsap.timeline({ paused: !cinematicMode });

    // Chapter I: Snowfall & Roses -> gradual deepening into rich midnight
    tl.to(state, {
      pathT: 0.36,
      night: 0.94,
      duration: scene1Duration,
      ease: 'sine.inOut',
      onStart: () => onSceneChange?.(1),
    });

    // Chapter II: Gliding nearer the glowing Christmas tree & gifts
    tl.to(state, {
      pathT: 0.76,
      night: 1.0,
      duration: scene2Duration,
      ease: 'power1.inOut',
      onStart: () => onSceneChange?.(2),
    });

    // Chapter III: Rising finale framing Christmas tree, Moon, Aurora & Giant Heart
    tl.to(state, {
      pathT: 1.0,
      night: 1.0,
      duration: scene3Duration,
      ease: 'power2.out',
      onStart: () => onSceneChange?.(3),
    });

    timelineRef.current = tl;
    return () => tl.kill();
  }, [replaySignal]);

  useEffect(() => {
    const tl = timelineRef.current;
    if (!tl) return;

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
  }, [cinematicMode, camera, tempDir]);

  // Jump directly to Scene 1 / 2 / 3 when user selects a chapter pill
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
    const { scene1Duration, scene2Duration } = GARDEN_CONFIG.timings;

    if (scene === 1) {
      tl.seek(0.1);
      onSceneChange?.(1);
    } else if (scene === 2) {
      tl.seek(scene1Duration + 2.0);
      onSceneChange?.(2);
    } else if (scene === 3) {
      tl.seek(scene1Duration + scene2Duration + 3.5);
      onSceneChange?.(3);
    }
    onDayNightSync?.(true);

    if (cinematicMode) {
      tl.play();
    } else {
      posCurve.getPoint(animState.current.pathT, freePos.current);
      lookCurve.getPoint(animState.current.pathT, tempLook);
      tempDir.copy(tempLook).sub(freePos.current).normalize();
      freeLook.current.yaw = Math.atan2(-tempDir.x, -tempDir.z);
      freeLook.current.pitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.8, 0.85));
    }
  }, [jumpToSceneSignal, cinematicMode, onSceneChange, onDayNightSync, posCurve, lookCurve, tempLook, tempDir]);

  // Manual Winter Dusk / Midnight Night toggle tweens nightProgress smoothly via GSAP
  useEffect(() => {
    if (manualNightTarget === null) return;
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
    }
    manualTweenRef.current = gsap.to(animState.current, {
      night: manualNightTarget ? 1.0 : 0.0,
      duration: 2.0,
      ease: 'power2.inOut',
    });
  }, [manualNightTarget]);

  // Pointer, Touch & Keyboard Listeners
  useEffect(() => {
    const dom = gl.domElement;

    const handlePointerMove = (e) => {
      const rect = dom.getBoundingClientRect();
      pointerNorm.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNorm.current.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

      if (!isDragging.current) return;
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
          -0.38,
          0.48
        );
      } else {
        freeLook.current.yaw -= dx * sensitivity;
        freeLook.current.pitch = THREE.MathUtils.clamp(
          freeLook.current.pitch - dy * sensitivity,
          -0.35,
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
      if (cinematicMode) return;
      const step = -e.deltaY * 0.004;
      const forward = new THREE.Vector3(
        -Math.sin(freeLook.current.yaw),
        0,
        -Math.cos(freeLook.current.yaw)
      );
      freePos.current.addScaledVector(forward, step);
    };

    const handleTouchMove = (e) => {
      if (e.touches.length === 2 && !cinematicMode) {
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

    dom.addEventListener('pointermove', handlePointerMove);
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('wheel', handleWheel, { passive: true });
    dom.addEventListener('touchmove', handleTouchMove, { passive: true });
    dom.addEventListener('touchend', handleTouchEnd);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      dom.removeEventListener('pointermove', handlePointerMove);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('touchmove', handleTouchMove);
      dom.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gl, cinematicMode]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // Responsive FOV: widen smoothly on portrait mobile screens so tree, flowers, moon, and heart fit cleanly
    const aspect = size.width / Math.max(1, size.height);
    const portraitBlend = aspect < 1.0 ? Math.min(1, Math.max(0, (1.0 - aspect) / 0.54)) : 0;
    const targetFov = THREE.MathUtils.lerp(50, 68, portraitBlend);
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov = targetFov;
      camera.updateProjectionMatrix();
    }

    nightProgressRef.current = animState.current.night;
    scene3ProgressRef.current = animState.current.scene3;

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

      posCurve.getPoint(animState.current.pathT, tempPos);
      lookCurve.getPoint(animState.current.pathT, tempLook);

      tempPos.x += parallaxSmoothed.current.x * 0.42;
      tempPos.y += parallaxSmoothed.current.y * 0.16;

      camera.position.lerp(tempPos, Math.min(1, dt * 5.5));

      tempDir.copy(tempLook).sub(camera.position).normalize();
      const baseYaw = Math.atan2(-tempDir.x, -tempDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.85, 0.85));

      const finalYaw = baseYaw + dragOffset.current.yaw - parallaxSmoothed.current.x * 0.09;
      const finalPitch = THREE.MathUtils.clamp(
        basePitch + dragOffset.current.pitch + parallaxSmoothed.current.y * 0.06,
        -0.45,
        0.85
      );

      camera.rotation.order = 'YXZ';
      camera.rotation.y = finalYaw;
      camera.rotation.x = finalPitch;
      camera.rotation.z = parallaxSmoothed.current.x * -0.015;
    } else {
      const moveSpeed = 5.5 * dt;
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

      freePos.current.x = THREE.MathUtils.clamp(freePos.current.x, -42, 42);
      freePos.current.z = THREE.MathUtils.clamp(freePos.current.z, -38, 34);
      const groundH = getTerrainHeight(freePos.current.x, freePos.current.z);
      freePos.current.y = THREE.MathUtils.lerp(freePos.current.y, groundH + 1.85, dt * 4.5);

      camera.position.lerp(freePos.current, Math.min(1, dt * 6.0));
      camera.rotation.order = 'YXZ';
      camera.rotation.y = freeLook.current.yaw - parallaxSmoothed.current.x * 0.06;
      camera.rotation.x = THREE.MathUtils.clamp(
        freeLook.current.pitch + parallaxSmoothed.current.y * 0.04,
        -0.45,
        0.85
      );
      camera.rotation.z = 0;
    }
  });

  return null;
}
