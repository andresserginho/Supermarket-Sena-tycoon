import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { registerObjectMeshColliders, removeObjectMeshColliders } from '../utils/colliders';
import { useGLTFModel } from '../utils/gltfLoader';
import { MODELOS_3D } from '../../application/data/modelosUrls';
import { SUPERMARKET_FLOOR_Y } from '../../application/data/supermarketBounds';

const ACTIVATION_DISTANCE = 4;

const HELP_TOPICS = [
  {
    question: '¿Cómo juego en PC?',
    answer: 'WASD mueve y el mouse mira. Pulsa E para interactuar, G para tomar o soltar objetos y M/N para abrir o cerrar el celular. Al colocar muebles, usa clic izquierdo; R gira y Q cancela.',
  },
  {
    question: '¿Cómo juego con Meta Touch?',
    answer: 'Joystick izquierdo: caminar. Joystick derecho: giro por pasos. Gatillo: interactuar y soltar objetos al liberarlo. X abre el celular; A confirma y B cancela.',
  },
  {
    question: '¿Cómo uso el celular e inventario?',
    answer: 'Abre el celular con M en PC o X en el mando izquierdo. Entra en Inventario para gestionar productos y muebles; acércate a los objetos y usa E o el gatillo para interactuar.',
  },
  {
    question: '¿Cuál es la dinámica del juego?',
    answer: 'Administra el supermercado: organiza estantes y productos, atiende a los clientes, revisa tus tareas en el celular y cuida la caja para avanzar de día y nivel.',
  },
  {
    question: '¿Cuál es la historia del metaverso?',
    answer: 'Eres aprendiz a cargo de un supermercado dentro de una ciudad virtual. Cada jornada pone a prueba tu atención, organización y servicio para hacer crecer el negocio.',
  },
  {
    question: '¿Dónde está la salida?',
    answer: 'La salida principal está al frente del supermercado, junto a la entrada por donde llegaste.',
  },
  {
    question: '¿Cómo me muevo en VR?',
    answer: 'Usa la palanca izquierda para caminar y la palanca derecha para girar por pasos.',
  },
];

const InformationDesk: React.FC = () => {
  const { scene } = useGLTFModel(MODELOS_3D.escritorioInformacion);
  const model = useMemo(() => scene.clone(true), [scene]);
  const rootRef = useRef<THREE.Group>(null);
  const transform = useMemo(() => {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = new THREE.Vector3(
      size.x > 0.001 ? 2.2 / size.x : 1,
      size.y > 0.001 ? 0.9 / size.y : 1,
      size.z > 0.001 ? 1.2 / size.z : 1,
    );
    const center = bounds.getCenter(new THREE.Vector3());
    return {
      scale,
      offset: new THREE.Vector3(
        -center.x * scale.x,
        -bounds.min.y * scale.y,
        -center.z * scale.z,
      ),
    };
  }, [model]);

  useEffect(() => {
    if (!rootRef.current) return;
    const colliders = registerObjectMeshColliders(rootRef.current);
    return () => removeObjectMeshColliders(colliders);
  }, [model, transform]);

  return (
    <group ref={rootRef} scale={transform.scale} position={transform.offset}>
      <primitive object={model} />
    </group>
  );
};

function speak(text: string) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'es-CO';
  utterance.rate = 0.95;
  window.speechSynthesis.speak(utterance);
}

export const CustomerServicePoint: React.FC = () => {
  const { camera } = useThree();
  const counterRef = useRef<THREE.Group>(null);
  const panelRef = useRef<THREE.Group>(null);
  const playerPosition = useRef(new THREE.Vector3());
  const panelPosition = useRef(new THREE.Vector3());
  const [isActive, setIsActive] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<number | null>(null);
  const wasActive = useRef(false);
  const dismissed = useRef(false);

  useFrame(() => {
    const counter = counterRef.current;
    if (!counter) return;

    counter.getWorldPosition(playerPosition.current);
    camera.getWorldPosition(panelPosition.current);
    const isNear = playerPosition.current.distanceTo(panelPosition.current) <= ACTIVATION_DISTANCE;

    if (isNear !== wasActive.current) {
      wasActive.current = isNear;
      dismissed.current = false;
      setIsActive(isNear);
      setSelectedTopic(null);
      if (isNear) speak('Hola, soy Sara. Estoy aquí para ayudarte.');
    }

    if (panelRef.current && isNear) {
      panelRef.current.getWorldPosition(playerPosition.current);
      const yaw = Math.atan2(
        panelPosition.current.x - playerPosition.current.x,
        panelPosition.current.z - playerPosition.current.z,
      );
      panelRef.current.rotation.y = yaw - Math.PI / 2;
    }
  });

  const chooseTopic = (index: number) => {
    setSelectedTopic(index);
    speak(HELP_TOPICS[index].answer);
  };

  return (
    <group ref={counterRef} position={[-14.2, SUPERMARKET_FLOOR_Y, 2.8]} rotation={[0, Math.PI / 2, 0]}>
      <InformationDesk />
      <mesh position={[0, 1.08, 0.23]}>
        <boxGeometry args={[1.08, 0.27, 0.035]} />
        <meshStandardMaterial color="#0f4237" />
      </mesh>
      <Text position={[0, 1.09, 0.253]} fontSize={0.105} color="#fff8e7" anchorX="center" anchorY="middle">
        INFORMACIÓN
      </Text>

      {isActive && !dismissed.current && (
        <group ref={panelRef} position={[0, 1.58, -0.98]}>
          <mesh position={[0, 0, -0.035]}>
            <boxGeometry args={[1.55, 1.28, 0.07]} />
            <meshStandardMaterial color="#123c39" roughness={0.42} />
          </mesh>
          <Text position={[0, 0.51, 0.01]} fontSize={0.105} color="#f5d28c" anchorX="center" anchorY="middle">
            {selectedTopic === null ? 'PUNTO DE INFORMACIÓN' : 'RESPUESTA'}
          </Text>

          {selectedTopic === null ? (
            HELP_TOPICS.map((topic, index) => {
              const y = 0.32 - index * 0.17;
              return (
                <group key={topic.question} position={[0, y, 0.025]} onClick={(event) => {
                  event.stopPropagation();
                  chooseTopic(index);
                }} onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = 'auto'; }}>
                  <mesh>
                    <boxGeometry args={[1.34, 0.15, 0.035]} />
                    <meshStandardMaterial color="#f2ead8" roughness={0.65} />
                  </mesh>
                  <Text position={[0, 0, 0.021]} fontSize={0.065} maxWidth={1.22} color="#153b35" anchorX="center" anchorY="middle">
                    {topic.question}
                  </Text>
                </group>
              );
            })
          ) : (
            <>
              <Text position={[0, 0.04, 0.015]} fontSize={0.09} maxWidth={1.3} lineHeight={1.25} textAlign="center" color="#fff8e7" anchorX="center" anchorY="middle">
                {HELP_TOPICS[selectedTopic].answer}
              </Text>
              <group position={[0, -0.43, 0.025]} onClick={(event) => {
                event.stopPropagation();
                setSelectedTopic(null);
              }}>
                <mesh>
                  <boxGeometry args={[1.05, 0.2, 0.035]} />
                  <meshStandardMaterial color="#e3b96e" />
                </mesh>
                <Text position={[0, 0, 0.021]} fontSize={0.08} color="#153b35" anchorX="center" anchorY="middle">
                  OTRA PREGUNTA
                </Text>
              </group>
            </>
          )}
          <group position={[0.67, 0.52, 0.025]} onClick={(event) => {
            event.stopPropagation();
            dismissed.current = true;
            setIsActive(false);
          }}>
            <mesh>
              <boxGeometry args={[0.16, 0.16, 0.04]} />
              <meshStandardMaterial color="#b45b49" />
            </mesh>
            <Text position={[0, 0, 0.025]} fontSize={0.09} color="white" anchorX="center" anchorY="middle">
              X
            </Text>
          </group>
        </group>
      )}
    </group>
  );
};