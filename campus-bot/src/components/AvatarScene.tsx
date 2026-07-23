"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { Canvas, useThree, useFrame } from "@react-three/fiber";
import { Environment, OrbitControls, useGLTF } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import AvatarModel from "./AvatarModel";
import * as THREE from "three";

const MODEL_URL = "/models/avaturn.glb";

function CameraFit({
  target,
  orbitRef,
}: {
  target: THREE.Object3D | null;
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera } = useThree();
  const fittedRef = useRef(false);
  const frameCountRef = useRef(0);

  useEffect(() => {
    fittedRef.current = false;
    frameCountRef.current = 0;
  }, [target]);

  // Esperar varios frames para que AvatarModel aplique el fix de T-pose
  useFrame(() => {
    if (!target || fittedRef.current) return;
    frameCountRef.current++;
    if (frameCountRef.current < 8) return;

    fittedRef.current = true;

    const box = new THREE.Box3().setFromObject(target);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    // Encuadre busto-cabeza: Avaturn es cuerpo completo, queremos mostrar
    // principalmente el rostro y torso superior.
    const headTopY = box.max.y;
    const lookAtY = headTopY - size.y * 0.18;
    const distance = size.y * 1.05;

    camera.position.set(center.x, lookAtY, distance);
    camera.lookAt(center.x, lookAtY, center.z);
    camera.updateProjectionMatrix();

    if (orbitRef.current) {
      orbitRef.current.target.set(center.x, lookAtY, center.z);
      orbitRef.current.update();
    }
  });

  return null;
}

function AvatarContent({
  isSpeaking,
  isListening,
  orbitRef,
}: {
  isSpeaking: boolean;
  isListening: boolean;
  orbitRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { scene } = useGLTF(MODEL_URL) as unknown as { scene: THREE.Group };

  return (
    <>
      <CameraFit target={scene} orbitRef={orbitRef} />
      <AvatarModel url={MODEL_URL} isSpeaking={isSpeaking} isListening={isListening} />
    </>
  );
}

interface AvatarSceneProps {
  isSpeaking?: boolean;
  isListening?: boolean;
}

export default function AvatarScene({ isSpeaking = false, isListening = false }: AvatarSceneProps) {
  const [webGLError, setWebGLError] = useState(false);
  const orbitRef = useRef<OrbitControlsImpl>(null);

  useEffect(() => {
    try {
      const canvas = document.createElement("canvas");
      const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!gl) setWebGLError(true);
    } catch {
      setWebGLError(true);
    }
  }, []);

  if (webGLError) {
    return (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexDirection: "column",
          gap: 12,
          padding: 24,
          textAlign: "center",
          color: "var(--text-secondary)",
        }}
      >
        <div style={{ fontSize: 48 }}>🤖</div>
        <p style={{ fontSize: 14, maxWidth: 280, lineHeight: 1.5 }}>
          Tu navegador no soporta gráficos 3D. Prueba con <strong>Google Chrome</strong> o <strong>Safari</strong>.
        </p>
      </div>
    );
  }

  return (
    <div style={{ width: "100%", height: "100%", position: "relative" }}>
      <Canvas
        camera={{ fov: 28, near: 0.1, far: 100 }}
        style={{ background: "transparent" }}
        gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => {
          if (!gl) setWebGLError(true);
        }}
      >
        <ambientLight intensity={0.85} />
        <directionalLight position={[2, 3, 2]} intensity={1.4} />
        <directionalLight position={[-2, 1, -1]} intensity={0.45} />

        <OrbitControls
          ref={orbitRef}
          enableZoom={false}
          enablePan={false}
          minPolarAngle={Math.PI / 2.2}
          maxPolarAngle={Math.PI / 2}
          enableDamping
          dampingFactor={0.1}
        />

        <Suspense fallback={null}>
          <Environment preset="city" />
        </Suspense>

        <Suspense fallback={null}>
          <AvatarContent isSpeaking={isSpeaking} isListening={isListening} orbitRef={orbitRef} />
        </Suspense>
      </Canvas>
    </div>
  );
}
