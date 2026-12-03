import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { SUPERMARKET_BOUNDS } from '../../application/data/supermarketBounds';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { useGLTFModel } from '../utils/gltfLoader';

const SIDEWALK_EDGE_X = -5;
const SIDEWALK_Z_LIMIT = 78;
const NPC_WALK_SPEED = 0.8;
const AVATAR_LOAD_DISTANCE = 6;
const AVATAR_UNLOAD_DISTANCE = 9;

const LoadedCustomerAvatar: React.FC<{ modelUrl: string; height: number }> = ({ modelUrl, height }) => {
  const { scene } = useGLTFModel(modelUrl);
  const model = useMemo(() => scene.clone(true), [scene]);
  const modelTransform = useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = size.y > 0.001 ? height / size.y : 1;
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(-center.x * scale, -bounds.min.y * scale, -center.z * scale),
    };
  }, [model, height]);

  return (
    <group scale={modelTransform.scale} position={modelTransform.offset}>
      <primitive object={model} />
    </group>
  );
};

const CustomerAvatarFallback: React.FC<{ height: number; color: string }> = ({ height, color }) => (
  <group scale={height / 1.65}>
    <mesh position={[0, 0.82, 0]}>
      <capsuleGeometry args={[0.18, 0.9, 4, 8]} />
      <meshStandardMaterial color={color} />
    </mesh>
    <mesh position={[0, 1.52, 0]}>
      <sphereGeometry args={[0.15, 12, 8]} />
      <meshStandardMaterial color="#d6a17a" />
    </mesh>
  </group>
);

class CustomerAvatarBoundary extends React.Component<{
  modelUrl: string;
  height: number;
  fallbackColor: string;
}, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error(`No se pudo cargar el modelo del cliente ${this.props.modelUrl}. Se usará una figura de respaldo.`, error);
  }

  render() {
    if (this.state.hasError) {
      return <CustomerAvatarFallback height={this.props.height} color={this.props.fallbackColor} />;
    }

    return <LoadedCustomerAvatar modelUrl={this.props.modelUrl} height={this.props.height} />;
  }
}

const CustomerAgent: React.FC<{
  modelUrl: string;
  startZ: number;
  delay: number;
  height?: number;
}> = ({
  modelUrl,
  startZ,
  delay,
  height = 1.65,
}) => {
  const camera = useThree((state) => state.camera);
  const groupRef = useRef<THREE.Group>(null);
  const direction = useRef(1);
  const walkDelay = useRef(delay);
  const avatarCheckTimer = useRef(0);
  const cameraPosition = useRef(new THREE.Vector3());
  const detailedAvatarRef = useRef(false);
  const [showDetailedAvatar, setShowDetailedAvatar] = React.useState(false);
  const fallbackColor = modelUrl === MODELOS_3D.npcMujer ? '#7c3aed' : '#0f766e';

  useFrame((_, delta) => {
    const group = groupRef.current;
    if (!group) return;

    avatarCheckTimer.current += delta;
    if (avatarCheckTimer.current >= 0.5) {
      avatarCheckTimer.current = 0;
      camera.getWorldPosition(cameraPosition.current);
      const distanceSquared = cameraPosition.current.distanceToSquared(group.position);
      const shouldLoadModel = detailedAvatarRef.current
        ? distanceSquared <= AVATAR_UNLOAD_DISTANCE ** 2
        : distanceSquared <= AVATAR_LOAD_DISTANCE ** 2;
      if (shouldLoadModel !== detailedAvatarRef.current) {
        detailedAvatarRef.current = shouldLoadModel;
        setShowDetailedAvatar(shouldLoadModel);
      }
    }

    group.position.x = Math.min(SUPERMARKET_BOUNDS.maxX + 1.2, SIDEWALK_EDGE_X - 1.2);
    group.position.y = 0.08;
    walkDelay.current = Math.max(0, walkDelay.current - delta);
    if (walkDelay.current > 0) return;

    group.position.z += direction.current * NPC_WALK_SPEED * Math.min(delta, 0.1);
    if (group.position.z >= SIDEWALK_Z_LIMIT) {
      group.position.z = SIDEWALK_Z_LIMIT;
      direction.current = -1;
    } else if (group.position.z <= -SIDEWALK_Z_LIMIT) {
      group.position.z = -SIDEWALK_Z_LIMIT;
      direction.current = 1;
    }
    group.rotation.y = direction.current > 0 ? Math.PI : 0;
  });

  return (
    <group
      ref={groupRef}
      position={[Math.min(SUPERMARKET_BOUNDS.maxX + 1.2, SIDEWALK_EDGE_X - 1.2), 0.08, startZ]}
    >
      {showDetailedAvatar
        ? <CustomerAvatarBoundary modelUrl={modelUrl} height={height} fallbackColor={fallbackColor} />
        : <CustomerAvatarFallback height={height} color={fallbackColor} />}
    </group>
  );
};

export const CustomerNavigation: React.FC = () => (
  <>
    <CustomerAgent modelUrl={MODELOS_3D.npcHombre} startZ={-48} delay={0.5} />
    <CustomerAgent modelUrl={MODELOS_3D.npcMujer} startZ={0} delay={2} />
    <CustomerAgent modelUrl={MODELOS_3D.npcNino} startZ={48} delay={3.5} height={1.15} />
  </>
);
