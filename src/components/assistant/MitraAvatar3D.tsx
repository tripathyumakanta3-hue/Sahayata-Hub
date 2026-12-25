import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  assistantVoicePlayer,
  type AssistantAvatarState,
  type LipSyncFrame,
  type VoicePersonaGender,
} from '../../utils/assistantVoiceEngine';
import femalePortraitUrl from '../../assets/images/mitra_female_avatar_1797691918248.jpg';
import malePortraitUrl from '../../assets/images/mitra_male_avatar_1797691915484.jpg';

interface MitraAvatar3DProps {
  state: AssistantAvatarState;
  gender: VoicePersonaGender;
  amplitude?: number;
  className?: string;
}

interface PortraitLandmarks {
  headCenter: [number, number];
  eyeL: [number, number];
  eyeR: [number, number];
  eyeHalf: [number, number];
  browY: number;
  mouthCenter: [number, number];
  mouthHalf: [number, number];
  chinY: number;
  hasOpenSmile: number;
  lookY: number;
}

// Measured directly from the two studio portraits (Three.js UV: bottom-left = 0,0)
const PORTRAIT_LANDMARKS: Record<VoicePersonaGender, PortraitLandmarks> = {
  female: {
    headCenter: [0.505, 0.695],
    eyeL: [0.422, 0.692],
    eyeR: [0.588, 0.692],
    eyeHalf: [0.045, 0.017],
    browY: 0.731,
    mouthCenter: [0.508, 0.586],
    mouthHalf: [0.072, 0.022],
    chinY: 0.502,
    hasOpenSmile: 0.0,
    lookY: 0.24,
  },
  male: {
    headCenter: [0.505, 0.642],
    eyeL: [0.425, 0.659],
    eyeR: [0.583, 0.659],
    eyeHalf: [0.041, 0.0155],
    browY: 0.688,
    mouthCenter: [0.504, 0.548],
    mouthHalf: [0.068, 0.022],
    chinY: 0.455,
    hasOpenSmile: 1.0,
    lookY: 0.175,
  },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createStudioBackdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Matches the exact sage-mint studio cyclorama behind both generated portraits
    const grad = ctx.createRadialGradient(256, 195, 36, 256, 260, 340);
    grad.addColorStop(0, '#e3efe4');
    grad.addColorStop(0.5, '#d5e4d6');
    grad.addColorStop(1, '#c5d8c8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const BUST_VERTEX_SHADER = /* glsl */ `
  uniform vec2 uHeadCenter;
  uniform vec2 uMouthCenter;
  uniform float uChinY;
  uniform float uHeadYaw;
  uniform float uHeadPitch;
  uniform float uHeadRoll;
  uniform float uTorsoLean;
  uniform float uBreath;
  uniform float uJawOpen;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vWorldPos;
  varying float vHeadWeight;

  float gauss2(vec2 p, vec2 c, vec2 r) {
    vec2 d = (p - c) / r;
    return exp(-dot(d, d));
  }

  void main() {
    vUv = uv;
    vec3 pos = position;

    // 1. Sculpted 3D photorealistic human bust relief
    float headVol = gauss2(uv, uHeadCenter, vec2(0.24, 0.25));
    float noseBridge = gauss2(uv, vec2(uHeadCenter.x, uHeadCenter.y - 0.045), vec2(0.048, 0.085));
    float noseTip = gauss2(uv, vec2(uHeadCenter.x, uHeadCenter.y - 0.072), vec2(0.036, 0.032));
    float cheekL = gauss2(uv, vec2(uHeadCenter.x - 0.11, uHeadCenter.y - 0.045), vec2(0.075, 0.06));
    float cheekR = gauss2(uv, vec2(uHeadCenter.x + 0.11, uHeadCenter.y - 0.045), vec2(0.075, 0.06));
    float chin = gauss2(uv, vec2(uHeadCenter.x, uChinY + 0.03), vec2(0.09, 0.055));
    float torso = gauss2(uv, vec2(0.5, 0.14), vec2(0.42, 0.28));
    float chest = gauss2(uv, vec2(0.5, 0.20), vec2(0.28, 0.16));

    float depth = headVol * 0.215
      + noseBridge * 0.042
      + noseTip * 0.028
      + (cheekL + cheekR) * 0.028
      + chin * 0.024
      + torso * 0.125;

    // Subtle chest breathing expansion
    depth += chest * uBreath * 0.014;
    pos.y += chest * uBreath * 0.0045;
    pos.z += depth;

    // Subtle 3D chin silhouette drop during open vowels
    float jawMask = gauss2(uv, vec2(uMouthCenter.x, uChinY + 0.025), vec2(0.11, 0.068))
      * smoothstep(uMouthCenter.y + 0.004, uMouthCenter.y - 0.02, uv.y);
    pos.y -= jawMask * uJawOpen * 0.016;

    // 2. Smoothly weighted 3D head pivot (yaw/pitch/roll) centered at headCenter
    float hWeight = smoothstep(0.32, 0.56, uv.y) * smoothstep(0.02, 0.28, 1.0 - abs(uv.x - 0.5) * 1.45);
    vHeadWeight = hWeight;

    vec3 pivot = vec3((uHeadCenter.x - 0.5) * 1.0, (uHeadCenter.y - 0.5) * 1.3333, 0.05);
    vec3 rel = pos - pivot;

    float ay = uHeadYaw * hWeight;
    float ax = uHeadPitch * hWeight + uTorsoLean * 0.35;
    float az = uHeadRoll * hWeight;

    // Roll Z
    float cz = cos(az);
    float sz = sin(az);
    rel = vec3(rel.x * cz - rel.y * sz, rel.x * sz + rel.y * cz, rel.z);

    // Yaw Y
    float cy = cos(ay);
    float sy = sin(ay);
    rel = vec3(rel.x * cy + rel.z * sy, rel.y, -rel.x * sy + rel.z * cy);

    // Pitch X
    float cx = cos(ax);
    float sx = sin(ax);
    rel = vec3(rel.x, rel.y * cx - rel.z * sx, rel.y * sx + rel.z * cx);

    pos = rel + pivot;

    // Subtle leaning forward of entire upper body when attentively listening
    pos.z += uTorsoLean * (0.12 + hWeight * 0.14);

    // Approximate analytical bust normal for warm 3D studio lighting
    vec3 n = normalize(vec3(
      (uHeadCenter.x - uv.x) * (headVol * 1.35 + torso * 0.35)
        + (uHeadCenter.x - uv.x) * noseBridge * 2.2,
      (uHeadCenter.y - uv.y) * (headVol * 1.05) + (0.20 - uv.y) * torso * 0.3,
      1.0
    ));
    n = normalize(vec3(
      n.x * cy + n.z * sy,
      n.y * cx - n.z * sx,
      -n.x * sy + n.z * cy
    ));

    vNormalView = normalize(normalMatrix * n);
    vec4 worldPos = modelMatrix * vec4(pos, 1.0);
    vWorldPos = worldPos.xyz;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const BUST_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uHeadCenter;
  uniform vec2 uEyeL;
  uniform vec2 uEyeR;
  uniform vec2 uEyeHalf;
  uniform float uBrowY;
  uniform vec2 uMouthCenter;
  uniform vec2 uMouthHalf;
  uniform float uChinY;
  uniform float uHasOpenSmile;

  uniform float uBlink;
  uniform float uBrowLift;
  uniform float uSmile;
  uniform float uJawOpen;
  uniform float uMouthWidth;
  uniform float uMouthRound;
  uniform float uGazeX;
  uniform float uGazeY;
  uniform float uFade;
  uniform float uGlowBoost;
  uniform vec3 uAccentColor;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vWorldPos;
  varying float vHeadWeight;

  // Returns eyelid blend factor [0..1] and lash crease darkness [0..1]
  vec2 evalEyeBlink(vec2 uv, vec2 center, vec2 halfSize, float blink) {
    if (blink <= 0.005) return vec2(0.0);
    vec2 d = (uv - center) / halfSize;
    float ellipse = dot(d, d);
    if (ellipse > 1.85) return vec2(0.0);

    float horizMask = 1.0 - smoothstep(0.68, 1.25, abs(d.x));
    float arch = -0.14 * d.x * d.x;
    float topEdge = 0.98 + arch;
    float botEdge = -0.95 - arch * 0.4;

    // Upper eyelid descends smoothly toward lower rim
    float lidY = mix(topEdge + 0.12, botEdge - 0.04, blink);
    float lidMask = smoothstep(lidY - 0.18, lidY + 0.16, d.y) * horizMask;

    // Delicate dark lash line riding the closing lid edge
    float lashDist = abs(d.y - lidY);
    float lashLine = exp(-lashDist * lashDist * 18.0) * horizMask * smoothstep(0.08, 0.35, blink);
    return vec2(clamp(lidMask, 0.0, 1.0), clamp(lashLine, 0.0, 1.0));
  }

  void main() {
    vec2 uv = vUv;

    // 1. Subtle eyebrow micro-expression lift
    float browDistL = length((uv - vec2(uEyeL.x, uBrowY)) / vec2(0.068, 0.032));
    float browDistR = length((uv - vec2(uEyeR.x, uBrowY)) / vec2(0.068, 0.032));
    float browMask = max(1.0 - smoothstep(0.2, 1.0, browDistL), 1.0 - smoothstep(0.2, 1.0, browDistR));
    uv.y -= browMask * uBrowLift * 0.0075;

    // 2. Subtle warm smile cheek lift
    vec2 cheekL = (uv - vec2(uMouthCenter.x - uMouthHalf.x * 1.15, uMouthCenter.y + 0.02)) / vec2(0.075, 0.055);
    vec2 cheekR = (uv - vec2(uMouthCenter.x + uMouthHalf.x * 1.15, uMouthCenter.y + 0.02)) / vec2(0.075, 0.055);
    float cheekLift = max(exp(-dot(cheekL, cheekL)), exp(-dot(cheekR, cheekR)));
    uv.y -= cheekLift * uSmile * 0.0032;

    // 3. Subtle natural iris parallax glance inside eye sockets
    vec2 eyeMaskL = (uv - uEyeL) / (uEyeHalf * 1.08);
    vec2 eyeMaskR = (uv - uEyeR) / (uEyeHalf * 1.08);
    float gazeMask = max(
      1.0 - smoothstep(0.35, 1.0, dot(eyeMaskL, eyeMaskL)),
      1.0 - smoothstep(0.35, 1.0, dot(eyeMaskR, eyeMaskR))
    );
    uv -= vec2(uGazeX * 0.0045, uGazeY * 0.0022) * gazeMask;

    // 4. Real-time Web Audio FFT Lip-Sync Rig (jaw drop + oral cavity + vowel shaping)
    float openDrop = uJawOpen * 0.031;
    vec2 mRel = (vUv - uMouthCenter);
    float horizSpan = uMouthHalf.x * (1.0 - uMouthRound * 0.16 + uMouthWidth * 0.07);
    float mx = mRel.x / max(0.02, horizSpan);
    float mx2 = mx * mx;
    float inMouthX = 1.0 - smoothstep(0.76, 1.08, abs(mx));

    // Gentle smile arc along lip parting line
    float partingY = uMouthCenter.y + mx2 * (0.0055 + uSmile * 0.0035);
    float upperLipEdge = partingY + uJawOpen * 0.0035 * (1.0 - mx2 * 0.7);
    float lowerLipEdge = partingY - openDrop * (1.0 - mx2 * 0.68);

    // Subtle horizontal vowel squeeze / stretch around mouth corners
    float cornerMask = exp(-dot(mRel / vec2(0.105, 0.055), mRel / vec2(0.105, 0.055)));
    float horizWarp = (uMouthRound * 0.13 - uMouthWidth * 0.06) * cornerMask;
    uv.x = mix(uv.x, uMouthCenter.x + (uv.x - uMouthCenter.x) * (1.0 + horizWarp), cornerMask);

    // Smoothly drop real lower lip & chin texture downward when jaw opens
    float belowPart = smoothstep(upperLipEdge + 0.002, upperLipEdge - 0.004, vUv.y);
    float jawDropZone = smoothstep(uChinY - 0.055, uMouthCenter.y - 0.005, vUv.y);
    float lowerXWeight = exp(-mx2 * 0.85);
    float displaceY = openDrop * belowPart * jawDropZone * lowerXWeight;
    uv.y += displaceY;

    // Slight upper lip micro-raise on loud open vowels
    float upperZone = smoothstep(partingY - 0.002, partingY + 0.006, vUv.y)
      * (1.0 - smoothstep(partingY + 0.006, partingY + 0.036, vUv.y));
    uv.y -= upperZone * inMouthX * uJawOpen * 0.004;

    // Sample photorealistic portrait color
    vec3 color = texture2D(uMap, clamp(uv, 0.002, 0.998)).rgb;

    // Blend realistic oral cavity + subtle ivory upper teeth inside the opened mouth gap
    if (uJawOpen > 0.012 && inMouthX > 0.01) {
      float gapHeight = max(0.001, upperLipEdge - lowerLipEdge);
      float inGapTop = 1.0 - smoothstep(upperLipEdge - 0.0025, upperLipEdge + 0.002, vUv.y);
      float inGapBot = smoothstep(lowerLipEdge - 0.002, lowerLipEdge + 0.003, vUv.y);
      float gapMask = inGapTop * inGapBot * inMouthX * smoothstep(0.01, 0.065, uJawOpen);

      if (gapMask > 0.001) {
        float tY = clamp((vUv.y - lowerLipEdge) / gapHeight, 0.0, 1.0); // 1 = top, 0 = bottom

        // Warm deep inner mouth shading
        vec3 deepCavity = vec3(0.20, 0.075, 0.075);
        vec3 midCavity = vec3(0.32, 0.125, 0.115);
        vec3 cavityCol = mix(midCavity, deepCavity, smoothstep(0.15, 0.85, 1.0 - abs(mx)));

        // Subtle warm tongue glow near bottom of wide open mouth
        float tongueBand = (1.0 - smoothstep(0.05, 0.42, tY)) * (1.0 - smoothstep(0.3, 0.9, abs(mx)));
        cavityCol = mix(cavityCol, vec3(0.56, 0.25, 0.24), tongueBand * 0.55 * smoothstep(0.25, 0.7, uJawOpen));

        // Soft ivory upper teeth arch peeking just beneath upper lip (reduced slightly on male portrait whose base smile already shows teeth)
        float teethStrength = mix(0.72, 0.48, uHasOpenSmile);
        float teethMask = smoothstep(0.58, 0.78, tY) * (1.0 - smoothstep(0.92, 1.0, tY))
          * (1.0 - smoothstep(0.52, 0.82, abs(mx))) * smoothstep(0.08, 0.28, uJawOpen);
        vec3 teethCol = vec3(0.86, 0.82, 0.77) * (0.86 + 0.14 * (1.0 - abs(mx)));
        cavityCol = mix(cavityCol, teethCol, teethMask * teethStrength);

        // Soft inner upper-lip ambient shadow
        cavityCol *= 0.65 + 0.35 * sin(clamp(tY, 0.0, 1.0) * 3.14159);

        color = mix(color, cavityCol, gapMask * 0.94);
      }
    }

    // 5. Seamless textured eye blinking (slides real upper-eyelid skin downward)
    vec2 blinkL = evalEyeBlink(vUv, uEyeL, uEyeHalf, uBlink);
    vec2 blinkR = evalEyeBlink(vUv, uEyeR, uEyeHalf, uBlink);
    if (blinkL.x > 0.005) {
      vec3 skinAboveL = texture2D(uMap, clamp(vec2(vUv.x, uEyeL.y + uEyeHalf.y * 1.95), 0.002, 0.998)).rgb;
      skinAboveL *= 0.93;
      color = mix(color, skinAboveL, blinkL.x);
      color = mix(color, vec3(0.11, 0.08, 0.07), blinkL.y * 0.78);
    }
    if (blinkR.x > 0.005) {
      vec3 skinAboveR = texture2D(uMap, clamp(vec2(vUv.x, uEyeR.y + uEyeHalf.y * 1.95), 0.002, 0.998)).rgb;
      skinAboveR *= 0.93;
      color = mix(color, skinAboveR, blinkR.x);
      color = mix(color, vec3(0.11, 0.08, 0.07), blinkR.y * 0.78);
    }

    // 6. Subtle 3D directional studio lighting (warm key, cool fill, gentle rim highlight)
    vec3 n = normalize(vNormalView);
    vec3 keyDir = normalize(vec3(0.45, 0.55, 0.78));
    vec3 rimDir = normalize(vec3(-0.65, 0.35, 0.48));
    vec3 viewDir = normalize(vec3(0.0, 0.0, 1.0));
    float ndl = max(dot(n, keyDir), 0.0);
    vec3 halfVec = normalize(keyDir + viewDir);
    float spec = pow(max(dot(n, halfVec), 0.0), 22.0) * 0.055 * vHeadWeight;
    float rim = pow(1.0 - max(dot(n, viewDir), 0.0), 2.8) * max(dot(n, rimDir), 0.0) * 0.14;

    // Preserve natural photographic tone while adding responsive 3D light play
    float shade = 0.94 + ndl * 0.11;
    color = color * shade + vec3(1.0, 0.95, 0.88) * spec + uAccentColor * rim * (0.45 + uGlowBoost);

    // 7. Soft horizontal & top edge feathering so portrait blends invisibly into studio backdrop
    float edgeX = smoothstep(0.0, 0.09, vUv.x) * smoothstep(0.0, 0.09, 1.0 - vUv.x);
    float edgeTop = smoothstep(0.0, 0.06, 1.0 - vUv.y);
    float alpha = edgeX * edgeTop * uFade;

    gl_FragColor = vec4(color, alpha);
  }
`;

// Reusable zero-GC lip-sync frame
const _lipFrame: LipSyncFrame = {
  amplitude: 0,
  openness: 0,
  width: 0,
  round: 0,
  consonant: 0,
};

export function MitraAvatar3D({
  state,
  gender,
  amplitude = 0,
  className = '',
}: MitraAvatar3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AssistantAvatarState>(state);
  const genderRef = useRef<VoicePersonaGender>(gender);
  const ampRef = useRef<number>(amplitude);
  const pointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const greetingNodRef = useRef<number>(0);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  stateRef.current = state;
  genderRef.current = gender;
  ampRef.current = amplitude;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping; // Preserve photorealistic portrait colors faithfully
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const initialW = Math.max(180, container.clientWidth || 380);
    const initialH = Math.max(140, container.clientHeight || 220);
    renderer.setSize(initialW, initialH);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const backdropTex = createStudioBackdropTexture();
    scene.background = backdropTex;

    const camera = new THREE.PerspectiveCamera(26, initialW / initialH, 0.1, 10);
    camera.position.set(0, 0.24, 1.88);
    camera.lookAt(0, 0.24, 0);

    const disposables: Array<{ dispose: () => void }> = [backdropTex];
    const track = <T extends { dispose: () => void }>(obj: T): T => {
      disposables.push(obj);
      return obj;
    };

    const loader = new THREE.TextureLoader();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const loadPortraitTexture = (url: string): THREE.Texture => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = maxAniso;
      tex.generateMipmaps = false;
      return track(tex);
    };

    const femaleTex = loadPortraitTexture(femalePortraitUrl);
    const maleTex = loadPortraitTexture(malePortraitUrl);

    const initLm = PORTRAIT_LANDMARKS[genderRef.current];
    const uniforms = {
      uMap: { value: genderRef.current === 'male' ? maleTex : femaleTex },
      uHeadCenter: { value: new THREE.Vector2(initLm.headCenter[0], initLm.headCenter[1]) },
      uEyeL: { value: new THREE.Vector2(initLm.eyeL[0], initLm.eyeL[1]) },
      uEyeR: { value: new THREE.Vector2(initLm.eyeR[0], initLm.eyeR[1]) },
      uEyeHalf: { value: new THREE.Vector2(initLm.eyeHalf[0], initLm.eyeHalf[1]) },
      uBrowY: { value: initLm.browY },
      uMouthCenter: { value: new THREE.Vector2(initLm.mouthCenter[0], initLm.mouthCenter[1]) },
      uMouthHalf: { value: new THREE.Vector2(initLm.mouthHalf[0], initLm.mouthHalf[1]) },
      uChinY: { value: initLm.chinY },
      uHasOpenSmile: { value: initLm.hasOpenSmile },

      uHeadYaw: { value: 0 },
      uHeadPitch: { value: 0 },
      uHeadRoll: { value: 0 },
      uTorsoLean: { value: 0 },
      uBreath: { value: 0 },

      uBlink: { value: 0 },
      uBrowLift: { value: 0 },
      uSmile: { value: 0.15 },
      uJawOpen: { value: 0 },
      uMouthWidth: { value: 0 },
      uMouthRound: { value: 0 },
      uGazeX: { value: 0 },
      uGazeY: { value: 0 },
      uFade: { value: 1.0 },
      uGlowBoost: { value: 0 },
      uAccentColor: { value: new THREE.Color('#0f766e') },
    };

    // High-segment 3:4 portrait bust plane displaced in vertex shader
    const bustGeo = track(new THREE.PlaneGeometry(1.0, 1.3333, 64, 88));
    const bustMat = track(
      new THREE.ShaderMaterial({
        uniforms,
        vertexShader: BUST_VERTEX_SHADER,
        fragmentShader: BUST_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: true,
      })
    );
    const bustMesh = new THREE.Mesh(bustGeo, bustMat);
    scene.add(bustMesh);

    // Subtle acoustic halo behind bust (responds gently to speech/listening)
    const haloGeo = track(new THREE.RingGeometry(0.41, 0.425, 72));
    const haloMat = track(
      new THREE.MeshBasicMaterial({
        color: '#0f766e',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      })
    );
    const haloMesh = new THREE.Mesh(haloGeo, haloMat);
    haloMesh.position.set(0, initLm.lookY + 0.02, -0.22);
    scene.add(haloMesh);

    // Adjust camera distance responsively so full face & shoulders stay unclipped on any aspect
    const applyCameraFraming = (w: number, h: number) => {
      const lm = PORTRAIT_LANDMARKS[activeGender];
      const aspect = Math.max(0.8, w / Math.max(1, h));
      camera.aspect = aspect;
      // Portrait plane spans ~0.78 height centered on head+shoulders
      const dist = aspect >= 1.65 ? 1.84 : aspect >= 1.25 ? 1.98 : 2.15;
      camera.position.set(0, lm.lookY, dist);
      camera.lookAt(0, lm.lookY, 0);
      camera.updateProjectionMatrix();
    };

    let activeGender: VoicePersonaGender = genderRef.current;
    let targetFade = 1.0;
    let currentFade = 1.0;
    applyCameraFraming(initialW, initialH);

    // Animation loop state
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    let nextBlinkAt = 2.1;
    let blinkProgress = 0;
    let blinkDuration = 0.15;
    let pendingDoubleBlink = false;

    let sYaw = 0;
    let sPitch = 0;
    let sRoll = 0;
    let sLean = 0;
    let sBrow = 0;
    let sSmile = 0.15;
    let sJaw = 0;
    let sWidth = 0;
    let sRound = 0;
    let sGazeX = 0;
    let sGazeY = 0;

    const accentIdle = new THREE.Color('#0f766e');
    const accentListen = new THREE.Color('#be123c');
    const accentThink = new THREE.Color('#b45309');

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl.fenceSync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const swapGenderLandmarks = (next: VoicePersonaGender) => {
      const lm = PORTRAIT_LANDMARKS[next];
      uniforms.uMap.value = next === 'male' ? maleTex : femaleTex;
      uniforms.uHeadCenter.value.set(lm.headCenter[0], lm.headCenter[1]);
      uniforms.uEyeL.value.set(lm.eyeL[0], lm.eyeL[1]);
      uniforms.uEyeR.value.set(lm.eyeR[0], lm.eyeR[1]);
      uniforms.uEyeHalf.value.set(lm.eyeHalf[0], lm.eyeHalf[1]);
      uniforms.uBrowY.value = lm.browY;
      uniforms.uMouthCenter.value.set(lm.mouthCenter[0], lm.mouthCenter[1]);
      uniforms.uMouthHalf.value.set(lm.mouthHalf[0], lm.mouthHalf[1]);
      uniforms.uChinY.value = lm.chinY;
      uniforms.uHasOpenSmile.value = lm.hasOpenSmile;
      haloMesh.position.y = lm.lookY + 0.02;
      applyCameraFraming(container.clientWidth || initialW, container.clientHeight || initialH);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      // Smooth fade transition when switching Female <-> Male avatar persona
      if (genderRef.current !== activeGender) {
        targetFade = 0.0;
        if (currentFade <= 0.14) {
          activeGender = genderRef.current;
          swapGenderLandmarks(activeGender);
          targetFade = 1.0;
        }
      } else {
        targetFade = 1.0;
      }
      currentFade = THREE.MathUtils.damp(currentFade, targetFade, 16, dt);
      uniforms.uFade.value = currentFade;

      const curState = stateRef.current;
      const fallbackAmp = ampRef.current;
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;

      // Zero-GC Web Audio FFT viseme frame
      assistantVoicePlayer.getLipSyncFrame(_lipFrame);
      const isSpeaking = curState === 'speaking';
      const isListening = curState === 'listening';
      const isThinking = curState === 'thinking';

      const liveAmp = isSpeaking ? Math.max(_lipFrame.amplitude, fallbackAmp * 0.48) : 0;
      const rawOpen = isSpeaking
        ? Math.min(1, _lipFrame.openness * (1 - _lipFrame.consonant * 0.4) + fallbackAmp * 0.14)
        : 0;
      const rawWide = isSpeaking ? _lipFrame.width : 0;
      const rawRound = isSpeaking ? _lipFrame.round : 0;

      // Randomized natural blink + occasional double-blink
      if (elapsed >= nextBlinkAt && blinkProgress === 0) {
        blinkProgress = 0.001;
        blinkDuration = pendingDoubleBlink ? 0.125 : 0.145 + Math.random() * 0.045;
      }
      let blinkAmt = 0;
      if (blinkProgress > 0) {
        blinkProgress += dt;
        const t = blinkProgress / blinkDuration;
        if (t >= 1) {
          blinkProgress = 0;
          if (!pendingDoubleBlink && Math.random() < 0.16) {
            pendingDoubleBlink = true;
            nextBlinkAt = elapsed + 0.16;
          } else {
            pendingDoubleBlink = false;
            nextBlinkAt = elapsed + 2.7 + Math.random() * 2.5;
          }
        } else {
          blinkAmt = Math.sin(t * Math.PI);
        }
      }

      if (greetingNodRef.current > 0) {
        greetingNodRef.current = Math.max(0, greetingNodRef.current - dt);
      }
      const nodBoost = Math.sin(greetingNodRef.current * Math.PI * 2.5) * Math.min(1, greetingNodRef.current * 1.4);

      // Gentle breathing
      const breath = Math.sin(elapsed * 1.45);
      uniforms.uBreath.value = breath;

      // State-driven natural presenter posture & micro-expressions
      let tYaw = px * 0.14 + Math.sin(elapsed * 0.38) * 0.025;
      let tPitch = -py * 0.08 + Math.sin(elapsed * 0.6) * 0.015 + nodBoost * 0.06;
      let tRoll = Math.sin(elapsed * 0.45) * 0.022;
      let tLean = 0;
      let tBrow = 0;
      let tSmile = 0.16 + Math.abs(nodBoost) * 0.25;
      let tGazeX = px * 0.55;
      let tGazeY = -py * 0.4;

      if (isListening) {
        tLean = 0.18;
        tPitch += 0.03 + Math.sin(elapsed * 2.0) * 0.018;
        tRoll = 0.04 + Math.sin(elapsed * 0.7) * 0.014;
        tBrow = 0.42;
        tSmile = 0.36;
      } else if (isThinking) {
        tYaw = 0.095;
        tPitch = -0.04;
        tRoll = -0.055;
        tBrow = -0.18;
        tSmile = 0.02;
        tGazeX = 0.65;
        tGazeY = 0.5;
      } else if (isSpeaking) {
        tLean = 0.1;
        tYaw += Math.sin(elapsed * 1.2) * 0.055;
        tPitch += Math.sin(elapsed * 4.0) * (0.016 + liveAmp * 0.036) + liveAmp * 0.022;
        tRoll = Math.sin(elapsed * 1.65) * (0.025 + liveAmp * 0.022);
        tBrow = 0.16 + liveAmp * 0.58;
        tSmile = 0.24 + liveAmp * 0.32;
        tGazeX += Math.sin(elapsed * 0.85) * 0.24;
        tGazeY += Math.sin(elapsed * 1.3) * 0.12;
      }

      // Smooth damped motion
      sYaw = THREE.MathUtils.damp(sYaw, tYaw, 6.2, dt);
      sPitch = THREE.MathUtils.damp(sPitch, tPitch, 6.8, dt);
      sRoll = THREE.MathUtils.damp(sRoll, tRoll, 5.8, dt);
      sLean = THREE.MathUtils.damp(sLean, tLean, 4.5, dt);
      sBrow = THREE.MathUtils.damp(sBrow, tBrow, 9.5, dt);
      sSmile = THREE.MathUtils.damp(sSmile, tSmile, 7.0, dt);
      sGazeX = THREE.MathUtils.damp(sGazeX, tGazeX, 11.0, dt);
      sGazeY = THREE.MathUtils.damp(sGazeY, tGazeY, 11.0, dt);

      // Tight word-for-word lip-sync damping
      sJaw = THREE.MathUtils.damp(sJaw, rawOpen, 24, dt);
      sWidth = THREE.MathUtils.damp(sWidth, rawWide, 20, dt);
      sRound = THREE.MathUtils.damp(sRound, rawRound, 20, dt);

      uniforms.uHeadYaw.value = sYaw;
      uniforms.uHeadPitch.value = sPitch;
      uniforms.uHeadRoll.value = sRoll;
      uniforms.uTorsoLean.value = sLean;
      uniforms.uBlink.value = blinkAmt;
      uniforms.uBrowLift.value = sBrow;
      uniforms.uSmile.value = sSmile;
      uniforms.uJawOpen.value = sJaw;
      uniforms.uMouthWidth.value = sWidth;
      uniforms.uMouthRound.value = sRound;
      uniforms.uGazeX.value = sGazeX;
      uniforms.uGazeY.value = sGazeY;
      uniforms.uGlowBoost.value = isSpeaking ? liveAmp * 0.8 : isListening ? fallbackAmp * 0.6 : 0;

      const targetAccent = isListening ? accentListen : isThinking ? accentThink : accentIdle;
      uniforms.uAccentColor.value.lerp(targetAccent, Math.min(1, dt * 6));

      // Subtle acoustic halo behind bust
      haloMat.color.copy(uniforms.uAccentColor.value);
      const haloOp = isSpeaking
        ? 0.24 + liveAmp * 0.34
        : isListening
          ? 0.28 + fallbackAmp * 0.28
          : isThinking
            ? 0.18 + 0.06 * Math.sin(elapsed * 2.5)
            : 0.1;
      haloMat.opacity = THREE.MathUtils.damp(haloMat.opacity, haloOp, 7, dt);
      const haloScale = 1 + (isSpeaking ? liveAmp * 0.06 : isListening ? fallbackAmp * 0.05 : breath * 0.01);
      haloMesh.scale.setScalar(THREE.MathUtils.damp(haloMesh.scale.x, haloScale, 8, dt));

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const handleResize = () => {
      if (disposed || !container) return;
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      applyCameraFraming(w, h);
      renderer.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointerRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerRef.current.y = Math.max(-1, Math.min(1, ny));
    };

    const handlePointerLeave = () => {
      pointerRef.current.x = 0;
      pointerRef.current.y = 0;
    };

    const handleClick = () => {
      greetingNodRef.current = 0.85;
    };

    container.addEventListener('pointermove', handlePointerMove);
    container.addEventListener('pointerleave', handlePointerLeave);
    container.addEventListener('click', handleClick);

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', handlePointerMove);
      container.removeEventListener('pointerleave', handlePointerLeave);
      container.removeEventListener('click', handleClick);

      for (const item of disposables) {
        try {
          item.dispose();
        } catch {
          // ignore
        }
      }
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglUnavailable) {
    return (
      <div
        className={`relative w-full h-full flex items-center justify-center bg-[#d5e4d6] overflow-hidden ${className}`}
      >
        <img
          src={gender === 'male' ? malePortraitUrl : femalePortraitUrl}
          alt={gender === 'male' ? 'Sahayak AI presenter' : 'Sahayak AI presenter'}
          className="h-full w-auto object-cover object-top"
        />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label={
        gender === 'male'
          ? 'Photorealistic 3D male AI presenter Sahayak with live lip-sync'
          : 'Photorealistic 3D female AI presenter Sahayak AI with live lip-sync'
      }
      className={`w-full h-full cursor-pointer ${className}`}
    />
  );
}
