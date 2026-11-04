// src/presentation/components/HeldPhone3D.tsx


//**********PUEDO BORRARLO NO PASA NADA**********//
//En SupermarketScene.tsx, elimina la línea <HeldPhone3D/>//

import React, { useEffect, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { usePhoneStore } from '../../application/store/usePhoneStore';
import { PhoneUI } from './PhoneUI';

export const HeldPhone3D: React.FC = () => {
  const { camera, gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const isOpen = usePhoneStore((s) => s.isOpen);
  const leftController = useXRInputSourceState('controller', 'left');
  const [isVrPresenting, setIsVrPresenting] = useState(gl.xr.isPresenting);

  useEffect(() => {
    const renderer = gl;
    const handleSessionStart = () => setIsVrPresenting(true);
    const handleSessionEnd = () => setIsVrPresenting(false);
    renderer.xr.addEventListener('sessionstart', handleSessionStart);
    renderer.xr.addEventListener('sessionend', handleSessionEnd);
    return () => {
      renderer.xr.removeEventListener('sessionstart', handleSessionStart);
      renderer.xr.removeEventListener('sessionend', handleSessionEnd);
    };
  }, [gl]);

  const targetPosition = new THREE.Vector3();
  const targetQuaternion = new THREE.Quaternion();
  const controllerPosition = new THREE.Vector3();
  const controllerQuaternion = new THREE.Quaternion();
  const controllerRight = new THREE.Vector3(1, 0, 0);
  const controllerUp = new THREE.Vector3(0, 1, 0);
  const controllerForward = new THREE.Vector3(0, 0, -1);

  useFrame((_, delta) => {
    if (!groupRef.current || !isOpen) return;

    if (gl.xr.isPresenting && leftController?.object && groupRef.current.parent) {
      leftController.object.getWorldPosition(controllerPosition);
      leftController.object.getWorldQuaternion(controllerQuaternion);

      // El telefono descansa encima de la empunadura izquierda y gira con ella.
      controllerRight.set(1, 0, 0).applyQuaternion(controllerQuaternion);
      controllerUp.set(0, 1, 0).applyQuaternion(controllerQuaternion);
      controllerForward.set(0, 0, -1).applyQuaternion(controllerQuaternion);
      targetPosition.copy(controllerPosition)
        .addScaledVector(controllerRight, 0.035)
        .addScaledVector(controllerUp, 0.075)
        .addScaledVector(controllerForward, 0.025);
      targetQuaternion.copy(controllerQuaternion)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, Math.PI / 2)));

      groupRef.current.parent.worldToLocal(targetPosition);
    } else {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      targetPosition.copy(camera.position)
        .addScaledVector(right, 0.08)
        .addScaledVector(up, 0.02)
        .addScaledVector(forward, 0.21);
      targetQuaternion.copy(camera.quaternion)
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, -0.1, 0)));
    }

    const smoothFactor = 1 - Math.exp(-delta * 12);
    groupRef.current.position.lerp(targetPosition, smoothFactor);
    groupRef.current.quaternion.slerp(targetQuaternion, smoothFactor);
  });

  if (!isOpen || !isVrPresenting || !gl.xr.isPresenting) return null;

  return (
    <group ref={groupRef}>
      {/* Carcasa trasera compacta */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.07, 0.14, 0.006]} />
        <meshStandardMaterial color="#0f172a" metalness={0.8} roughness={0.2} />
      </mesh>

      {/* Pantalla frontal encendida */}
      <mesh position={[0, 0, 0.0035]}>
        <planeGeometry args={[0.065, 0.13]} />
        <meshBasicMaterial color="#1e293b" />
      </mesh>

      <mesh
        position={[0, 0, 0.012]}
        onClick={(event) => {
          event.stopPropagation();
          const projectedPoint = event.point.clone().project(event.camera);
          const canvasBounds = gl.domElement.getBoundingClientRect();
          const clientX = canvasBounds.left + (projectedPoint.x + 1) * canvasBounds.width / 2;
          const clientY = canvasBounds.top + (1 - projectedPoint.y) * canvasBounds.height / 2;
          const target = document.elementFromPoint(clientX, clientY);
          if (!target || target === gl.domElement) return;

          target.dispatchEvent(new MouseEvent('click', {
            bubbles: true,
            cancelable: true,
            clientX,
            clientY,
            view: window,
          }));
        }}
      >
        <planeGeometry args={[0.065, 0.13]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      <Html transform position={[0, 0, 0.007]} distanceFactor={0.16} zIndexRange={[1, 2]}>
        <div style={{ width: 300, height: 600, pointerEvents: 'auto', userSelect: 'none' }}>
          <PhoneUI embedded />
        </div>
      </Html>

      {/* Bisel del Módulo de Cámara */}
      <mesh position={[0.017, 0.05, -0.0035]}>
        <boxGeometry args={[0.02, 0.025, 0.002]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
    </group>
  );
};