"use client";

import { useState, useEffect } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface GlbModel {
  scene: THREE.Group;
  bones: Record<string, THREE.Bone>;
}

export function useGlbModel(url: string) {
  const [model, setModel] = useState<GlbModel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!url) return;

    setLoading(true);
    setError(null);

    const loader = new GLTFLoader();

    loader.load(
      url,
      (gltf) => {
        const scene = gltf.scene;

        // Collect all bones by name
        const bones: Record<string, THREE.Bone> = {};
        scene.traverse((child) => {
          if ((child as THREE.Bone).isBone) {
            bones[child.name] = child as THREE.Bone;
          }
        });

        setModel({ scene, bones });
        setLoading(false);
      },
      undefined,
      (err) => {
        console.error("Error loading GLB:", err);
        setError("Error al cargar el modelo 3D");
        setLoading(false);
      }
    );
  }, [url]);

  return { model, loading, error };
}
