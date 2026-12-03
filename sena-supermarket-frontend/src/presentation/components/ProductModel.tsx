import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { getProductModelUrl } from '../../application/data/productModels';
import { useGLTFModel } from '../utils/gltfLoader';
import { registerObjectMeshColliders, removeObjectMeshColliders } from '../utils/colliders';

export const ProductModel: React.FC<{
  productId: string;
  height: number;
  maxFootprint?: number;
  collidable?: boolean;
}> = ({
  productId,
  height,
  maxFootprint,
  collidable = true,
}) => {
  const modelUrl = getProductModelUrl(productId);
  if (!modelUrl) return null;
  if (productId === 'prod_uvas_maduras' || productId === 'prod_uvas_verdes') {
    return (
      <GrapeClusterModel
        height={height}
        maxFootprint={maxFootprint}
        collidable={collidable}
        ripe={productId === 'prod_uvas_maduras'}
      />
    );
  }
  if (
    productId.startsWith('prod_granada') ||
    productId.startsWith('prod_mandarina') ||
    productId.startsWith('prod_mango') ||
    productId.startsWith('prod_naranja') ||
    productId.startsWith('prod_platano')
  ) {
    return <ColoredFruitModel productId={productId} height={height} maxFootprint={maxFootprint} collidable={collidable} />;
  }
  return (
    <LoadedProductModel
      modelUrl={modelUrl}
      height={height}
      maxFootprint={maxFootprint}
      collidable={collidable}
    />
  );
};

const GrapeClusterModel: React.FC<{
  height: number;
  maxFootprint?: number;
  collidable: boolean;
  ripe: boolean;
}> = ({ height, maxFootprint, collidable, ripe }) => {
  const modelRootRef = useRef<THREE.Group>(null);
  const grapeColor = ripe ? '#5b1f9d' : '#78a12b';
  const highlightColor = ripe ? '#8d62c6' : '#a9c96d';

  useEffect(() => {
    if (!collidable || !modelRootRef.current) return;
    const colliders = registerObjectMeshColliders(modelRootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [collidable]);

  const size = Math.max(height, maxFootprint ?? 0);
  const berryRows = [
    { y: 0.08, z: 0, xs: [-0.035, 0.035] },
    { y: 0.035, z: 0.012, xs: [-0.055, -0.018, 0.018, 0.055] },
    { y: -0.015, z: -0.006, xs: [-0.045, -0.008, 0.029, 0.062] },
    { y: -0.065, z: 0.008, xs: [-0.025, 0.012, 0.048] },
    { y: -0.108, z: -0.002, xs: [-0.008, 0.028] },
  ];

  return (
    <group ref={modelRootRef} scale={size / height} position={[0, height * 0.5, 0]}>
      <mesh position={[0, height * 0.52, 0]} rotation={[0.12, 0, 0]}>
        <cylinderGeometry args={[0.006, 0.009, height * 0.42, 8]} />
        <meshStandardMaterial color="#5f421f" roughness={0.8} />
      </mesh>
      {berryRows.flatMap((row, rowIndex) =>
        row.xs.map((x, berryIndex) => (
          <mesh
            key={`${rowIndex}-${berryIndex}`}
            position={[x, row.y, row.z + ((berryIndex + rowIndex) % 2) * 0.012]}
            scale={[1, 1.08, 1]}
            castShadow
          >
            <sphereGeometry args={[height * 0.115, 14, 10]} />
            <meshStandardMaterial
              color={(berryIndex + rowIndex) % 3 === 0 ? highlightColor : grapeColor}
              roughness={0.42}
              metalness={0.05}
            />
          </mesh>
        ))
      )}
      <mesh position={[0.018, height * 0.34, -0.005]} rotation={[0, 0, -0.55]} scale={[1.25, 0.65, 0.18]}>
        <sphereGeometry args={[height * 0.12, 12, 8]} />
        <meshStandardMaterial color="#4f7b32" roughness={0.72} />
      </mesh>
    </group>
  );
};

const ColoredFruitModel: React.FC<{
  productId: string;
  height: number;
  maxFootprint?: number;
  collidable: boolean;
}> = ({ productId, height, maxFootprint, collidable }) => {
  const modelRootRef = useRef<THREE.Group>(null);
  const isRipe = !productId.includes('verde');
  const isBanana = productId.startsWith('prod_platano');
  const isMango = productId.startsWith('prod_mango');
  const isCitrus = productId.startsWith('prod_mandarina') || productId.startsWith('prod_naranja');
  const color = isBanana
    ? (isRipe ? '#f4c542' : '#7fa73a')
    : isMango
      ? (isRipe ? '#ef9a38' : '#72a63b')
      : isCitrus
        ? (isRipe ? '#f28c28' : '#78a82f')
        : (isRipe ? '#b83232' : '#c7a83b');

  useEffect(() => {
    if (!collidable || !modelRootRef.current) return;
    const colliders = registerObjectMeshColliders(modelRootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [collidable]);

  const footprint = maxFootprint ?? height;

  if (isBanana) {
    return (
      <group ref={modelRootRef} scale={Math.min(height / 0.12, footprint / 0.18)}>
        {[-0.045, 0, 0.045].map((x, index) => (
          <mesh key={x} position={[x, 0, index * 0.008]} rotation={[0, 0, (index - 1) * -0.16]} scale={[1, 0.42, 0.58]}>
            <sphereGeometry args={[0.095, 16, 10]} />
            <meshStandardMaterial color={color} roughness={0.58} />
          </mesh>
        ))}
        <mesh position={[0.052, -0.015, 0]} rotation={[0, 0, -0.35]}>
          <cylinderGeometry args={[0.008, 0.012, 0.035, 8]} />
          <meshStandardMaterial color="#4f3921" roughness={0.8} />
        </mesh>
      </group>
    );
  }

  return (
    <group ref={modelRootRef}>
      <mesh scale={[footprint / 0.09, height / 0.09, footprint / 0.09]} castShadow>
        <sphereGeometry args={[0.09, isCitrus ? 18 : 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.46} />
      </mesh>
      {isCitrus && (
        <mesh position={[0, height * 0.54, 0]}>
          <cylinderGeometry args={[0.004, 0.006, height * 0.12, 8]} />
          <meshStandardMaterial color="#4f7b32" roughness={0.8} />
        </mesh>
      )}
    </group>
  );
};

const LoadedProductModel: React.FC<{
  modelUrl: string;
  height: number;
  maxFootprint?: number;
  collidable: boolean;
}> = ({
  modelUrl,
  height,
  maxFootprint,
  collidable,
}) => {
  const { scene } = useGLTFModel(modelUrl);
  const model = useMemo(() => scene.clone(true), [scene]);
  const modelRootRef = useRef<THREE.Group>(null);
  const transform = useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const heightScale = size.y > 0.001 ? height / size.y : 1;
    const horizontalSize = Math.max(size.x, size.z);
    const footprintScale = maxFootprint && horizontalSize > 0.001
      ? maxFootprint / horizontalSize
      : Infinity;
    const scale = Math.min(heightScale, footprintScale);
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(-center.x * scale, -bounds.min.y * scale, -center.z * scale),
    };
  }, [height, maxFootprint, model]);

  useEffect(() => {
    if (!collidable || !modelRootRef.current) return;
    const colliders = registerObjectMeshColliders(modelRootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [collidable, model, transform]);

  return (
    <group ref={modelRootRef} scale={transform.scale} position={transform.offset}>
      <primitive object={model} />
    </group>
  );
};

