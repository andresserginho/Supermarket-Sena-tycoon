// src/presentation/components/DeliveryBox.tsx
import React, { useMemo, useRef, useEffect, useState } from 'react';
import {
  useSimulationStore,
  type LooseProduct as LooseProductState,
} from '../../application/store/useSimulationStore';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getHighestMeshSurfaceY, registerObjectMeshColliders, removeObjectMeshColliders } from '../utils/colliders';
import { ProductModel } from './ProductModel';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { getProductMetaverseSize } from '../../application/data/productModels';
import { useGLTFModel } from '../utils/gltfLoader';
import {
  getSupermarketFloorSurfaceY,
  hasRegisteredSupermarketFloor,
} from '../../application/data/supermarketBounds';

export interface DeliveryItem {
  productId: string;
  productName?: string;
  quantity: number;
}

export interface DeliveryBoxType {
  id: string;
  items: DeliveryItem[];
  position: [number, number, number];
  deliveryTimeGameHours?: number;
  isOpened?: boolean;
}

interface DeliveryBoxItemProps {
  box: DeliveryBoxType;
  onPickUpBox: (box: DeliveryBoxType) => void;
  onPickUpProduct: (productId: string) => void;
  isHandFull: boolean;
}

const MAX_PICKUP_DISTANCE = 3;

const DeliveryProductFallback = () => (
  <mesh position={[0, 0.09, 0]} castShadow>
    <boxGeometry args={[0.1, 0.18, 0.1]} />
    <meshStandardMaterial color="#c69b5a" roughness={0.85} />
  </mesh>
);

class DeliveryProductErrorBoundary extends React.Component<
  { productId: string; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.error(`No se pudo cargar el modelo del producto ${this.props.productId}.`, error);
  }

  render() {
    return this.state.hasError ? <DeliveryProductFallback /> : this.props.children;
  }
}

function isWithinPickupDistance(camera: THREE.Camera, point: THREE.Vector3 | undefined, object: THREE.Object3D | null) {
  if (!object) return false;
  const objectPosition = new THREE.Vector3();
  const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
  object.getWorldPosition(objectPosition);
  return cameraPosition.distanceTo(objectPosition) <= MAX_PICKUP_DISTANCE ||
    (point ? cameraPosition.distanceTo(point) <= MAX_PICKUP_DISTANCE : false);
}

export const DeliveryBoxItem: React.FC<DeliveryBoxItemProps> = ({ box, onPickUpBox, onPickUpProduct, isHandFull }) => {
  const { camera } = useThree();
  const store = useSimulationStore() as any;
  const removeDeliveryBox = store.removeDeliveryBox;
  const updateDeliveryBoxItems = store.updateDeliveryBoxItems;

  const [isOpened, setIsOpened] = useState(Boolean(box.isOpened));
  const [localItems, setLocalItems] = useState<DeliveryItem[]>(box.items);

  const groupRef = useRef<THREE.Group>(null);
  const velocityY = useRef(0);
  const isGrounded = useRef(false);
  const floorCheckTimer = useRef(0);

  const boxWidth = 0.46;
  const boxHeight = 0.32;
  const boxDepth = 0.46;

  // Actualiza los ítems locales cuando la caja cambie en el store
  useEffect(() => {
    setLocalItems(box.items || []);
  }, [box.items]);

  useEffect(() => {
    setIsOpened(Boolean(box.isOpened));
  }, [box.id, box.isOpened]);

  // Si la posición de la caja cambia (por ejemplo, al soltarla), reactiva la gravedad
  useEffect(() => {
    if (groupRef.current) {
      groupRef.current.position.set(...box.position);
      isGrounded.current = false;
      velocityY.current = 0;
      floorCheckTimer.current = 0;
    }
  }, [box.position]);

  useFrame((_, delta) => {
    if (!groupRef.current) return;

    const x = groupRef.current.position.x;
    const y = groupRef.current.position.y;
    const z = groupRef.current.position.z;
    groupRef.current.updateWorldMatrix(true, true);
    if (isGrounded.current) floorCheckTimer.current += delta;
    const shouldCheckFloor = !isGrounded.current || floorCheckTimer.current >= 1;
    const floorSurfaceY = shouldCheckFloor && hasRegisteredSupermarketFloor()
      ? getSupermarketFloorSurfaceY(x, z)
      : null;
    if (floorCheckTimer.current >= 1) floorCheckTimer.current = 0;

    // Lógica de Apilamiento Automático: Cierra la caja inferior si detecta un peso/caja encima
    if (isOpened) {
      const objectAbove = getHighestMeshSurfaceY(
        x,
        z,
        y + boxHeight + 0.3,
        y + boxHeight - 0.04,
        groupRef.current,
      );
      if (objectAbove !== null) {
        setIsOpened(false);
      }
    }

    if (floorSurfaceY !== null && y < floorSurfaceY + 0.001) {
      groupRef.current.position.y = floorSurfaceY + 0.001;
      velocityY.current = 0;
      isGrounded.current = true;
      floorCheckTimer.current = 0;
      return;
    }

    // Gravedad dinámica con soporte para andenes y superficies elevadas
    if (isGrounded.current) return;

    velocityY.current -= 18 * delta;
    let newY = y + velocityY.current * delta;
    const surfaceSamples: Array<[number, number]> = [
      [x, z],
      [x - boxWidth / 2, z - boxDepth / 2],
      [x + boxWidth / 2, z - boxDepth / 2],
      [x - boxWidth / 2, z + boxDepth / 2],
      [x + boxWidth / 2, z + boxDepth / 2],
    ];
    const crossedSurfaces = velocityY.current <= 0
      ? surfaceSamples
          .map(([sampleX, sampleZ]) =>
            getHighestMeshSurfaceY(
              sampleX,
              sampleZ,
              y + 0.03,
              newY - 0.03,
              groupRef.current,
            ),
          )
          .filter((surfaceY): surfaceY is number =>
            surfaceY !== null && y >= surfaceY && newY <= surfaceY,
          )
      : [];
    if (floorSurfaceY !== null && y >= floorSurfaceY && newY <= floorSurfaceY) {
      crossedSurfaces.push(floorSurfaceY);
    }
    const highestSurfaceY = crossedSurfaces.length > 0 ? Math.max(...crossedSurfaces) : null;

    if (highestSurfaceY !== null) {
      newY = highestSurfaceY + 0.001;
      velocityY.current = 0;
      isGrounded.current = true;
      floorCheckTimer.current = 0;
    }

    groupRef.current.position.y = newY;
  });

  const handleModelPointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const clickedFlap = event.object.userData.deliveryBoxFlap === true;
    const worldNormal = event.face?.normal
      .clone()
      .transformDirection(event.object.matrixWorld);
    if (isOpened) {
      if (clickedFlap) setIsOpened(false);
      else if (!worldNormal || Math.abs(worldNormal.y) <= 0.6) handleSidePickUp(event);
      return;
    }

    if (worldNormal && worldNormal.y > 0.6) {
      setIsOpened(true);
      return;
    }
    handleSidePickUp(event);
  };

  const handleTopPointerDown = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    setIsOpened(true);
  };

  // Evento exclusivo para las paredes laterales (Agarrar caja)
  const handleSidePickUp = (e: any) => {
    e.stopPropagation();
    if (isHandFull) return;
    if (!isWithinPickupDistance(camera, e.point, groupRef.current)) return;

    const currentPos: [number, number, number] = groupRef.current
      ? [groupRef.current.position.x, groupRef.current.position.y, groupRef.current.position.z]
      : box.position;

    onPickUpBox({ ...box, items: localItems, position: currentPos, isOpened });
  };

  // Evento exclusivo para tomar productos de dentro de la caja
  const handleProductClick = (e: any, productId: string) => {
    e.stopPropagation();
    if (isHandFull) return;
    if (!isWithinPickupDistance(camera, e.point, groupRef.current)) return;

    const newItems = localItems.map((item) => {
      if (item.productId === productId && item.quantity > 0) {
        return { ...item, quantity: item.quantity - 1 };
      }
      return item;
    });

    const totalRemaining = newItems.reduce((acc, item) => acc + Math.max(0, item.quantity), 0);

    setLocalItems(newItems);
    updateDeliveryBoxItems(box.id, newItems);
    onPickUpProduct(productId);

    // Condición estricta de eliminación: ÚNICAMENTE si no quedan productos
    if (totalRemaining === 0 && typeof removeDeliveryBox === 'function') {
      removeDeliveryBox(box.id);
    }
  };

  return (
    <group
      ref={groupRef}
      position={box.position}
      onPointerDown={handleModelPointerDown}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <OfficialCarton isOpened={isOpened} />
      {!isOpened && (
        <mesh
          position={[0, boxHeight + 0.006, 0]}
          onPointerDown={handleTopPointerDown}
          onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
          onPointerOut={() => { document.body.style.cursor = 'auto'; }}
        >
          <boxGeometry args={[boxWidth * 0.82, 0.01, boxDepth * 0.82]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      )}

      {/* Productos interactivos contenidos en el interior */}
      {isOpened && (
        <group>
          {localItems.flatMap((item) =>
            Array.from({ length: Math.max(0, item.quantity) }, () => item),
          ).slice(0, 9).map((item, index) => (
            <group
              key={`${item.productId}-${index}`}
              position={[-0.11 + (index % 3) * 0.11, 0.006, -0.11 + Math.floor(index / 3) * 0.11]}
              onPointerDown={(event) => handleProductClick(event, item.productId)}
              onPointerOver={(event) => { event.stopPropagation(); document.body.style.cursor = 'pointer'; }}
              onPointerOut={() => { document.body.style.cursor = 'auto'; }}
            >
              <React.Suspense fallback={<DeliveryProductFallback />}>
                <DeliveryProductErrorBoundary productId={item.productId}>
                  <ProductModel
                    productId={item.productId}
                    height={getProductMetaverseSize(item.productId).height}
                    maxFootprint={Math.min(0.105, getProductMetaverseSize(item.productId).maxFootprint)}
                  />
                </DeliveryProductErrorBoundary>
              </React.Suspense>
            </group>
          ))}
        </group>
      )}
    </group>
  );
};
const OfficialCarton: React.FC<{ collidable?: boolean; isOpened?: boolean }> = ({
  collidable = true,
  isOpened = false,
}) => {
  const { scene } = useGLTFModel(MODELOS_3D.caja35);
  const model = useMemo(() => scene.clone(true), [scene]);
  const modelRootRef = useRef<THREE.Group>(null);
  const lidsInitialized = useRef(false);
  const { lidPivots, closedHeight } = useMemo(() => {
    model.updateMatrixWorld(true);
    const modelBounds = new THREE.Box3().setFromObject(model);
    const modelSize = modelBounds.getSize(new THREE.Vector3());
    const modelInverse = model.matrixWorld.clone().invert();
    const candidates: Array<{ mesh: THREE.Mesh; bounds: THREE.Box3 }> = [];
    model.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      materials.forEach((material) => {
        material.side = THREE.DoubleSide;
        material.needsUpdate = true;
      });
      const bounds = new THREE.Box3().setFromObject(mesh).applyMatrix4(modelInverse);
      const size = bounds.getSize(new THREE.Vector3());
      if (
        bounds.max.y >= modelBounds.max.y - modelSize.y * 0.35 &&
        size.y < modelSize.y * 0.45
        && size.x * size.z >= modelSize.x * modelSize.z * 0.04
      ) {
        mesh.userData.deliveryBoxFlap = true;
        candidates.push({ mesh, bounds });
      }
    });

    const lidMeshes = new Set(candidates.map(({ mesh }) => mesh));
    const bodyBounds = new THREE.Box3();
    model.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && !lidMeshes.has(child as THREE.Mesh)) {
        bodyBounds.expandByObject(child);
      }
    });
    const lidPivots = candidates.map(({ mesh, bounds }) => {
      const center = bounds.getCenter(new THREE.Vector3());
      const size = bounds.getSize(new THREE.Vector3());
      const isWideFrontFlap = size.z > size.x;
      const side = isWideFrontFlap ? center.z : center.x;
      const pivot = new THREE.Group();
      pivot.position.set(
        isWideFrontFlap ? center.x : (side > 0 ? bounds.min.x : bounds.max.x),
        bounds.min.y,
        isWideFrontFlap ? (side > 0 ? bounds.min.z : bounds.max.z) : center.z,
      );
      model.add(pivot);
      pivot.updateMatrixWorld(true);
      pivot.attach(mesh);
      pivot.userData.rotationAxis = isWideFrontFlap ? 'x' : 'z';
      pivot.userData.closedRotation = isWideFrontFlap
        ? (side > 0 ? -Math.PI / 2 : Math.PI / 2)
        : (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      return pivot;
    });
    return {
      lidPivots,
      closedHeight: bodyBounds.isEmpty() ? modelSize.y : bodyBounds.max.y - modelBounds.min.y,
    };
  }, [model]);
  const transform = useMemo(() => {
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = new THREE.Vector3(
      size.x > 0.001 ? 0.46 / size.x : 1,
      closedHeight > 0.001 ? 0.32 / closedHeight : 1,
      size.z > 0.001 ? 0.46 / size.z : 1,
    );
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(-center.x * scale.x, -bounds.min.y * scale.y, -center.z * scale.z),
    };
  }, [closedHeight, model]);

  useEffect(() => {
    if (!collidable || !modelRootRef.current) return;
    const colliders = registerObjectMeshColliders(modelRootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [collidable, model, transform]);

  useFrame((_, delta) => {
    for (const pivot of lidPivots) {
      const axis = pivot.userData.rotationAxis as 'x' | 'z';
      const target = isOpened ? pivot.userData.closedRotation as number : 0;
      if (!lidsInitialized.current) {
        pivot.rotation[axis] = target;
      } else {
        pivot.rotation[axis] = THREE.MathUtils.damp(pivot.rotation[axis], target, 8, delta);
      }
    }
    lidsInitialized.current = true;
  });

  return (
    <group ref={modelRootRef} scale={transform.scale} position={transform.offset}>
      <primitive object={model} />
    </group>
  );
};

const LooseProduct: React.FC<{ item: LooseProductState }> = ({ item }) => {
  const pickUpLooseProduct = useSimulationStore((state) => state.pickUpLooseProduct);
  const { camera } = useThree();
  const meshRef = useRef<THREE.Group>(null);
  const velocityY = useRef(0);
  const isGrounded = useRef(false);
  const productSize = getProductMetaverseSize(item.productId);

  useEffect(() => {
    if (meshRef.current) meshRef.current.position.set(...item.position);
    isGrounded.current = item.supportY !== undefined;
    velocityY.current = 0;
  }, [item.id]);

  useFrame((_, delta) => {
    if (!meshRef.current || isGrounded.current) return;

    const x = meshRef.current.position.x;
    const y = meshRef.current.position.y;
    const z = meshRef.current.position.z;
    velocityY.current -= 18 * delta;
    const nextY = y + velocityY.current * delta;
    const halfHeight = productSize.height / 2;
    const surfaceY = getHighestMeshSurfaceY(
      x,
      z,
      y - halfHeight - 0.02,
      nextY - halfHeight - 0.02,
      meshRef.current,
    );
    const landingY = item.supportY ?? (surfaceY === null ? null : surfaceY + halfHeight);
    if (landingY !== null && nextY <= landingY && y >= landingY) {
      meshRef.current.position.y = landingY;
      velocityY.current = 0;
      isGrounded.current = true;
    } else {
      meshRef.current.position.y = nextY;
    }
  });

  return (
    <group
      ref={meshRef}
      position={item.position}
      rotation={[0, item.shelfSlot?.rotationY ?? 0, 0]}
      onPointerDown={(event) => {
        event.stopPropagation();
        if (!event.point || camera.getWorldPosition(new THREE.Vector3()).distanceTo(event.point) > MAX_PICKUP_DISTANCE) return;
        pickUpLooseProduct(item);
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <group position={[0, -productSize.height / 2, 0]}>
        <ProductModel
          productId={item.productId}
          height={productSize.height}
          maxFootprint={productSize.maxFootprint}
        />
      </group>
    </group>
  );
};
const HeldDeliveryItem: React.FC<{ box: DeliveryBoxType | null; product: { productId: string } | null }> = ({ box, product }) => {
  const { camera } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const productSize = product ? getProductMetaverseSize(product.productId) : null;

  useFrame(() => {
    if (!groupRef.current || (!box && !product)) return;

    // Mantiene el objeto centrado delante de la cámara, no a un lado.
    const heldOffset = new THREE.Vector3(0, -0.35, -0.85);
    const targetPosition = camera.localToWorld(heldOffset);
    const parent = groupRef.current.parent;
    if (parent) parent.worldToLocal(targetPosition);
    groupRef.current.position.copy(targetPosition);

    const cameraDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    cameraDirection.y = 0;
    if (cameraDirection.lengthSq() > 0.001) {
      cameraDirection.normalize();
      groupRef.current.rotation.y = Math.atan2(cameraDirection.x, cameraDirection.z) + Math.PI;
    }
  });

  if (!box && !product) return null;

  return (
    <group ref={groupRef} renderOrder={10}>
      {box ? (
        <>
          <OfficialCarton collidable={false} isOpened={Boolean(box.isOpened)} />
          {box.isOpened && (
            <group>
              {box.items.flatMap((item) =>
                Array.from({ length: Math.max(0, item.quantity) }, () => item),
              ).slice(0, 9).map((item, index) => (
                <group
                  key={`${item.productId}-${index}`}
                  position={[-0.11 + (index % 3) * 0.11, 0.006, -0.11 + Math.floor(index / 3) * 0.11]}
                >
                  <React.Suspense fallback={<DeliveryProductFallback />}>
                    <DeliveryProductErrorBoundary productId={item.productId}>
                      <ProductModel
                        productId={item.productId}
                        height={getProductMetaverseSize(item.productId).height}
                        maxFootprint={Math.min(0.105, getProductMetaverseSize(item.productId).maxFootprint)}
                        collidable={false}
                      />
                    </DeliveryProductErrorBoundary>
                  </React.Suspense>
                </group>
              ))}
            </group>
          )}
        </>
      ) : (
        product && productSize && (
          <group position={[0, -productSize.height / 2, 0]}>
            <ProductModel
              productId={product.productId}
              height={productSize.height}
              maxFootprint={productSize.maxFootprint}
              collidable={false}
            />
          </group>
        )
      )}
    </group>
  );
};

export const DeliveryBoxes: React.FC = () => {
  const store = useSimulationStore() as any;
  const { camera } = useThree();

  const deliveryBoxes = store.deliveryBoxes || [];
  const looseProducts: LooseProductState[] = store.looseProducts || [];
  const pickUpBox = store.pickUpBox || (() => {});
  const pickUpProduct = store.pickUpProduct || (() => {});
  const isHandFull = store.isHandFull || false;

  const heldBox = store.heldBox || store.heldItem;
  const heldProduct = store.heldProduct;
  const dropBox = store.dropBox || store.placeHeldBox;
  const dropProduct = store.dropProduct || store.dropHeldItem;
  const pointerStartedWithHeldObject = useRef(false);

  // PC drops with G; VR drops only on the controller trigger-release event.
  useEffect(() => {
    const handlePointerDown = () => {
      pointerStartedWithHeldObject.current = Boolean(
        useSimulationStore.getState().heldBox || useSimulationStore.getState().heldProduct
      );
    };
    const releaseHeldObject = (e: KeyboardEvent | PointerEvent) => {
      const keyReleased = e instanceof KeyboardEvent && (e.code === 'KeyG' || e.key.toLowerCase() === 'g');
      const pointerReleased = e instanceof PointerEvent && e.button === 0 && pointerStartedWithHeldObject.current;
      if (keyReleased || pointerReleased) {
        if ((heldBox || heldProduct) && (typeof dropBox === 'function' || typeof dropProduct === 'function')) {
          const dir = new THREE.Vector3();
          camera.getWorldDirection(dir);
          dir.y = 0;
          dir.normalize();
          const cameraPosition = camera.getWorldPosition(new THREE.Vector3());

          const dropPos: [number, number, number] = [
            cameraPosition.x + dir.x * 1.1,
            Math.max(0.08, cameraPosition.y - 0.9),
            cameraPosition.z + dir.z * 1.1,
          ];

          if (heldBox && typeof dropBox === 'function') dropBox(dropPos);
          if (heldProduct && typeof dropProduct === 'function') dropProduct(dropPos);
        }
      }
      if (pointerReleased) pointerStartedWithHeldObject.current = false;
    };
    const releaseHeldObjectFromVR = () => {
      const state = useSimulationStore.getState() as any;
      const currentHeldBox = state.heldBox || state.heldItem;
      const currentHeldProduct = state.heldProduct;
      const currentDropBox = state.dropBox || state.placeHeldBox;
      const currentDropProduct = state.dropProduct || state.dropHeldItem;
      if (!currentHeldBox && !currentHeldProduct) return;

      const direction = new THREE.Vector3();
      camera.getWorldDirection(direction);
      direction.y = 0;
      direction.normalize();
      const cameraPosition = camera.getWorldPosition(new THREE.Vector3());
      const dropPosition: [number, number, number] = [
        cameraPosition.x + direction.x * 1.1,
        Math.max(0.08, cameraPosition.y - 0.9),
        cameraPosition.z + direction.z * 1.1,
      ];

      if (currentHeldBox && typeof currentDropBox === 'function') currentDropBox(dropPosition);
      if (currentHeldProduct && typeof currentDropProduct === 'function') currentDropProduct(dropPosition);
    };
    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keyup', releaseHeldObject);
    window.addEventListener('pointerup', releaseHeldObject);
    window.addEventListener('vr-trigger-release', releaseHeldObjectFromVR);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keyup', releaseHeldObject);
      window.removeEventListener('pointerup', releaseHeldObject);
      window.removeEventListener('vr-trigger-release', releaseHeldObjectFromVR);
    };
  }, [heldBox, heldProduct, dropBox, dropProduct, camera]);

  return (
    <>
      <HeldDeliveryItem box={heldBox || null} product={heldProduct || null} />
      {looseProducts.map((item) => <LooseProduct key={item.id} item={item} />)}
      {deliveryBoxes.map((box: DeliveryBoxType) => (
        <DeliveryBoxItem
          key={box.id}
          box={box}
          onPickUpBox={pickUpBox}
          onPickUpProduct={pickUpProduct}
          isHandFull={isHandFull}
        />
      ))}
    </>
  );
};

export const DeliveryBox = DeliveryBoxItem;
