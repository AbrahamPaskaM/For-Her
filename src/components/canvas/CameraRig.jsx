import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { GARDEN_CONFIG } from '../../config/gardenConfig';
import { getTerrainHeight } from '../../utils/noise';

/**
 * Orchestrates the emotional Opening Sequence ("Open My Gift"),
 * GSAP progressive reveals (camera glide, tree lights, snowfall, heart formation),
 * mouse parallax, drag-to-look (mouse + touch), and Free Exploration controls.
 */
export default function CameraRig({
  giftOpened,
  cinematicMode,
  manualNightTarget,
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
    pathT: 0,
    night: 0.92,
    treeLight: 0.08,
    snowReveal: 0.0,
    heartForm: 0.0,
  });

  const pointerNorm = useRef({ x: 0, y: 0 });
  const parallaxSmoothed = useRef({ x: 0, y: 0 });

  const isDragging = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const dragOffset = useRef({ yaw: 0, pitch: 0 });
  const freeLook = useRef({ yaw: 0, pitch: 0.08 });
  const freePos = useRef(new THREE.Vector3(0.35, 1.5, 19.5));
  const keysPressed = useRef(new Set());
  const pinchDistRef = useRef(null);

  const prevCinematicRef = useRef(cinematicMode);
  const giftOpenedRef = useRef(giftOpened);
  const cinematicModeRef = useRef(cinematicMode);
  giftOpenedRef.current = giftOpened;
  cinematicModeRef.current = cinematicMode;

  // Smooth cinematic glide framing foreground flowers, pine Christmas tree (left), Ivory Moon (upper-left), & Heart (upper-right)
  const { posCurve, lookCurve } = useMemo(() => {
    const posPoints = [
      new THREE.Vector3(0.35, getTerrainHeight(0.35, 19.5) + 1.25, 19.5),
      new THREE.Vector3(-0.25, getTerrainHeight(-0.25, 13.0) + 1.38, 13.0),
      new THREE.Vector3(0.45, getTerrainHeight(0.45, 6.0) + 1.55, 6.0),
      new THREE.Vector3(-0.45, getTerrainHeight(-0.45, -0.5) + 1.78, -0.5),
      new THREE.Vector3(0.25, getTerrainHeight(0.25, -5.0) + 2.02, -5.0),
      new THREE.Vector3(0.1, getTerrainHeight(0.1, -7.5) + 2.15, -7.5),
    ];

    const lookPoints = [
      new THREE.Vector3(-0.4, 5.2, -32.0),
      new THREE.Vector3(-0.8, 5.6, -34.0),
      new THREE.Vector3(-1.1, 6.0, -36.0),
      new THREE.Vector3(-0.6, 7.0, -42.0),
      new THREE.Vector3(0.2, 8.2, -48.0),
      new THREE.Vector3(0.3, 8.8, -52.0),
    ];

    return {
      posCurve: new THREE.CatmullRomCurve3(posPoints, false, 'catmullrom', 0.5),
      lookCurve: new THREE.CatmullRomCurve3(lookPoints, false, 'catmullrom', 0.5),
    };
  }, []);

  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempLook = useMemo(() => new THREE.Vector3(), []);
  const tempDir = useMemo(() => new THREE.Vector3(), []);

  // Build GSAP Opening Sequence & 3-Chapter Journey
  useEffect(() => {
    if (manualTweenRef.current) {
      manualTweenRef.current.kill();
      manualTweenRef.current = null;
    }
    if (timelineRef.current) {
      timelineRef.current.kill();
    }

    const state = animState.current;
    state.pathT = 0;
    state.night = 0.92;
    state.treeLight = 0.08;
    state.snowReveal = 0.0;
    state.heartForm = 0.0;

    onSceneChange?.(1);
    onRevealStageChange?.(0);
    onDayNightSync?.(true);

    const tl = gsap.timeline({ paused: true });

    // Slow emotional choreography after clicking "Open My Gift"
    // 1. Camera glides gently forward across the snowy blooms
    tl.to(state, {
      pathT: 1.0,
      night: 1.0,
      duration: 24.0,
      ease: 'sine.inOut',
    }, 0);

    // 2. Christmas tree lights illuminate progressively from bottom to star topper
    tl.to(state, {
      treeLight: 1.0,
      duration: 4.5,
      ease: 'power2.inOut',
    }, 1.2);

    // 3. Snow begins falling gently
    tl.to(state, {
      snowReveal: 1.0,
      duration: 3.2,
      ease: 'sine.out',
    }, 1.8);

    // 4. Giant Heart forms smoothly from golden & pink particles
    tl.to(state, {
      heartForm: 1.0,
      duration: 5.2,
      ease: 'power2.out',
      onStart: () => onSceneChange?.(2),
    }, 3.8);

    // 5. "Merry Christmas" fades in
    tl.call(() => onRevealStageChange?.(1), null, 6.8);

    // 6. "I LOVE YOU" & supporting message fade in underneath
    tl.call(() => {
      onSceneChange?.(3);
      onRevealStageChange?.(2);
    }, null, 8.8);

    timelineRef.current = tl;
    if (giftOpenedRef.current && cinematicModeRef.current) {
      tl.play(0);
    }

    return () => tl.kill();
  }, [replaySignal]);

  // Start GSAP timeline once visitor clicks "Open My Gift"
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

  // Jump directly to Chapter I / II / III in Explore mode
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
      tl.seek(2.5);
      onSceneChange?.(1);
    } else if (scene === 2) {
      tl.seek(11.0);
      onSceneChange?.(2);
      onRevealStageChange?.(2);
    } else if (scene === 3) {
      tl.seek(22.0);
      onSceneChange?.(3);
      onRevealStageChange?.(2);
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
  }, [jumpToSceneSignal, cinematicMode, onSceneChange, onRevealStageChange, onDayNightSync, posCurve, lookCurve, tempLook, tempDir]);

  // Manual Winter Dusk / Midnight Night toggle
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
  }, [gl, cinematicMode, giftOpened]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);

    // Adaptive portrait FOV so mobile phones frame flowers, tree, moon, and heart comfortably
    const aspect = size.width / Math.max(1, size.height);
    const portraitBlend = aspect < 1.0 ? Math.min(1, Math.max(0, (1.0 - aspect) / 0.54)) : 0;
    const targetFov = THREE.MathUtils.lerp(48, 66, portraitBlend);
    if (Math.abs(camera.fov - targetFov) > 0.08) {
      camera.fov = targetFov;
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

      posCurve.getPoint(animState.current.pathT, tempPos);
      lookCurve.getPoint(animState.current.pathT, tempLook);

      tempPos.x += parallaxSmoothed.current.x * 0.36;
      tempPos.y += parallaxSmoothed.current.y * 0.14;

      camera.position.lerp(tempPos, Math.min(1, dt * 5.5));

      tempDir.copy(tempLook).sub(camera.position).normalize();
      const baseYaw = Math.atan2(-tempDir.x, -tempDir.z);
      const basePitch = Math.asin(THREE.MathUtils.clamp(tempDir.y, -0.85, 0.85));

      const finalYaw = baseYaw + dragOffset.current.yaw - parallaxSmoothed.current.x * 0.08;
      const finalPitch = THREE.MathUtils.clamp(
        basePitch + dragOffset.current.pitch + parallaxSmoothed.current.y * 0.05,
        -0.45,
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

      freePos.current.x = THREE.MathUtils.clamp(freePos.current.x, -40, 40);
      freePos.current.z = THREE.MathUtils.clamp(freePos.current.z, -36, 32);
      const groundH = getTerrainHeight(freePos.current.x, freePos.current.z);
      freePos.current.y = THREE.MathUtils.lerp(freePos.current.y, groundH + 1.65, dt * 4.5);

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
