// src/presentation/components/CarTraffic.tsx
import React, { useRef, useMemo, Suspense, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CarModel } from './CarModel';
import { MODELOS_3D } from '../../application/data/modelosUrls';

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
  const modelCheckTimer = useRef(0);
  const playerPosition = useRef(new THREE.Vector3());
  const detailedModelRef = useRef(false);
  const [isNearPlayer, setIsNearPlayer] = useState(false);

  const setRef = (node: THREE.Group | null) => {
    ref.current = node!;
    if (node) {
      allVehiclesRef.current.set(id, node);
    } else {
      allVehiclesRef.current.delete(id);
    }
  };

  useFrame((_, delta) => {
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

    if (direction === -1 && ref.current.position.z < -80) {
      ref.current.position.z += 150;
    } else if (direction === 1 && ref.current.position.z > 80) {
      ref.current.position.z -= 150;
    }

    modelCheckTimer.current += delta;
    if (modelCheckTimer.current >= 0.5) {
      modelCheckTimer.current = 0;
      camera.getWorldPosition(playerPosition.current);
      const distanceX = playerPosition.current.x - ref.current.position.x;
      const distanceZ = playerPosition.current.z - ref.current.position.z;
      const distanceSquared = distanceX * distanceX + distanceZ * distanceZ;
      const shouldLoadModel = detailedModelRef.current
        ? distanceSquared <= 20 * 20
        : distanceSquared <= 14 * 14;
      if (shouldLoadModel !== detailedModelRef.current) {
        detailedModelRef.current = shouldLoadModel;
        setIsNearPlayer(shouldLoadModel);
      }
    }

    camera.getWorldPosition(playerPosition.current);
    const dx = playerPosition.current.x - ref.current.position.x;
    const dz = playerPosition.current.z - ref.current.position.z;
    const distanceSquared = dx * dx + dz * dz;

    if (distanceSquared < 2.5 * 2.5) {
      const now = performance.now() / 1000;
      if (now - lastHitTime.current > 0.8) {
        lastHitTime.current = now;
        const pushDirection = playerPosition.current.x >= ref.current.position.x ? 1 : -1;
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

  const rotationY = direction === -1 ? Math.PI : 0;

  return (
    <group ref={setRef} position={[laneX, 0, initialZ]} rotation={[0, rotationY, 0]}>
      {isNearPlayer ? (
        <Suspense fallback={<CarProxy />}>
          <CarModel modelPath={modelPath} />
        </Suspense>
      ) : <CarProxy />}
    </group>
  );
}

function CarProxy() {
  return (
    <group>
      <mesh position={[0, 0.55, 0]}>
        <boxGeometry args={[1.65, 0.9, 3.2]} />
        <meshStandardMaterial color="#475569" roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.05, -0.15]}>
        <boxGeometry args={[1.35, 0.55, 1.5]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.8} />
      </mesh>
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