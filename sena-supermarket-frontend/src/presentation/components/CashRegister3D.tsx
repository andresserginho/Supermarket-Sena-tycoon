import React, { useEffect, useState } from 'react';
import { Text } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useSimulationStore } from '../../application/store/useSimulationStore';

const formatCOP = (amount: number) => `$${Math.round(amount).toLocaleString('es-CO')}`;

export const CashRegister3D: React.FC = () => {
  const { camera } = useThree();
  const registerRef = React.useRef<THREE.Group>(null);
  const cart = useSimulationStore((state) => state.cart);
  const total = cart.reduce((sum, product) => sum + product.price, 0);
  const [input, setInput] = useState('');
  const [tendered, setTendered] = useState(0);
  const [changeGiven, setChangeGiven] = useState(0);
  const [cardApproved, setCardApproved] = useState(false);
  const [message, setMessage] = useState('');
  const isGivingChange = tendered > 0;
  const changeDue = Math.max(0, tendered - total);

  useFrame(() => {
    if (registerRef.current) registerRef.current.lookAt(camera.position);
  });

  useEffect(() => {
    const handleCashGrab = (event: Event) => {
      if (!isGivingChange || cardApproved) return;
      const amount = (event as CustomEvent<{ amount: number }>).detail.amount;
      if (changeGiven + amount > changeDue) {
        setMessage('ESA DENOMINACIÓN SUPERA EL CAMBIO');
        return;
      }
      setChangeGiven(changeGiven + amount);
      setMessage('');
    };
    window.addEventListener('cash-grab-denomination', handleCashGrab);
    return () => window.removeEventListener('cash-grab-denomination', handleCashGrab);
  }, [cardApproved, changeDue, changeGiven, isGivingChange]);

  useEffect(() => {
    const handleCardPayment = () => {
      if (!cart.length) {
        setMessage('SIN PRODUCTOS');
        return;
      }
      setTendered(total);
      setChangeGiven(0);
      setCardApproved(true);
      setInput('');
      setMessage('PAGO CON TARJETA APROBADO');
    };
    window.addEventListener('cash-card-payment', handleCardPayment);
    return () => window.removeEventListener('cash-card-payment', handleCardPayment);
  }, [cart.length, total]);

  const pressKey = (key: string) => {
    setMessage('');
    if (key === 'C') {
      setInput('');
      return;
    }
    if (key === 'DEL') {
      setInput((value) => value.slice(0, -1));
      return;
    }
    if (key === 'OK') {
      const amount = Number(input);
      if (!total || amount < total) {
        setMessage(total ? 'PAGO INSUFICIENTE' : 'SIN PRODUCTOS');
        return;
      }
      setTendered(amount);
      setChangeGiven(0);
      setCardApproved(false);
      setInput('');
      window.dispatchEvent(new CustomEvent('cash-drawer-state', { detail: { open: true } }));
      return;
    }
    setInput((value) => `${value}${key}`.slice(0, 9));
  };

  const finishSale = () => {
    if (!cart.length || changeGiven !== changeDue) return;
    useSimulationStore.setState((state) => ({
      money: state.money + total,
      totalSalesCount: state.totalSalesCount + cart.length,
      cart: [],
    }));
    setTendered(0);
    setChangeGiven(0);
    setMessage('VENTA COMPLETADA');
    window.dispatchEvent(new CustomEvent('cash-drawer-state', { detail: { open: false } }));
  };

  const keypad = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'DEL', 'OK'];
  return (
    <group ref={registerRef} position={[0, 1.57, 0.34]} scale={0.5}>
      <mesh position={[0, 0, -0.045]}>
        <boxGeometry args={[1.62, 1.72, 0.09]} />
        <meshStandardMaterial color="#25354a" roughness={0.48} />
      </mesh>
      <mesh position={[0, 0.66, 0.012]}>
        <boxGeometry args={[1.44, 0.3, 0.035]} />
        <meshStandardMaterial color="#101820" />
      </mesh>
      <Text position={[0, 0.75, 0.038]} fontSize={0.075} color="#f4f7f9" anchorX="center" anchorY="middle">
        {isGivingChange ? `CAMBIO ${formatCOP(changeDue - changeGiven)}` : `TOTAL ${formatCOP(total)}`}
      </Text>
      <Text position={[0, 0.62, 0.038]} fontSize={0.052} color="#f7d84a" anchorX="center" anchorY="middle">
        {isGivingChange ? `ENTREGADO ${formatCOP(tendered)} / ${formatCOP(changeGiven)}` : `RECIBIDO ${formatCOP(Number(input || 0))}`}
      </Text>

      {isGivingChange ? (
        <>
          {!cardApproved && (
            <Text position={[0, 0.12, 0.04]} fontSize={0.07} maxWidth={1.4} textAlign="center" color="#f7d84a" anchorX="center" anchorY="middle">
              TOMA LOS BILLETES Y MONEDAS DEL CAJÓN
            </Text>
          )}
          <group position={[0, -0.48, 0.04]} onClick={(event) => { event.stopPropagation(); finishSale(); }}>
            <mesh>
              <boxGeometry args={[1.36, 0.18, 0.035]} />
              <meshStandardMaterial color={changeGiven === changeDue ? '#13bd3e' : '#65717c'} />
            </mesh>
            <Text position={[0, 0, 0.022]} fontSize={0.075} color="white" anchorX="center" anchorY="middle">
              {cardApproved ? 'FINALIZAR VENTA' : changeGiven === changeDue ? 'ENTREGAR CAMBIO' : 'SELECCIONA EL CAMBIO'}
            </Text>
          </group>
        </>
      ) : (
        keypad.map((key, index) => {
          const column = index === 12 ? 1 : index % 3;
          const row = index === 12 ? 4 : Math.floor(index / 3);
          const wide = key === 'OK';
          return (
            <group key={key} position={[-0.48 + column * 0.48, 0.35 - row * 0.22, 0.035]} onClick={(event) => {
              event.stopPropagation();
              pressKey(key);
            }}>
              <mesh>
                <boxGeometry args={[wide ? 0.88 : 0.41, 0.19, 0.035]} />
                <meshStandardMaterial color={key === 'OK' ? '#13bd3e' : key === 'C' ? '#e84750' : '#079cf0'} />
              </mesh>
              <Text position={[0, 0, 0.022]} fontSize={key.length > 1 ? 0.055 : 0.09} color="white" anchorX="center" anchorY="middle">
                {key === 'DEL' ? '⌫' : key}
              </Text>
            </group>
          );
        })
      )}

      {message && (
        <Text position={[0, -0.67, 0.04]} fontSize={0.045} maxWidth={1.5} color="#ffdc69" anchorX="center" anchorY="middle">
          {message}
        </Text>
      )}
    </group>
  );
};