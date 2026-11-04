// src/presentation/components/CarTraffic.tsx
import React, { useRef, useMemo, Suspense, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CarModel } from './CarModel';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { vehicleColliders } from '../utils/colliders';

const CAR_MODELS = {
  carro1: MODELOS_3D.carro2021,
  carro2: MODELOS_3D.carro2023,
  carro3: MODELOS_3D.carro2025,
};

interface VehicleData {
  id: number;
  laneX: number;
  initialZ: number;
  speed: number;
  direction: number;
  modelPath: string;
}

interface MovingVehicleProps extends VehicleData {
  allVehiclesRef: React.MutableRefObject<Map<number, THREE.Group>>;
  onPlayerHit?: (damage: number) => void;
  xrOriginRef?: React.RefObject<THREE.Group | null>;
}

function MovingVehicle({
  id,
  laneX,
  initialZ,
  speed,
  direction,
  modelPath,
  allVehiclesRef,
  onPlayerHit,
  xrOriginRef,
}: MovingVehicleProps) {
  const ref = useRef<THREE.Group>(null!);
  const { camera, gl } = useThree();
  const currentSpeed = useRef(speed);
  const lastHitTime = useRef(0);
  const colliderRef = useRef(new THREE.Box3());
  const modelCheckTimer = useRef(0);
  const [isNearPlayer, setIsNearPlayer] = useState(false);

  const setRef = (node: THREE.Group | null) => {
    ref.current = node!;
    if (node) {
      allVehiclesRef.current.set(id, node);
    } else {
      allVehiclesRef.current.delete(id);
    }
  };

  useFrame((state, delta) => {
    if (!ref.current) return;

    const myZ = ref.current.position.z;
    let distanceToCarAhead = Infinity;

    allVehiclesRef.current.forEach((otherGroup, otherId) => {
      if (otherId === id) return;

      if (Math.abs(otherGroup.position.x - laneX) < 0.5) {
        const otherZ = otherGroup.position.z;
        const distAhead = (otherZ - myZ) * direction;

        if (distAhead > 0 && distAhead < distanceToCarAhead) {
          distanceToCarAhead = distAhead;
        }
      }
    });

    let targetSpeed = speed;
    if (distanceToCarAhead < 12) {
      targetSpeed = 0;
    } else if (distanceToCarAhead < 25) {
      targetSpeed = speed * ((distanceToCarAhead - 12) / 13);
    }

    currentSpeed.current = THREE.MathUtils.lerp(
      currentSpeed.current,
      targetSpeed,
      delta * 5
    );

    ref.current.position.z += currentSpeed.current * direction * delta;

    ref.current.updateMatrixWorld(true);
    const carBounds = new THREE.Box3().setFromObject(ref.current);
    // Mantiene una zona de colision estable aunque el modelo GLB tarde en cargar.
    if (carBounds.isEmpty()) {
      carBounds.setFromCenterAndSize(
        new THREE.Vector3(ref.current.position.x, 0.9, ref.current.position.z),
        new THREE.Vector3(2.4, 1.8, 4.8),
      );
    } else {
      carBounds.expandByScalar(0.12);
    }
    colliderRef.current.copy(carBounds);
    if (!vehicleColliders.includes(colliderRef.current)) vehicleColliders.push(colliderRef.current);

    if (direction === -1 && ref.current.position.z < -80) {
      ref.current.position.z += 150;
    } else if (direction === 1 && ref.current.position.z > 80) {
      ref.current.position.z -= 150;
    }

    if (!isNearPlayer) {
      modelCheckTimer.current += delta;
      if (modelCheckTimer.current >= 0.5) {
        modelCheckTimer.current = 0;
        const distanceX = camera.position.x - ref.current.position.x;
        const distanceZ = camera.position.z - ref.current.position.z;
        if (distanceX * distanceX + distanceZ * distanceZ <= 35 * 35) {
          setIsNearPlayer(true);
        }
      }
    }

    const playerPosition = new THREE.Vector3();
    camera.getWorldPosition(playerPosition);
    const dx = playerPosition.x - ref.current.position.x;
    const dz = playerPosition.z - ref.current.position.z;
    const distance = Math.sqrt(dx * dx + dz * dz);

    if (distance < 2.5) {
      const now = state.clock.getElapsedTime();
      if (now - lastHitTime.current > 0.8) {
        lastHitTime.current = now;
        const pushDirection = playerPosition.x >= ref.current.position.x ? 1 : -1;
        const pushDistance = 1.15;
        if (gl.xr.isPresenting && xrOriginRef?.current) {
          xrOriginRef.current.position.x += pushDirection * pushDistance;
        } else {
          camera.position.x += pushDirection * pushDistance;
        }

        if (onPlayerHit) {
          onPlayerHit(35);
        }
      }
    }
  });

  React.useEffect(() => () => {
    const index = vehicleColliders.indexOf(colliderRef.current);
    if (index >= 0) vehicleColliders.splice(index, 1);
  }, []);

  const rotationY = direction === -1 ? Math.PI : 0;

  return (
    <group ref={setRef} position={[laneX, 0, initialZ]} rotation={[0, rotationY, 0]}>
      {isNearPlayer && (
        <Suspense fallback={null}>
          <CarModel modelPath={modelPath} />
        </Suspense>
      )}
    </group>
  );
}

interface CarTrafficProps {
  onPlayerHit?: (damage: number) => void;
  xrOriginRef?: React.RefObject<THREE.Group | null>;
}

export const CarTraffic: React.FC<CarTrafficProps> = ({ onPlayerHit, xrOriginRef }) => {
  const allVehiclesRef = useRef<Map<number, THREE.Group>>(new Map());
  const SPEED = 14;

  const vehicles = useMemo<VehicleData[]>(() => [
    { id: 1, laneX: 2.2, initialZ: 50,  speed: SPEED, direction: -1, modelPath: CAR_MODELS.carro1 },
    { id: 2, laneX: 2.2, initialZ: 0,   speed: SPEED, direction: -1, modelPath: CAR_MODELS.carro2 },
    { id: 3, laneX: 2.2, initialZ: -50, speed: SPEED, direction: -1, modelPath: CAR_MODELS.carro3 },
    { id: 5, laneX: -2.2, initialZ: -50, speed: SPEED, direction: 1, modelPath: CAR_MODELS.carro1 },
    { id: 6, laneX: -2.2, initialZ: 0,   speed: SPEED, direction: 1, modelPath: CAR_MODELS.carro2 },
    { id: 7, laneX: -2.2, initialZ: 50,  speed: SPEED, direction: 1, modelPath: CAR_MODELS.carro3 },
  ], []);

  return (
    <group>
      {vehicles.map((v) => (
        <MovingVehicle
          key={v.id}
          {...v}
          allVehiclesRef={allVehiclesRef}
          onPlayerHit={onPlayerHit}
          xrOriginRef={xrOriginRef}
        />
      ))}
    </group>
  );
};