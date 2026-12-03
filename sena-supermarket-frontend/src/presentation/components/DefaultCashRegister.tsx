import React, { useEffect, useMemo, useRef } from 'react';
import { Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useXRInputSourceState } from '@react-three/xr';
import * as THREE from 'three';
import { registerObjectMeshColliders, removeObjectMeshColliders } from '../utils/colliders';
import { CashRegister3D } from './CashRegister3D';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { useGLTFModel } from '../utils/gltfLoader';
import { useSimulationStore } from '../../application/store/useSimulationStore';

const OfficialCashDesk: React.FC = () => {
  const { scene } = useGLTFModel(MODELOS_3D.mesaCajaRegistradora);
  const model = useMemo(() => scene.clone(true), [scene]);
  const modelRootRef = useRef<THREE.Group>(null);
  const transform = useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = new THREE.Vector3(2.3 / size.x, 1.05 / size.y, 1.25 / size.z);
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(-center.x * scale.x, -bounds.min.y * scale.y, -center.z * scale.z),
    };
  }, [model]);

  useEffect(() => {
    if (!modelRootRef.current) return;
    const colliders = registerObjectMeshColliders(modelRootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [model, transform]);

  return (
    <group ref={modelRootRef} scale={transform.scale} position={transform.offset}>
      <primitive object={model} />
    </group>
  );
};

const DefaultCashRegister: React.FC = () => {
  const drawerRef = useRef<THREE.Group>(null);
  const screenRootRef = useRef<THREE.Group>(null);
  const cashTargetsRef = useRef<THREE.Mesh[]>([]);
  const raycasterRef = useRef(new THREE.Raycaster());
  const rightController = useXRInputSourceState('controller', 'right');
  const gripWasPressed = useRef(false);
  const drawerTarget = useRef(0);
  const registerUnlocked = useSimulationStore((state) =>
    !state.placedFurniture.some((item) => item.catalogId === 'mueble_caja') &&
    state.furnitureInventory.some((item) => item.catalogId === 'mueble_caja'),
  );
  const { scene: screenScene } = useGLTFModel(MODELOS_3D.pantallaRegistradora);
  const screenModel = useMemo(() => screenScene.clone(true), [screenScene]);

  useEffect(() => {
    if (!screenRootRef.current || !drawerRef.current) return;
    const screenColliders = registerObjectMeshColliders(screenRootRef.current);
    const drawerColliders = registerObjectMeshColliders(drawerRef.current);
    return () => {
      removeObjectMeshColliders(screenColliders);
      removeObjectMeshColliders(drawerColliders);
    };
  }, [screenModel]);

  const setCashTarget = (index: number, amount: number, mesh: THREE.Mesh | null) => {
    if (!mesh) return;
    mesh.userData.cashAmount = amount;
    cashTargetsRef.current[index] = mesh;
  };

  useEffect(() => {
    const handleDrawer = (event: Event) => {
      drawerTarget.current = (event as CustomEvent<{ open: boolean }>).detail.open ? 1 : 0;
    };
    window.addEventListener('cash-drawer-state', handleDrawer);
    return () => {
      window.removeEventListener('cash-drawer-state', handleDrawer);
    };
  }, []);

  useFrame((_, delta) => {
    if (drawerRef.current) {
      drawerRef.current.position.z = THREE.MathUtils.damp(drawerRef.current.position.z, 0.52 + drawerTarget.current * 0.38, 12, delta);
    }

    const gripPressed = rightController?.gamepad?.['xr-standard-squeeze']?.state === 'pressed';
    if (registerUnlocked && gripPressed && !gripWasPressed.current && drawerTarget.current > 0.5 && rightController?.object) {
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
    <group position={[-19.3, 0.035, 4.3]} rotation={[0, Math.PI / 2, 0]}>
      <OfficialCashDesk />
      <group ref={screenRootRef} position={[0.58, 1.05, -0.2]}>
        <primitive object={screenModel} />
      </group>

      {registerUnlocked ? (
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
      ) : (
        <Text position={[0, 1.35, 0.58]} fontSize={0.085} maxWidth={1.6} textAlign="center" color="#facc15" anchorX="center" anchorY="middle">
          Caja Registradora
        </Text>
      )}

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

      {registerUnlocked && <CashRegister3D />}
    </group>
  );
};

export default DefaultCashRegister;