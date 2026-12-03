// src/presentation/components/FirstPersonController.tsx
import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { PointerLockControls } from '@react-three/drei';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { meshColliders, supermarketFloorColliders, worldColliders } from '../utils/colliders';
import { useSimulationStore } from '../../application/store/useSimulationStore';
import { usePhoneStore } from '../../application/store/usePhoneStore';

const collisionRaycaster = new THREE.Raycaster();
const PLAYER_RADIUS = 0.3;

function isPositionBlocked(
  position: THREE.Vector3,
  previousPosition: THREE.Vector3 = position,
): boolean {
  if (position.x <= -23.45 || position.x >= 25.65) return true;
  if (position.z <= -89 || position.z >= 89) return true;

  const playerBox = new THREE.Box3(
    new THREE.Vector3(position.x - PLAYER_RADIUS, position.y - 1.6, position.z - PLAYER_RADIUS),
    new THREE.Vector3(position.x + PLAYER_RADIUS, position.y + 0.4, position.z + PLAYER_RADIUS)
  );

  for (const collider of worldColliders) {
    if (supermarketFloorColliders.includes(collider)) continue;
    // El andén y el piso sostienen al jugador, pero no deben comportarse como paredes.
    if (collider.max.y <= 0.16) continue;
    if (playerBox.intersectsBox(collider)) {
      return true;
    }
  }

  const movement = new THREE.Vector3(
    position.x - previousPosition.x,
    0,
    position.z - previousPosition.z,
  );
  const movementDistance = movement.length();
  if (movementDistance > 0.001 && meshColliders.length > 0) {
    movement.normalize();
    const floorY = previousPosition.y - 1.6;
    for (const height of [0.2, 0.8, 1.45]) {
      collisionRaycaster.set(
        new THREE.Vector3(previousPosition.x, floorY + height, previousPosition.z),
        movement,
      );
      collisionRaycaster.near = 0;
      collisionRaycaster.far = movementDistance + PLAYER_RADIUS;
      if (collisionRaycaster.intersectObjects(meshColliders, false).length > 0) return true;
    }
  }

  return false;
}

function getWalkableSurfaceY(x: number, z: number, currentY: number): number | null {
  let highestSurface: number | null = null;
  for (const collider of worldColliders) {
    const isWalkable = supermarketFloorColliders.includes(collider) || collider.max.y <= 0.16;
    if (!isWalkable) continue;
    const overlapsPlayer =
      x + 0.3 > collider.min.x && x - 0.3 < collider.max.x &&
      z + 0.3 > collider.min.z && z - 0.3 < collider.max.z;
    const surfaceY = collider.max.y;
    if (!overlapsPlayer || Math.abs(surfaceY - currentY) > 0.45) continue;
    if (highestSurface === null || surfaceY > highestSurface) highestSurface = surfaceY;
  }
  return highestSurface;
}

// Funciones utilitarias para disparar eventos de teclado desde VR
function fireKeyPress(code: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }));
}

function fireKeyRelease(code: string) {
  window.dispatchEvent(new KeyboardEvent('keyup', { code }));
}

interface FirstPersonControllerProps {
  xrOriginRef?: React.RefObject<THREE.Group | null>;
  isMovementPaused?: boolean;
}

export const FirstPersonController: React.FC<FirstPersonControllerProps> = ({ xrOriginRef, isMovementPaused = false }) => {
  const { camera, gl } = useThree();
  const moveState = useRef({ forward: false, backward: false, left: false, right: false });
  const rotationRef = useRef({ yaw: 0, pitch: 0 });
  const controlsRef = useRef<any>(null);
  const isPhoneOpen = usePhoneStore((s) => s.isOpen);

  const rightController = useXRInputSourceState('controller', 'right');
  const leftController = useXRInputSourceState('controller', 'left');

  // Referencias para evitar que los botones se disparen cientos de veces por segundo
  const triggerWasPressed = useRef(false);
  const menuWasPressed = useRef(false);
  const buttonAWasPressed = useRef(false);
  const buttonBWasPressed = useRef(false);
  const triggerIsPlacingFurniture = useRef(false);
  
  const snapTurnCooldown = useRef(0);
  const phoneNavigationCooldown = useRef(0);

  useEffect(() => {
    if (isPhoneOpen && controlsRef.current) {
      controlsRef.current.unlock();
    }
  }, [isPhoneOpen]);

  useEffect(() => {
    camera.position.set(-16, 1.68, 0);
    camera.rotation.set(0, Math.PI / 2, 0);

    const euler = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
    rotationRef.current.yaw = euler.y;
    rotationRef.current.pitch = euler.x;

    const handleKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA') return;

      if (e.code === 'KeyW' || e.code === 'ArrowUp') moveState.current.forward = true;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') moveState.current.backward = true;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') moveState.current.left = true;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') moveState.current.right = true;
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') moveState.current.forward = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') moveState.current.backward = false;
      if (e.code === 'KeyA' || e.code === 'ArrowLeft') moveState.current.left = false;
      if (e.code === 'KeyD' || e.code === 'ArrowRight') moveState.current.right = false;
    };

    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('keyup', handleKeyUp, true);

    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('keyup', handleKeyUp, true);
    };
  }, [camera]);

  // ===================================================
  //  LÓGICA EXCLUSIVA DE VR
  // ===================================================
  function handleVRFrame(delta: number) {
    if (isMovementPaused) return;
    const speed = 2.2 * delta;
    const phoneOpen = usePhoneStore.getState().isOpen;
    
    // 1. Gatillo (Interacción Principal - Tecla E)
    const trigger = rightController?.gamepad?.['xr-standard-trigger'] ?? leftController?.gamepad?.['xr-standard-trigger'];
    const triggerPressed = trigger?.state === 'pressed';
    if (triggerPressed && !triggerWasPressed.current) {
      if (phoneOpen) window.dispatchEvent(new CustomEvent('vr-phone-action', { detail: { action: 'select' } }));
      else if (useSimulationStore.getState().holdingFurniture) {
        triggerIsPlacingFurniture.current = true;
      } else {
        triggerIsPlacingFurniture.current = false;
        fireKeyPress('KeyE');
      }
    }
    if (!triggerPressed && triggerWasPressed.current) {
      if (triggerIsPlacingFurniture.current) {
        window.dispatchEvent(new CustomEvent('vr-place-furniture'));
        triggerIsPlacingFurniture.current = false;
      } else {
        if (!phoneOpen) fireKeyRelease('KeyE');
        window.dispatchEvent(new CustomEvent('vr-trigger-release'));
      }
    }
    triggerWasPressed.current = triggerPressed;

    // 2. Menú (Abrir Celular)
    const menuButton = leftController?.gamepad?.['x-button']; 
    const menuPressed = menuButton?.state === 'pressed';
    if (menuPressed && !menuWasPressed.current && !isMovementPaused) {
      usePhoneStore.setState((s) => ({ isOpen: !s.isOpen }));
    }
    menuWasPressed.current = menuPressed;

    // 3. Grip is not used to release held objects; the trigger release owns that action.
    // 4. Botones A/X (Confirmar) y B/Y (Cancelar)
    const buttonA = rightController?.gamepad?.['a-button'];
    const buttonAPressed = buttonA?.state === 'pressed';
    if (buttonAPressed && !buttonAWasPressed.current) {
      if (phoneOpen) window.dispatchEvent(new CustomEvent('vr-phone-action', { detail: { action: 'checkout' } }));
      else if (!useSimulationStore.getState().holdingFurniture) fireKeyPress('Enter');
    }
    buttonAWasPressed.current = buttonAPressed;

    const buttonB = rightController?.gamepad?.['b-button'];
    const buttonBPressed = buttonB?.state === 'pressed';
    if (buttonBPressed && !buttonBWasPressed.current) fireKeyPress('Escape'); // Cancelar/Cerrar diálogo
    buttonBWasPressed.current = buttonBPressed;

    if (!xrOriginRef?.current || isMovementPaused) return;

    // 5. Movimiento con Joystick Izquierdo
    const session = gl.xr.getSession();
    const nativeLeftGamepad = session
      ? Array.from(session.inputSources).find((source) => source.handedness === 'left')?.gamepad
      : undefined;
    const leftGamepad = leftController?.gamepad as any;
    const leftStick = leftGamepad?.['xr-standard-thumbstick'];
    const nativeAxes = nativeLeftGamepad?.axes ?? [];
    const nativeStickUsesStandardAxes = Math.abs(nativeAxes[2] ?? 0) + Math.abs(nativeAxes[3] ?? 0) >
      Math.abs(nativeAxes[0] ?? 0) + Math.abs(nativeAxes[1] ?? 0);
    const moveX = leftStick?.xAxis ?? (nativeStickUsesStandardAxes ? nativeAxes[2] : nativeAxes[0]) ?? 0;
    const moveZ = leftStick?.yAxis ?? (nativeStickUsesStandardAxes ? nativeAxes[3] : nativeAxes[1]) ?? 0;

    if (Math.abs(moveX) > 0.15 || Math.abs(moveZ) > 0.15) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(xrOriginRef.current.quaternion);
      forward.y = 0;
      forward.normalize();

      const side = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize();

      const direction = new THREE.Vector3();
      direction.addScaledVector(forward, -moveZ);
      direction.addScaledVector(side, moveX);
      direction.clampLength(0, 1).multiplyScalar(speed);

      const currentWorldPosition = camera.getWorldPosition(new THREE.Vector3());
      const nextWorldPosition = currentWorldPosition.clone().add(direction);
      const originPosition = xrOriginRef.current.position;
      const supportY = getWalkableSurfaceY(nextWorldPosition.x, nextWorldPosition.z, originPosition.y);
      if (supportY !== null) {
        nextWorldPosition.y += supportY - originPosition.y;
      }
      if (supportY !== null && !isPositionBlocked(nextWorldPosition, currentWorldPosition)) {
        xrOriginRef.current.position.add(direction);
        xrOriginRef.current.position.y = supportY;
      }
    }

    // 6. Giro de cámara (Snap-turn) con Joystick Derecho
    snapTurnCooldown.current -= delta;
    const rightGamepad = rightController?.gamepad as any;
    const nativeRightGamepad = session
      ? Array.from(session.inputSources).find((source) => source.handedness === 'right')?.gamepad
      : undefined;
    const rightStick = rightGamepad?.['xr-standard-thumbstick'];
    const rightAxes = nativeRightGamepad?.axes ?? [];
    const rightStickUsesStandardAxes = Math.abs(rightAxes[2] ?? 0) + Math.abs(rightAxes[3] ?? 0) >
      Math.abs(rightAxes[0] ?? 0) + Math.abs(rightAxes[1] ?? 0);
    const turnX = rightStick?.xAxis ?? (rightStickUsesStandardAxes ? rightAxes[2] : rightAxes[0]) ?? 0;
    const turnY = rightStick?.yAxis ?? (rightStickUsesStandardAxes ? rightAxes[3] : rightAxes[1]) ?? 0;

    phoneNavigationCooldown.current -= delta;
    if (phoneOpen && Math.abs(turnY) > 0.55 && phoneNavigationCooldown.current <= 0) {
      window.dispatchEvent(new CustomEvent('vr-phone-action', {
        detail: { action: turnY < 0 ? 'next' : 'previous' },
      }));
      phoneNavigationCooldown.current = 0.25;
    }

    if (Math.abs(turnX) > 0.6 && snapTurnCooldown.current <= 0) {
      const snapAngle = Math.PI / 4; // 45 grados
      xrOriginRef.current.rotation.y -= Math.sign(turnX) * snapAngle;
      snapTurnCooldown.current = 0.35; // Cooldown de 0.35 segundos
    }
  }

  useFrame((_, delta) => {
    if (gl.xr.isPresenting) {
      handleVRFrame(delta);
      return;
    }

    // LÓGICA DE ESCRITORIO
    if (isMovementPaused) return;
    const speed = 10 * delta;
    const moveForward = (moveState.current.forward ? 1 : 0) - (moveState.current.backward ? 1 : 0);
    const moveSide = (moveState.current.right ? 1 : 0) - (moveState.current.left ? 1 : 0);

    const cameraDirection = new THREE.Vector3();
    camera.getWorldDirection(cameraDirection);
    cameraDirection.y = 0;
    cameraDirection.normalize();

    const cameraSide = new THREE.Vector3();
    cameraSide.crossVectors(cameraDirection, camera.up).normalize();

    const direction = new THREE.Vector3();
    direction.addScaledVector(cameraDirection, moveForward);
    direction.addScaledVector(cameraSide, moveSide);

    direction.clampLength(0, 1).multiplyScalar(speed);

    const nextPos = camera.position.clone();
    nextPos.x += direction.x;
    if (!isPositionBlocked(nextPos, camera.position)) {
      camera.position.x = nextPos.x;
    }

    const nextPosZ = camera.position.clone();
    nextPosZ.z += direction.z;
    if (!isPositionBlocked(nextPosZ, camera.position)) {
      camera.position.z = nextPosZ.z;
    }

    camera.position.y = 1.6;
  });

  return isMovementPaused ? null : <PointerLockControls ref={controlsRef} />;
};