// src/presentation/scenes/SupermarketScene.tsx
import React, { Suspense, useEffect, useState, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Text } from '@react-three/drei';
import { SupermarketEnvironment } from '../components/SupermarketEnvironment';
import { FirstPersonController } from '../components/FirstPersonController';
import { Crosshair } from '../components/Crosshair';
import { HeldPhone3D } from '../components/HeldPhone3D';
import { DayNightCycle } from '../components/DayNightCycle';
import { StreetLights } from '../components/StreetLights';
import { DeliveryBoxes } from '../components/DeliveryBox';
import { FurnitureSystem } from '../components/FurnitureSystem';
import { CustomerServicePoint } from '../components/CustomerServicePoint';
import PhoneUI from '../components/PhoneUI';

import { XR, XROrigin, createXRStore } from '@react-three/xr';
import { useSimulationStore } from '../../application/store/useSimulationStore';
import { usePhoneStore } from '../../application/store/usePhoneStore';
import { advanceToNextDay, useGameTime } from '../hooks/useGameTime';

// Se crea UNA sola vez, fuera del componente, no en cada render
const xrStore = createXRStore({
  customSessionInit: {
    requiredFeatures: ['local-floor'],
    optionalFeatures: ['bounded-floor'],
  },
});

const XRSessionObserver: React.FC<{
  onChange: (presenting: boolean) => void;
  originRef: React.RefObject<THREE.Group | null>;
}> = ({ onChange, originRef }) => {
  const { gl } = useThree();

  useEffect(() => {
    const handleSessionStart = () => onChange(true);
    const handleSessionEnd = () => {
      originRef.current?.position.set(0, 0, 0);
      onChange(false);
    };
    gl.xr.addEventListener('sessionstart', handleSessionStart);
    gl.xr.addEventListener('sessionend', handleSessionEnd);
    onChange(gl.xr.isPresenting);
    return () => {
      gl.xr.removeEventListener('sessionstart', handleSessionStart);
      gl.xr.removeEventListener('sessionend', handleSessionEnd);
    };
  }, [gl, onChange, originRef]);

  return null;
};

export const SupermarketScene: React.FC = () => {
  const [hitDamage, setHitDamage] = useState<number | null>(null);
  const [vrError, setVrError] = useState<string | null>(null);
  const [isVrPresenting, setIsVrPresenting] = useState(false);
  const isPhoneOpen = usePhoneStore((state) => state.isOpen);
  const hitTimeoutRef = useRef<number | null>(null);
  const xrOriginRef = useRef<THREE.Group>(null); // se mueve en VR en vez de la cámara
  const { hours, day } = useGameTime();
  const [nightDecision, setNightDecision] = useState<'pending' | 'continue' | 'sleep' | null>(null);
  const [lastNightDay, setLastNightDay] = useState(0);

  useEffect(() => {
    if (hours >= 22 && lastNightDay !== day) {
      setLastNightDay(day);
      setNightDecision('pending');
    }
  }, [hours, day, lastNightDay]);

  useEffect(() => {
    if (nightDecision === 'pending') {
      document.exitPointerLock?.();
      usePhoneStore.setState({ isOpen: false });
    }
  }, [nightDecision]);

  useEffect(() => {
    const handleNightControl = (event: KeyboardEvent) => {
      if (nightDecision !== 'pending') return;
      if (event.key === 'Enter' || event.code === 'KeyA') handleSleep();
      if (event.key === 'Escape' || event.code === 'KeyB') handleContinue();
    };

    window.addEventListener('keydown', handleNightControl);
    return () => window.removeEventListener('keydown', handleNightControl);
  }, [nightDecision]);

  useEffect(() => {
    if (nightDecision !== 'continue' || hours < 22) return;
    const timer = window.setInterval(() => {
      const state = useSimulationStore.getState();
      useSimulationStore.setState({
        playerState: { ...state.playerState, health: Math.max(0, state.playerState.health - 1) },
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [nightDecision, hours]);

  const handleSleep = () => {
    const state = useSimulationStore.getState();
    const salesPercent = Math.min(100, state.totalSalesCount * 5);
    const attentionPercent = 100;
    const actionPercent = state.playerState.health > 0 ? 100 : 30;
    const average = (salesPercent + attentionPercent + actionPercent) / 3;
    const nextLevel = average >= 60 ? state.playerState.level + 1 : state.playerState.level;

    useSimulationStore.setState({
      playerState: { ...state.playerState, health: Math.min(100, state.playerState.health + 20), level: nextLevel },
    });
    advanceToNextDay();
    setNightDecision('sleep');
  };

  const handleContinue = () => setNightDecision('continue');

  const handleEnterVR = () => {
    setVrError(null);
    if (!navigator.xr) {
      setVrError('WebXR no está disponible. Abre el juego desde Chrome en las gafas.');
      return;
    }

    void navigator.xr.isSessionSupported('immersive-vr').then((supported) => {
      if (!supported) {
        setVrError('Chrome no detecta un visor WebXR. Conecta las Oculus por Link/Air Link o instala WebXR Emulator; la emulación de dispositivos de Chrome no crea una sesión VR.');
        return;
      }
      xrOriginRef.current?.position.set(-16, 0, 0);
      return xrStore.enterVR();
    }).catch(() => {
      setVrError('No se pudo iniciar VR. Verifica que las gafas estén conectadas y que Chrome tenga permiso WebXR.');
    });
  };

  // Control de apertura (M) y cierre (N) exclusivo por teclado
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (e.target as HTMLElement)?.tagName;
      if (nightDecision === 'pending' || activeTag === 'INPUT' || activeTag === 'TEXTAREA') return;

      const key = e.key.toLowerCase();
      if (key === 'm') {
        usePhoneStore.setState({ isOpen: true });
      } else if (key === 'n') {
        usePhoneStore.setState({ isOpen: false });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [nightDecision]);

  // Procesamiento de colisión con vehículos (solo descuenta salud)
  const handlePlayerHit = (damage: number) => {
    const state = useSimulationStore.getState() as any;
    const currentHealth = state.playerState?.health ?? 100;
    const newHealth = Math.max(0, currentHealth - damage);

    useSimulationStore.setState({
      playerState: {
        ...state.playerState,
        health: newHealth,
      },
    } as any);

    setHitDamage(damage);

    if (hitTimeoutRef.current) window.clearTimeout(hitTimeoutRef.current);
    hitTimeoutRef.current = window.setTimeout(() => setHitDamage(null), 1000);
  };

  return (
    <div style={{ width: '100vw', height: '100vh', position: 'relative', overflow: 'hidden' }}>
      {/* Botón para entrar en modo VR con las Oculus — solo aparece si el navegador detecta un headset */}
      <button
        onClick={handleEnterVR}
        style={{
          position: 'absolute',
          top: 16,
          right: 16,
          zIndex: 1000,
          background: '#059669',
          color: '#fff',
          border: 'none',
          padding: '10px 16px',
          borderRadius: '8px',
          fontFamily: 'sans-serif',
          fontWeight: 'bold',
          cursor: 'pointer',
        }}
      >
        🥽 ENTRAR EN VR
      </button>

      {vrError && (
        <div style={{ position: 'absolute', top: 64, right: 16, zIndex: 1000, maxWidth: 320, padding: '10px 12px', borderRadius: 8, background: '#7f1d1d', color: '#fff', fontFamily: 'sans-serif', fontSize: 12 }}>
          {vrError}
        </div>
      )}

      <Canvas
        dpr={[1, 1.5]}
        gl={{
          powerPreference: 'high-performance',
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: false,
        }}
        camera={{ position: [-16, 1.6, 0], fov: 75 }}
        onCreated={({ gl }) => {
          gl.xr.setFoveation(0.5);
          gl.domElement.addEventListener('webglcontextlost', (event) => {
            event.preventDefault();
          });
          gl.domElement.addEventListener('webglcontextrestored', () => {
            gl.renderLists.dispose();
          });
        }}
      >
        <XR store={xrStore}>
          <XRSessionObserver onChange={setIsVrPresenting} originRef={xrOriginRef} />
          <DayNightCycle />
          <StreetLights />
          <SupermarketEnvironment onPlayerHit={handlePlayerHit} xrOriginRef={xrOriginRef} />
          <XROrigin ref={xrOriginRef} />
          <FirstPersonController
            xrOriginRef={xrOriginRef}
            isMovementPaused={nightDecision === 'pending'}
          />
          <HeldPhone3D />
          <CustomerServicePoint />
          <Suspense fallback={null}>
            <DeliveryBoxes />
          </Suspense>
          <FurnitureSystem />
          <XRNightDecision
            visible={nightDecision === 'pending'}
            onSleep={handleSleep}
            onContinue={handleContinue}
          />
        </XR>
      </Canvas>

      {isPhoneOpen && !isVrPresenting && <PhoneUI />}

      {nightDecision !== 'pending' && <Crosshair />}

      {/* Notificación de daño visual temporal */}
      {hitDamage !== null && (
        <div
          style={{
            position: 'absolute',
            top: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            background: 'rgba(239, 68, 68, 0.9)',
            color: '#ffffff',
            padding: '8px 16px',
            borderRadius: '8px',
            fontFamily: 'sans-serif',
            fontWeight: 'bold',
            pointerEvents: 'none',
            zIndex: 1000,
          }}
        >
          ¡CUIDADO! -{hitDamage} PV
        </div>
      )}
    </div>
  );
};

const XRNightDecision: React.FC<{
  visible: boolean;
  onSleep: () => void;
  onContinue: () => void;
}> = ({ visible, onSleep, onContinue }) => {
  const { camera } = useThree();
  const panelRef = useRef<THREE.Group>(null);
  const direction = useRef(new THREE.Vector3());
  const targetPosition = useRef(new THREE.Vector3());
  const targetQuaternion = useRef(new THREE.Quaternion());
  const parentQuaternion = useRef(new THREE.Quaternion());
  const actionHandled = useRef(false);

  useEffect(() => {
    actionHandled.current = false;
  }, [visible]);

  const selectAction = (
    event: { stopPropagation: () => void },
    action: () => void,
  ) => {
    event.stopPropagation();
    if (actionHandled.current) return;
    actionHandled.current = true;
    action();
  };

  useFrame(() => {
    const panel = panelRef.current;
    if (!panel) return;

    camera.getWorldDirection(direction.current);
    camera.getWorldPosition(targetPosition.current);
    targetPosition.current.addScaledVector(direction.current, 1.4);
    panel.parent?.worldToLocal(targetPosition.current);
    panel.position.lerp(targetPosition.current, 0.22);

    camera.getWorldQuaternion(targetQuaternion.current);
    panel.parent?.getWorldQuaternion(parentQuaternion.current);
    targetQuaternion.current.premultiply(parentQuaternion.current.invert());
    panel.quaternion.slerp(targetQuaternion.current, 0.22);
  });

  if (!visible) return null;

  return (
    <group
      ref={panelRef}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = 'auto'; }}
    >
      <mesh position={[0, 0, -0.035]} renderOrder={1000}>
        <boxGeometry args={[1.65, 1.02, 0.07]} />
        <meshBasicMaterial color="#183b38" depthTest={false} depthWrite />
      </mesh>
      <Text position={[0, 0.34, 0.015]} fontSize={0.09} anchorX="center" anchorY="middle" renderOrder={1001}>
        Son las 10:00 PM
        <meshBasicMaterial color="#f2d18a" depthTest={false} depthWrite={false} />
      </Text>
      <Text position={[0, 0.07, 0.015]} fontSize={0.048} maxWidth={1.45} lineHeight={1.2} textAlign="center" anchorX="center" anchorY="middle" renderOrder={1001}>
        Dormir recupera salud y comienza un nuevo día. Si sigues jugando, perderás 1 punto de salud por segundo.
        <meshBasicMaterial color="#fff8e7" depthTest={false} depthWrite={false} />
      </Text>
      <group
        position={[-0.39, -0.34, 0.08]}
        onPointerDown={(event) => selectAction(event, onSleep)}
        onClick={(event) => selectAction(event, onSleep)}
      >
        <mesh
          onPointerDown={(event) => selectAction(event, onSleep)}
          onClick={(event) => selectAction(event, onSleep)}
        >
          <boxGeometry args={[0.7, 0.2, 0.08]} />
          <meshBasicMaterial color="#26a269" depthTest={false} depthWrite />
        </mesh>
        <Text position={[0, 0, 0.045]} fontSize={0.066} anchorX="center" anchorY="middle" renderOrder={1002}>
          Dormir
          <meshBasicMaterial color="#fff" depthTest={false} depthWrite={false} />
        </Text>
      </group>
      <group
        position={[0.39, -0.34, 0.08]}
        onPointerDown={(event) => selectAction(event, onContinue)}
        onClick={(event) => selectAction(event, onContinue)}
      >
        <mesh
          onPointerDown={(event) => selectAction(event, onContinue)}
          onClick={(event) => selectAction(event, onContinue)}
        >
          <boxGeometry args={[0.7, 0.2, 0.08]} />
          <meshBasicMaterial color="#52706b" depthTest={false} depthWrite />
        </mesh>
        <Text position={[0, 0, 0.045]} fontSize={0.054} anchorX="center" anchorY="middle" renderOrder={1002}>
          Seguir jugando
          <meshBasicMaterial color="#fff" depthTest={false} depthWrite={false} />
        </Text>
      </group>
    </group>
  );
};