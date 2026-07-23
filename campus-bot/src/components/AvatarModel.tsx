"use client";

import { useEffect, useRef } from "react";
import { useGLTF } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { audioLevel } from "@/lib/audioLevel";

type MorphEntry = { dict: Record<string, number>; influences: number[] };
type BoneMap = {
  head: THREE.Bone | null;
  neck: THREE.Bone | null;
  spine: THREE.Bone | null;
  leftEye: THREE.Bone | null;
  rightEye: THREE.Bone | null;
  leftShoulder: THREE.Bone | null;
  rightShoulder: THREE.Bone | null;
  leftArm: THREE.Bone | null;
  rightArm: THREE.Bone | null;
  leftForeArm: THREE.Bone | null;
  rightForeArm: THREE.Bone | null;
  leftHand: THREE.Bone | null;
  rightHand: THREE.Bone | null;
};

type Props = {
  url: string;
  isSpeaking?: boolean;
  isListening?: boolean;
  scale?: number;
};

// Morph target keys — Avaturn usa ARKit naming (camelCase) y blendShape1.* en RocketBox.
const MOUTH_OPEN_KEYS = [
  "mouthOpen", "jawOpen", "mouth_open", "A25_Jaw_Open", "JawOpen",
];

const BLINK_KEYS = [
  "eyeBlinkLeft", "eyeBlinkRight",
  "A14_Eye_Blink_Left", "A15_Eye_Blink_Right",
];

const SMILE_KEYS = [
  "mouthSmile", "mouthSmileLeft", "mouthSmileRight",
];

const BROW_UP_KEYS = [
  "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
];

// Huesos — Avaturn usa naming standard (LeftArm, RightArm, etc.)
const HEAD_BONE_NAMES = ["Head", "head"];
const NECK_BONE_NAMES = ["Neck", "neck"];
const SPINE_BONE_NAMES = ["Spine2", "Spine1", "Spine"];
const LEFT_EYE_BONE = ["LeftEye", "leftEye"];
const RIGHT_EYE_BONE = ["RightEye", "rightEye"];
const LEFT_SHOULDER = ["LeftShoulder"];
const RIGHT_SHOULDER = ["RightShoulder"];
const LEFT_ARM = ["LeftArm"];
const RIGHT_ARM = ["RightArm"];
const LEFT_FOREARM = ["LeftForeArm"];
const RIGHT_FOREARM = ["RightForeArm"];
const LEFT_HAND = ["LeftHand"];
const RIGHT_HAND = ["RightHand"];

function findBone(root: THREE.Object3D, names: string[]): THREE.Bone | null {
  for (const n of names) {
    const b = root.getObjectByName(n);
    if (b && (b as THREE.Bone).isBone) return b as THREE.Bone;
  }
  let found: THREE.Bone | null = null;
  root.traverse((o) => {
    if (found) return;
    if ((o as THREE.Bone).isBone) {
      const lo = o.name.toLowerCase();
      if (names.some((n) => lo === n.toLowerCase())) found = o as THREE.Bone;
    }
  });
  return found;
}

export default function AvatarModel({
  url,
  isSpeaking = false,
  isListening = false,
  scale = 1,
}: Props) {
  const { scene } = useGLTF(url) as unknown as { scene: THREE.Group };

  const morphTargetsRef = useRef<MorphEntry[]>([]);
  const bonesRef = useRef<BoneMap>({
    head: null, neck: null, spine: null,
    leftEye: null, rightEye: null,
    leftShoulder: null, rightShoulder: null,
    leftArm: null, rightArm: null,
    leftForeArm: null, rightForeArm: null,
    leftHand: null, rightHand: null,
  });
  const baseRotRef = useRef<Map<THREE.Bone, THREE.Euler>>(new Map());

  // Animation state
  const blinkTimer = useRef(0);
  const blinkValue = useRef(0);
  const elapsed = useRef(0);
  const gazeTarget = useRef({ yaw: 0, pitch: 0 });
  const gazeCurrent = useRef({ yaw: 0, pitch: 0 });
  const nextGazeChange = useRef(2);
  const headTarget = useRef({ yaw: 0, pitch: 0, roll: 0 });
  const headCurrent = useRef({ yaw: 0, pitch: 0, roll: 0 });
  const nextHeadChange = useRef(1.5);
  const smileTarget = useRef(0);
  const smileCurrent = useRef(0);
  const browTarget = useRef(0);
  const browCurrent = useRef(0);
  const mouthLevelRef = useRef(0);
  const speechSmoothed = useRef(0);
  const gestureLeft = useRef({ phase: 0, peak: 0, cooldown: 1 });
  const gestureRight = useRef({ phase: Math.PI / 2, peak: 0, cooldown: 2 });

  // Recolecta morphs + huesos + aplica fix de T-pose una sola vez al cargar la escena.
  // Plantilla "straight" de TalkingHead para Avaturn: caída natural de hombros
  // y brazos a los costados, codo levemente flexionado.
  const initializedRef = useRef<THREE.Object3D | null>(null);
  useEffect(() => {
    if (initializedRef.current === scene) return;
    initializedRef.current = scene;

    const morphs: MorphEntry[] = [];
    scene.traverse((obj: THREE.Object3D) => {
      const mesh = obj as THREE.Mesh;
      if ((mesh as unknown as { isMesh: boolean }).isMesh && mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
        morphs.push({ dict: mesh.morphTargetDictionary, influences: mesh.morphTargetInfluences });
      }
    });
    morphTargetsRef.current = morphs;

    const newBones: BoneMap = {
      head: findBone(scene, HEAD_BONE_NAMES),
      neck: findBone(scene, NECK_BONE_NAMES),
      spine: findBone(scene, SPINE_BONE_NAMES),
      leftEye: findBone(scene, LEFT_EYE_BONE),
      rightEye: findBone(scene, RIGHT_EYE_BONE),
      leftShoulder: findBone(scene, LEFT_SHOULDER),
      rightShoulder: findBone(scene, RIGHT_SHOULDER),
      leftArm: findBone(scene, LEFT_ARM),
      rightArm: findBone(scene, RIGHT_ARM),
      leftForeArm: findBone(scene, LEFT_FOREARM),
      rightForeArm: findBone(scene, RIGHT_FOREARM),
      leftHand: findBone(scene, LEFT_HAND),
      rightHand: findBone(scene, RIGHT_HAND),
    };
    bonesRef.current = newBones;

    const setEuler = (b: THREE.Bone | null, x: number, y: number, z: number) => {
      if (!b) return;
      b.rotation.set(x, y, z);
    };
    setEuler(newBones.leftShoulder,  1.62,  -0.166, -1.605);
    setEuler(newBones.leftArm,       1.275,  0.544, -0.092);
    setEuler(newBones.leftForeArm,   0,      0,      0.302);
    setEuler(newBones.leftHand,     -0.225, -0.154,  0.11);
    setEuler(newBones.rightShoulder, 1.615,  0.064,  1.53);
    setEuler(newBones.rightArm,      1.313, -0.424,  0.131);
    setEuler(newBones.rightForeArm,  0,      0,     -0.317);
    setEuler(newBones.rightHand,    -0.158, -0.639, -0.196);

    baseRotRef.current.clear();
    for (const b of Object.values(newBones)) {
      if (b) baseRotRef.current.set(b, b.rotation.clone());
    }
  }, [scene]);

  const applyMorph = (keys: string[], value: number, smoothing = 0.4) => {
    for (const { dict, influences } of morphTargetsRef.current) {
      for (const key of keys) {
        const idx = dict[key];
        if (idx !== undefined) {
          // eslint-disable-next-line react-hooks/immutability
          influences[idx] = influences[idx] * (1 - smoothing) + value * smoothing;
        }
      }
    }
  };

  useFrame((_state, delta) => {
    elapsed.current += delta;
    const bones = bonesRef.current;
    const baseRot = baseRotRef.current;

    // Lip-sync: usa la amplitud real del audio de ElevenLabs cuando está sonando;
    // si aún no hay audio (texto en streaming) cae a un oscilador placeholder.
    const amp = audioLevel.current;
    if (amp > 0.02) {
      const target = Math.min(1, amp * 1.4);
      mouthLevelRef.current += (target - mouthLevelRef.current) * Math.min(1, delta * 18);
    } else if (isSpeaking) {
      const target = 0.35 + Math.sin(elapsed.current * 9) * 0.25 + Math.sin(elapsed.current * 14.3) * 0.1;
      mouthLevelRef.current += (Math.max(0, target) - mouthLevelRef.current) * Math.min(1, delta * 12);
    } else {
      mouthLevelRef.current += (0 - mouthLevelRef.current) * Math.min(1, delta * 8);
    }
    const mouthLevel = mouthLevelRef.current;
    speechSmoothed.current += (mouthLevel - speechSmoothed.current) * Math.min(1, delta * 5);

    // ── 1. LIP-SYNC (jawOpen fallback) ──────────────────────────────────
    if (mouthLevel > 0.01) {
      applyMorph(MOUTH_OPEN_KEYS, mouthLevel * 0.5, 0.4);
    } else {
      applyMorph(MOUTH_OPEN_KEYS, 0, 0.3);
    }

    // ── 2. PARPADEO ─────────────────────────────────────────────────────
    blinkTimer.current += delta;
    if (blinkTimer.current > 3.5 + Math.random() * 3) {
      blinkValue.current = 1;
      blinkTimer.current = 0;
    } else {
      blinkValue.current = Math.max(0, blinkValue.current - delta * 7);
    }
    applyMorph(BLINK_KEYS, blinkValue.current, 1.0);

    // ── 3. EXPRESIONES (sonrisa sutil + cejas reactivas) ────────────────
    const restingSmile = isSpeaking ? 0.05 : isListening ? 0.18 : 0.12;
    if (Math.random() < 0.002) smileTarget.current = 0.25 + Math.random() * 0.2;
    smileTarget.current = Math.max(restingSmile, smileTarget.current - delta * 0.15);
    smileCurrent.current += (smileTarget.current - smileCurrent.current) * Math.min(1, delta * 2);
    applyMorph(SMILE_KEYS, smileCurrent.current, 1.0);

    browTarget.current = isSpeaking ? speechSmoothed.current * 0.25 : 0.05;
    browCurrent.current += (browTarget.current - browCurrent.current) * Math.min(1, delta * 3);
    applyMorph(BROW_UP_KEYS, browCurrent.current, 1.0);

    // ── 4. RESPIRACIÓN + SWAY ──────────────────────────────────────────
    if (bones.spine) {
      const base = baseRot.get(bones.spine);
      if (base) {
        const breath = Math.sin(elapsed.current * 1.2) * 0.012;
        const speechSway = isSpeaking
          ? Math.sin(elapsed.current * 0.9) * 0.04 * speechSmoothed.current
          : 0;
        const speechLean = isSpeaking
          ? Math.sin(elapsed.current * 0.55) * 0.03 * speechSmoothed.current
          : 0;
        bones.spine.rotation.x = base.x + breath + speechLean;
        bones.spine.rotation.y = base.y + speechSway;
      }
    }

    // ── 5. MIRADA ──────────────────────────────────────────────────────
    nextGazeChange.current -= delta;
    if (nextGazeChange.current <= 0) {
      const range = isSpeaking ? 0.18 : isListening ? 0.12 : 0.1;
      gazeTarget.current = {
        yaw: (Math.random() - 0.5) * range * 2,
        pitch: (Math.random() - 0.5) * range,
      };
      nextGazeChange.current = 1.5 + Math.random() * 2.5;
    }
    gazeCurrent.current.yaw += (gazeTarget.current.yaw - gazeCurrent.current.yaw) * Math.min(1, delta * 4);
    gazeCurrent.current.pitch += (gazeTarget.current.pitch - gazeCurrent.current.pitch) * Math.min(1, delta * 4);
    for (const eye of [bones.leftEye, bones.rightEye]) {
      if (!eye) continue;
      const base = baseRot.get(eye);
      if (!base) continue;
      eye.rotation.y = base.y + gazeCurrent.current.yaw;
      eye.rotation.x = base.x + gazeCurrent.current.pitch;
    }

    // ── 6. CABEZA ──────────────────────────────────────────────────────
    nextHeadChange.current -= delta;
    if (nextHeadChange.current <= 0) {
      const intensity = isSpeaking ? 1.0 : isListening ? 0.5 : 0.4;
      headTarget.current = {
        yaw: (Math.random() - 0.5) * 0.08 * intensity,
        pitch: (Math.random() - 0.5) * 0.05 * intensity,
        roll: (Math.random() - 0.5) * 0.04 * intensity,
      };
      nextHeadChange.current = isSpeaking ? 0.8 + Math.random() * 1.0 : 2 + Math.random() * 2;
    }
    headCurrent.current.yaw += (headTarget.current.yaw - headCurrent.current.yaw) * Math.min(1, delta * 2.5);
    headCurrent.current.pitch += (headTarget.current.pitch - headCurrent.current.pitch) * Math.min(1, delta * 2.5);
    headCurrent.current.roll += (headTarget.current.roll - headCurrent.current.roll) * Math.min(1, delta * 2.5);
    if (bones.head) {
      const base = baseRot.get(bones.head);
      if (base) {
        const speechBob = isSpeaking ? Math.sin(elapsed.current * 5) * 0.015 * mouthLevel : 0;
        const listenTilt = isListening ? 0.04 : 0;
        bones.head.rotation.y = base.y + headCurrent.current.yaw;
        bones.head.rotation.x = base.x + headCurrent.current.pitch + speechBob + listenTilt;
        bones.head.rotation.z = base.z + headCurrent.current.roll;
      }
    }
    if (bones.neck) {
      const base = baseRot.get(bones.neck);
      if (base) {
        const sway = Math.sin(elapsed.current * 0.6) * 0.008;
        bones.neck.rotation.z = base.z + sway;
      }
    }

    // ── 7. GESTOS DE BRAZOS ────────────────────────────────────────────
    const applyArmGesture = (
      forearm: THREE.Bone | null,
      arm: THREE.Bone | null,
      hand: THREE.Bone | null,
      state: { phase: number; peak: number; cooldown: number },
      side: 1 | -1,
    ) => {
      if (!forearm) return;
      const baseFa = baseRot.get(forearm);
      if (!baseFa) return;

      state.phase += delta * 0.6;
      const idleSway = Math.sin(state.phase) * 0.015;

      state.cooldown -= delta;
      if (isSpeaking && state.cooldown <= 0 && speechSmoothed.current > 0.3) {
        state.peak = 0.14 + Math.random() * 0.12;
        state.cooldown = 1.5 + Math.random() * 1.8;
      }
      state.peak = Math.max(0, state.peak - delta * 1.2);

      forearm.rotation.z = baseFa.z + idleSway * side + state.peak * 0.45 * side;
      forearm.rotation.y = baseFa.y - state.peak * 0.15 * side;

      if (arm) {
        const baseArm = baseRot.get(arm);
        if (baseArm) {
          arm.rotation.z = baseArm.z + state.peak * 0.1 * side;
          arm.rotation.y = baseArm.y - state.peak * 0.08 * side;
        }
      }
      if (hand) {
        const baseH = baseRot.get(hand);
        if (baseH) {
          hand.rotation.z = baseH.z + Math.sin(state.phase * 1.2) * 0.03 + state.peak * 0.15 * side;
          hand.rotation.x = baseH.x - state.peak * 0.18;
        }
      }
    };

    applyArmGesture(bones.leftForeArm, bones.leftArm, bones.leftHand, gestureLeft.current, 1);
    applyArmGesture(bones.rightForeArm, bones.rightArm, bones.rightHand, gestureRight.current, -1);
  });

  return <primitive object={scene} scale={scale} position={[0, -1.5, 0]} />;
}

useGLTF.preload("/models/avaturn.glb");
