import React, { useEffect, useRef } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { worldColliders } from '../utils/colliders';
import { CashRegister3D } from './CashRegister3D';

const DefaultCashRegister: React.FC = () => {
  const registerRef = useRef<THREE.Group>(null);
  const drawerRef = useRef<THREE.Group>(null);
  const beltMarksRef = useRef<THREE.Mesh[]>([]);
  const cashTargetsRef = useRef<THREE.Mesh[]>([]);
  const raycasterRef = useRef(new THREE.Raycaster());
  const rightController = useXRInputSourceState('controller', 'right');
  const gripWasPressed = useRef(false);
  const drawerTarget = useRef(0);

  const setCashTarget = (index: number, amount: number, mesh: THREE.Mesh | null) => {
    if (!mesh) return;
    mesh.userData.cashAmount = amount;
    cashTargetsRef.current[index] = mesh;
  };

  useEffect(() => {
    const registerCollider = new THREE.Box3(
      new THREE.Vector3(-20.55, 0.08, 5.32),
      new THREE.Vector3(-18.05, 1.08, 6.68),
    );
    worldColliders.push(registerCollider);
    const handleDrawer = (event: Event) => {
      drawerTarget.current = (event as CustomEvent<{ open: boolean }>).detail.open ? 1 : 0;
    };
    window.addEventListener('cash-drawer-state', handleDrawer);
    return () => {
      window.removeEventListener('cash-drawer-state', handleDrawer);
      const colliderIndex = worldColliders.indexOf(registerCollider);
      if (colliderIndex >= 0) worldColliders.splice(colliderIndex, 1);
    };
  }, []);

  useFrame(({ clock }, delta) => {
    if (drawerRef.current) {
      drawerRef.current.position.z = THREE.MathUtils.damp(drawerRef.current.position.z, 0.52 + drawerTarget.current * 0.38, 12, delta);
    }
    beltMarksRef.current.forEach((mark, index) => {
      mark.position.x = ((clock.elapsedTime * 0.38 + index * 0.42) % 1.68) - 0.84;
    });

    const gripPressed = rightController?.gamepad?.['xr-standard-squeeze']?.state === 'pressed';
    if (gripPressed && !gripWasPressed.current && drawerTarget.current > 0.5 && rightController?.object) {
      const origin = rightController.object.getWorldPosition(new THREE.Vector3());
      const direction = rightController.object.getWorldDirection(new THREE.Vector3()).negate();
      raycasterRef.current.set(origin, direction);
      raycasterRef.current.far = 2;
      const hit = raycasterRef.current.intersectObjects(cashTargetsRef.current, false)[0];
      const amount = hit?.object.userData.cashAmount;
      if (typeof amount === 'number') {
        window.dispatchEvent(new CustomEvent('cash-grab-denomination', { detail: { amount } }));
      }
    }
    gripWasPressed.current = gripPressed;
  });

  return (
    <group ref={registerRef} position={[-19.3, 0.08, 6]} rotation={[0, Math.PI / 2, 0]}>
      <mesh position={[0, 0.49, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.3, 0.9, 1.25]} />
        <meshStandardMaterial color="#c82032" roughness={0.58} />
      </mesh>
      <mesh position={[0, 0.99, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.48, 0.14, 1.4]} />
        <meshStandardMaterial color="#dbe4ed" roughness={0.34} />
      </mesh>
      <mesh position={[-0.34, 1.075, 0]}>
        <boxGeometry args={[1.45, 0.035, 0.88]} />
        <meshStandardMaterial color="#222c3a" metalness={0.22} roughness={0.32} />
      </mesh>
      {Array.from({ length: 5 }, (_, index) => (
        <mesh
          key={index}
          ref={(mesh) => { if (mesh) beltMarksRef.current[index] = mesh; }}
          position={[-0.84 + index * 0.42, 1.097, 0]}
        >
          <boxGeometry args={[0.035, 0.008, 0.78]} />
          <meshStandardMaterial color="#718093" />
        </mesh>
      ))}

      <group position={[0.82, 1.18, 0.48]} rotation={[-0.18, 0, 0]} onClick={(event) => {
        event.stopPropagation();
        window.dispatchEvent(new CustomEvent('cash-card-payment'));
      }}>
        <mesh>
          <boxGeometry args={[0.38, 0.12, 0.48]} />
          <meshStandardMaterial color="#17212d" />
        </mesh>
        <mesh position={[0, 0.072, -0.04]} rotation={[-0.35, 0, 0]}>
          <boxGeometry args={[0.31, 0.018, 0.24]} />
          <meshStandardMaterial color="#38c8bd" emissive="#167e78" emissiveIntensity={0.35} />
        </mesh>
        <Text position={[0, 0.09, -0.035]} fontSize={0.045} color="#082a2b" anchorX="center" anchorY="middle">
          TARJETA
        </Text>
      </group>

      <group ref={drawerRef} position={[0, 0.76, 0.52]}>
        <mesh>
          <boxGeometry args={[1.55, 0.16, 0.72]} />
          <meshStandardMaterial color="#364354" metalness={0.2} roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.09, 0]}>
          <boxGeometry args={[1.43, 0.035, 0.59]} />
          <meshStandardMaterial color="#202a38" />
        </mesh>
        {[100000, 50000, 20000, 10000, 5000, 2000, 1000].map((amount, index) => (
          <group key={amount} position={[-0.57 + index * 0.19, 0.115, -0.11]} onClick={(event) => {
            event.stopPropagation();
            window.dispatchEvent(new CustomEvent('cash-grab-denomination', { detail: { amount } }));
          }}>
            <mesh ref={(mesh) => setCashTarget(index, amount, mesh)}>
              <boxGeometry args={[0.15, 0.018, 0.31]} />
              <meshStandardMaterial color={['#48a967', '#b45fc5', '#cf8373', '#d6bd58'][index % 4]} />
            </mesh>
            <Text position={[0, 0.012, 0]} fontSize={0.026} color="#10202a" anchorX="center" anchorY="middle">
              {amount.toLocaleString('es-CO')}
            </Text>
          </group>
        ))}
        {[1000, 500, 200, 100, 50].map((amount, index) => (
          <group key={amount} position={[-0.48 + index * 0.24, 0.125, 0.18]} onClick={(event) => {
            event.stopPropagation();
            window.dispatchEvent(new CustomEvent('cash-grab-denomination', { detail: { amount } }));
          }}>
            <mesh ref={(mesh) => setCashTarget(7 + index, amount, mesh)} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.025, 20]} />
              <meshStandardMaterial color="#d8b85f" metalness={0.5} roughness={0.36} />
            </mesh>
            <Text position={[0, 0.035, 0]} fontSize={0.03} color="#10202a" anchorX="center" anchorY="middle">
              {amount.toLocaleString('es-CO')}
            </Text>
          </group>
        ))}
      </group>

      <CashRegister3D />
    </group>
  );
};

export default DefaultCashRegister;