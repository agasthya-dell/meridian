import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import {
  createConfiguredRenderer,
  detectSoftwareGl,
  disposeObject3D,
  scheduleAfterDraw,
} from '../three/webglUtils';

interface ScrollStage3DProps {
  page: 'innovations' | 'study-plan';
}

const _dummy = new THREE.Object3D();
const _pos = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _up = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();
const _color = new THREE.Color();

/**
 * Single continuous fixed Three.js WebGL world pinned behind the entire page.
 * Instead of repeating duplicate static background scenes per section, all
 * sculpted 3D forms travel, morph, rotate, and hand off seamlessly across
 * scroll progress with authentic photographic soft-focus depth-of-field blur.
 *
 * Interactive:
 * - Drag anywhere on open space to spin/tilt the active 3D sculpture with momentum.
 * - Move pointer to tilt lighting and ripple the silk wave / spring coil.
 * - Double-click to ease the active sculpture back to its resting choreography pose.
 */
export function ScrollStage3D({ page }: ScrollStage3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      36,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      48
    );
    camera.position.set(0, 0, 8.2);

    const renderer = createConfiguredRenderer(true, isSoftwareGl);
    // Disable ACES washout so electric-violet Cinema4D shading stays rich & moody
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setPixelRatio(1);

    // Authentic shallow-depth-of-field optical softness via scaled hardware bilinear buffer
    // Delivers creamy lens blur across every 3D curve with zero CSS filter CPU stalls.
    const BLUR_SCALE = isSoftwareGl ? 0.36 : 0.42;
    const applyBufferSize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(
        Math.max(180, Math.round(w * BLUR_SCALE)),
        Math.max(120, Math.round(h * BLUR_SCALE)),
        false
      );
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
    };
    applyBufferSize();
    container.appendChild(renderer.domElement);

    // =========================================================================
    // ACTOR 1 — Velvet Helical Turbine Torus (Hero -> travels across Stream)
    // =========================================================================
    const torusGroup = new THREE.Group();
    scene.add(torusGroup);

    const majorR = 2.02;
    const minorR = 0.88;
    const torusGeo = new THREE.TorusGeometry(
      majorR,
      minorR,
      isSoftwareGl ? 36 : 52,
      isSoftwareGl ? 144 : 220
    );

    const torusUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 1.0 },
      uLightTint: { value: 0.0 }, // 0 = deep midnight violet (hero/dark), 1 = airy crystal lavender (light)
      uPointer: { value: new THREE.Vector2(0, 0) },
    };

    const torusMat = new THREE.ShaderMaterial({
      uniforms: torusUniforms,
      transparent: true,
      depthWrite: true,
      vertexShader: `
        uniform float uTime;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        varying float vFlute;
        varying float vFront;

        void main() {
          vUv = uv;
          float theta = uv.x * 6.2831853;
          float phi = uv.y * 6.2831853;

          // Smooth organic swept helical turbine flutes (no harsh sawtooth teeth)
          float twist = sin(phi) * 0.42 + cos(phi) * 0.14;
          float wave = 0.5 + 0.5 * cos(theta * 30.0 + twist * 4.2 + uTime * 0.25);
          float smoothFlute = smoothstep(0.08, 0.92, wave);
          vFlute = smoothFlute;
          vFront = smoothstep(-0.4, 0.8, sin(phi));

          // Subtle organic physical radial swell along the blade crest (silky, never boxy)
          vec3 displaced = position + normal * ((smoothFlute - 0.5) * 0.105);
          // Gently flatten depth for Cinema4D broad lens-ring silhouette
          displaced.z *= 0.72;

          vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalView = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uLightTint;
        uniform vec2 uPointer;

        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewPos;
        varying float vFlute;
        varying float vFront;

        void main() {
          vec3 n = normalize(vNormalView);
          vec3 viewDir = normalize(vViewPos);

          vec3 lightDir = normalize(vec3(-0.55 + uPointer.x * 0.35, 0.55 - uPointer.y * 0.35, 0.82));
          vec3 rimDir = normalize(vec3(0.65, -0.45, 0.52));

          float diff = max(dot(n, lightDir), 0.0);
          float spec = pow(max(dot(n, normalize(lightDir + viewDir)), 0.0), 10.0);
          float rimSpec = pow(max(dot(n, normalize(rimDir + viewDir)), 0.0), 6.0);
          float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.1);

          // Rich CEMIAR midnight-indigo -> electric violet -> glowing periwinkle
          vec3 darkValley = mix(vec3(0.05, 0.02, 0.28), vec3(0.56, 0.50, 0.96), uLightTint);
          vec3 darkMid = mix(vec3(0.24, 0.14, 0.86), vec3(0.76, 0.72, 1.00), uLightTint);
          vec3 darkCrest = mix(vec3(0.54, 0.45, 1.00), vec3(0.95, 0.94, 1.00), uLightTint);

          float band = clamp(vFlute * 0.72 + diff * 0.32, 0.0, 1.0);
          vec3 col = mix(darkValley, darkMid, smoothstep(0.05, 0.58, band));
          col = mix(col, darkCrest, smoothstep(0.54, 0.98, band));

          // Luminous soft-focus studio glow along curved ribs
          vec3 glowTint = mix(vec3(0.56, 0.48, 1.0), vec3(0.96, 0.95, 1.0), uLightTint);
          col += glowTint * (spec * 0.48 + rimSpec * 0.26 + fresnel * 0.36);

          // Feather outer silhouette generously so edges dissolve organically (no harsh cutout)
          float edgeSoft = smoothstep(0.05, 0.44, max(dot(n, viewDir), 0.0));
          float alpha = uOpacity * mix(0.14, 1.0, edgeSoft) * mix(0.84, 1.0, uLightTint < 0.05 ? 1.0 : 0.72);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const mainTorus = new THREE.Mesh(torusGeo, torusMat);
    mainTorus.renderOrder = 2;
    torusGroup.add(mainTorus);

    // Seamless glowing velvety dome sitting inside the turbine aperture (zero seam gaps)
    const domeGeo = new THREE.CircleGeometry(majorR * 0.76, 64);
    const domeUniforms = {
      uOpacity: { value: 1.0 },
      uLightTint: { value: 0.0 },
    };
    const domeMat = new THREE.ShaderMaterial({
      uniforms: domeUniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uLightTint;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float core = smoothstep(1.0, 0.12, r);
          // Rich electric-violet glowing center matching CEMIAR Screenshot 1
          vec3 innerCol = vec3(0.44, 0.36, 0.96);
          vec3 outerCol = vec3(0.20, 0.12, 0.72);
          vec3 col = mix(outerCol, innerCol, smoothstep(0.9, 0.0, r));
          float alpha = core * uOpacity * (1.0 - uLightTint * 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const domeDisc = new THREE.Mesh(domeGeo, domeMat);
    domeDisc.position.z = -0.15;
    domeDisc.renderOrder = 1;
    torusGroup.add(domeDisc);

    // Ambient volumetric halo plane behind the hero turbine
    const haloGeo = new THREE.PlaneGeometry(11.5, 11.5);
    const haloUniforms = {
      uOpacity: { value: 1.0 },
      uLightTint: { value: 0.0 },
    };
    const haloMat = new THREE.ShaderMaterial({
      uniforms: haloUniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        uniform float uLightTint;
        varying vec2 vUv;
        void main() {
          float r = length(vUv - 0.5) * 2.0;
          float g = exp(-r * r * 3.4);
          vec3 col = vec3(0.32, 0.22, 0.92) * g * 0.85;
          gl_FragColor = vec4(col, g * uOpacity * (1.0 - uLightTint) * 0.72);
        }
      `,
    });
    const haloPlane = new THREE.Mesh(haloGeo, haloMat);
    haloPlane.position.z = -1.6;
    haloPlane.renderOrder = 0;
    torusGroup.add(haloPlane);

    // =========================================================================
    // ACTOR 2 — Flowing 3D Electric-Violet Silk Wave (Act 2 — Silk Band)
    // =========================================================================
    const silkGeo = new THREE.PlaneGeometry(18, 10, isSoftwareGl ? 52 : 84, isSoftwareGl ? 32 : 52);
    const silkUniforms = {
      uTime: { value: 0 },
      uOpacity: { value: 0.0 },
      uPointer: { value: new THREE.Vector2(0, 0) },
      uScroll: { value: 0 },
    };
    const silkMat = new THREE.ShaderMaterial({
      uniforms: silkUniforms,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: `
        uniform float uTime;
        uniform vec2 uPointer;
        uniform float uScroll;
        varying vec2 vUv;
        varying float vCrest;
        varying vec3 vNormalView;

        float waveFn(vec2 p, float t) {
          float diag = p.x * 0.42 + p.y * 0.86;
          float w1 = sin(diag * 1.38 - t * 0.65 + uScroll * 2.4) * 0.66;
          float w2 = sin(p.x * 0.72 - p.y * 1.18 + t * 0.48) * 0.44;
          float w3 = cos(p.y * 2.0 + sin(p.x * 0.48 + t * 0.35) * 1.3) * 0.26;
          vec2 ptr = uPointer * vec2(5.2, 2.8);
          float d = length(p - ptr);
          float rip = sin(d * 2.5 - t * 3.1) * exp(-d * 0.48) * 0.38;
          return w1 + w2 + w3 + rip;
        }

        void main() {
          vUv = uv;
          vec3 p = position;
          float h = waveFn(p.xy, uTime);
          p.z += h;
          float e = 0.09;
          vec3 n = normalize(vec3(h - waveFn(p.xy + vec2(e, 0.0), uTime), h - waveFn(p.xy + vec2(0.0, e), uTime), e * 1.15));
          vCrest = clamp(h * 0.56 + 0.5, 0.0, 1.0);
          vNormalView = normalize(normalMatrix * n);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vCrest;
        varying vec3 vNormalView;
        void main() {
          vec3 n = normalize(vNormalView);
          vec3 l1 = normalize(vec3(0.42, 0.72, 0.78));
          float diff = max(dot(n, l1), 0.0);
          float spec = pow(max(dot(n, normalize(l1 + vec3(0.0, 0.0, 1.0))), 0.0), 14.0);
          float ribbon = pow(max(dot(n, normalize(vec3(0.18, 0.85, 0.46))), 0.0), 8.0);

          vec3 cDeep = vec3(0.07, 0.03, 0.36);
          vec3 cMid = vec3(0.24, 0.14, 0.82);
          vec3 cGlow = vec3(0.48, 0.36, 1.0);
          vec3 cHigh = vec3(0.84, 0.80, 1.0);

          vec3 col = mix(cDeep, cMid, clamp(vCrest * 0.92, 0.0, 1.0));
          col = mix(col, cGlow, smoothstep(0.24, 0.82, diff + vCrest * 0.2));
          float rightGlow = smoothstep(0.08, 0.85, vUv.x);
          col += cHigh * (ribbon * 0.52 * (0.35 + 0.65 * rightGlow) + spec * 0.38);

          // Full-height soft luminous satin folds matching CEMIAR Silk Wave
          float vFade = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y);
          gl_FragColor = vec4(col, uOpacity * vFade);
        }
      `,
    });
    const silkMesh = new THREE.Mesh(silkGeo, silkMat);
    silkMesh.rotation.x = -0.3;
    silkMesh.position.set(0, 0, -0.8);
    silkMesh.renderOrder = 0;
    scene.add(silkMesh);

    // =========================================================================
    // ACTOR 3 — Sweeping 3D Ribbed Violet Spring Coil (Breakthroughs + Study Plan)
    // =========================================================================
    const coilGroup = new THREE.Group();
    scene.add(coilGroup);

    const coilCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8.2, 4.1, -1.2),
      new THREE.Vector3(-4.8, 0.9, 0.3),
      new THREE.Vector3(-1.8, -1.85, 0.7),
      new THREE.Vector3(1.1, -2.55, 0.2),
      new THREE.Vector3(3.6, -1.2, -0.4),
      new THREE.Vector3(5.8, 1.4, -1.3),
    ]);

    const RING_COUNT = isSoftwareGl ? 62 : 84;
    const ringGeo = new THREE.TorusGeometry(0.76, 0.16, 12, 32);
    const ringMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: true,
      emissive: 0x26148e,
      emissiveIntensity: 0.45,
    });
    const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, RING_COUNT);
    ringMesh.frustumCulled = false;
    ringMesh.renderOrder = 4;

    const cDeep = new THREE.Color(0x160868);
    const cMid = new THREE.Color(0x4f38e6);
    const cBright = new THREE.Color(0x887cff);
    for (let i = 0; i < RING_COUNT; i++) {
      const t = i / (RING_COUNT - 1);
      const ridge = 0.5 + 0.5 * Math.sin(i * 1.15);
      _color.copy(cDeep).lerp(cMid, 0.35 + ridge * 0.45).lerp(cBright, t * 0.18 * ridge);
      ringMesh.setColorAt(i, _color);
    }
    if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
    coilGroup.add(ringMesh);

    const coilSpineGeo = new THREE.TubeGeometry(coilCurve, 56, 0.4, 10, false);
    const coilSpineMat = new THREE.MeshBasicMaterial({
      color: 0x1a0b6e,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const coilSpine = new THREE.Mesh(coilSpineGeo, coilSpineMat);
    coilSpine.renderOrder = 3;
    coilGroup.add(coilSpine);

    const hemi = new THREE.HemisphereLight(0xd8d4ff, 0x1e0e7d, 1.4);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(-4, 5, 6);
    scene.add(key);

    const updateCoil = (time: number, ptrX: number, ptrY: number, scrollT: number) => {
      for (let i = 0; i < RING_COUNT; i++) {
        const u = i / (RING_COUNT - 1);
        coilCurve.getPointAt(u, _pos);
        coilCurve.getTangentAt(u, _tangent);

        const dist = Math.hypot(_pos.x - ptrX * 4.8, _pos.y - ptrY * 2.8);
        const flex = Math.exp(-dist * 0.5) * 0.42;
        _pos.y += Math.sin(u * Math.PI * 5 - time * 1.4 + scrollT * 4.0) * 0.08 + flex * 0.28;
        _pos.z += Math.cos(u * Math.PI * 4 - time * 1.0) * 0.12 + flex * 0.55;

        _quat.setFromUnitVectors(_up, _tangent.normalize());
        _dummy.position.copy(_pos);
        _dummy.quaternion.copy(_quat);
        _dummy.rotateZ(u * Math.PI * 3 + time * 0.5 + scrollT * 3.0);

        const s = 0.86 + Math.sin(u * Math.PI) * 0.34 + flex * 0.14;
        _dummy.scale.set(s, s * 1.12, s * 0.92);
        _dummy.updateMatrix();
        ringMesh.setMatrixAt(i, _dummy.matrix);
      }
      ringMesh.instanceMatrix.needsUpdate = true;
    };
    updateCoil(0, 0, 0, 0);

    // =========================================================================
    // Smooth Continuous Scroll + Drag Choreography Engine
    // =========================================================================
    const state = {
      isDragging: false,
      lastX: 0,
      lastY: 0,
      dragRotX: 0,
      dragRotY: 0,
      velX: 0,
      velY: 0,
      targetPtrX: 0,
      targetPtrY: 0,
      ptrX: 0,
      ptrY: 0,
      targetScroll: 0,
      smoothScroll: 0,
      scrollVel: 0,
      time: 0,
      // Smoothly damped DOM-aligned act weights
      heroW: 1,
      silkW: 0,
      coilW: 0,
      streamW: 0,
      streamProgress: 0,
      torusX: page === 'innovations' ? 2.32 : 2.1,
      torusY: -0.04,
      torusZ: 0,
      torusScale: page === 'innovations' ? 1.32 : 1.08,
      bgR: 8,
      bgG: 4,
      bgB: 36,
    };

    const onScroll = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      state.targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };

    // Measure how strongly a section overlaps the vertical viewport center (0..1)
    const measureSectionWeight = (selector: string): number => {
      const el = document.querySelector(selector);
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const center = vh * 0.5;
      const fadeZone = vh * 0.42;
      if (rect.bottom <= center - fadeZone || rect.top >= center + fadeZone) return 0;
      if (rect.top <= center && rect.bottom >= center) return 1;
      const dist = rect.top > center ? rect.top - center : center - rect.bottom;
      return smoothstep(fadeZone, 0, dist);
    };

    const measureStreamProgress = (): number => {
      const el = document.querySelector('[data-stage-act="stream"]');
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const vh = Math.max(1, window.innerHeight);
      const span = Math.max(1, rect.height - vh * 0.4);
      return Math.min(1, Math.max(0, (vh * 0.5 - rect.top) / span));
    };

    const onPointerDown = (e: PointerEvent) => {
      state.isDragging = true;
      state.lastX = e.clientX;
      state.lastY = e.clientY;
      state.velX = 0;
      state.velY = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      state.targetPtrX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      state.targetPtrY = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
      if (state.isDragging) {
        const dx = e.clientX - state.lastX;
        const dy = e.clientY - state.lastY;
        state.lastX = e.clientX;
        state.lastY = e.clientY;
        state.velY = dx * 0.008;
        state.velX = dy * 0.008;
        state.dragRotY += state.velY;
        state.dragRotX += state.velX;
      }
    };

    const onPointerUp = () => {
      state.isDragging = false;
    };

    const onDoubleClick = () => {
      state.dragRotX = 0;
      state.dragRotY = 0;
      state.velX = 0;
      state.velY = 0;
    };

    const smoothstep = (edge0: number, edge1: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
      return t * t * (3 - 2 * t);
    };

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      const prevScroll = state.smoothScroll;
      const damp = 1 - Math.exp(-5.0 * dt);
      state.ptrX += (state.targetPtrX - state.ptrX) * damp;
      state.ptrY += (state.targetPtrY - state.ptrY) * damp;
      state.smoothScroll = THREE.MathUtils.damp(state.smoothScroll, state.targetScroll, 5.2, dt);
      const rawVel = (state.smoothScroll - prevScroll) / dt;
      state.scrollVel = THREE.MathUtils.damp(state.scrollVel, THREE.MathUtils.clamp(rawVel, -0.6, 0.6), 6.0, dt);

      if (!state.isDragging) {
        state.dragRotX += state.velX;
        state.dragRotY += state.velY;
        const inertia = Math.exp(-3.2 * dt);
        state.velX *= inertia;
        state.velY *= inertia;
      }

      if (!reducedMotion) {
        state.time += dt;
      }

      const s = state.smoothScroll;
      const isNarrow = container.clientWidth < 768;

      if (page === 'innovations') {
        // Live DOM-aligned weights guarantee exact handoffs regardless of viewport or filter state
        const rawHero = measureSectionWeight('[data-stage-act="hero"]');
        const rawSilk = measureSectionWeight('[data-stage-act="silk"]');
        const rawCoil = measureSectionWeight('[data-stage-act="ribbon"]');
        const rawStream = measureSectionWeight('[data-stage-act="stream"]');

        // Faster crisp damping so switching acts feels snappy and leaves zero stale overlap
        const wDamp = 10.5;
        state.heroW = THREE.MathUtils.damp(state.heroW, rawHero, wDamp, dt);
        state.silkW = THREE.MathUtils.damp(state.silkW, rawSilk, wDamp, dt);
        state.coilW = THREE.MathUtils.damp(state.coilW, rawCoil, wDamp, dt);
        state.streamW = THREE.MathUtils.damp(state.streamW, rawStream, wDamp, dt);
        const rawStreamProg = measureStreamProgress();
        state.streamProgress = THREE.MathUtils.damp(state.streamProgress, rawStreamProg, 6.0, dt);

        const heroW = state.heroW;
        const silkW = state.silkW;
        const coilW = state.coilW;
        const streamW = state.streamW;
        const streamPhase = state.streamProgress;

        // Smoothly morph stage background color across acts (#080424 -> #120752 -> #f5f5f9 -> #fafafe)
        const totalBg = Math.max(0.001, heroW + silkW + coilW + streamW);
        const targetBgR = (heroW * 8 + silkW * 18 + coilW * 245 + streamW * 250) / totalBg;
        const targetBgG = (heroW * 4 + silkW * 7 + coilW * 245 + streamW * 250) / totalBg;
        const targetBgB = (heroW * 36 + silkW * 82 + coilW * 249 + streamW * 254) / totalBg;
        state.bgR = THREE.MathUtils.damp(state.bgR, targetBgR, 10.5, dt);
        state.bgG = THREE.MathUtils.damp(state.bgG, targetBgG, 10.5, dt);
        state.bgB = THREE.MathUtils.damp(state.bgB, targetBgB, 10.5, dt);
        container.style.backgroundColor = `rgb(${Math.round(state.bgR)}, ${Math.round(state.bgG)}, ${Math.round(state.bgB)})`;

        // Graceful lateral choreography across Innovations 01–08 with zero cloned canvases
        const sweepX = Math.sin(streamPhase * Math.PI * 3.5 + Math.PI * 0.5) * (isNarrow ? 1.0 : 2.85);
        const sweepY = Math.cos(streamPhase * Math.PI * 3.5) * 0.62;
        const streamTint = 0.5 + 0.5 * Math.cos(streamPhase * Math.PI * 7.0);

        const blendSum = Math.max(0.001, heroW + streamW);
        const goalX =
          (heroW * (isNarrow ? 0.4 : 2.34) + streamW * sweepX) / blendSum +
          state.ptrX * 0.22;
        const goalY =
          (heroW * (isNarrow ? 0.26 : -0.02) + streamW * sweepY) / blendSum -
          state.ptrY * 0.14 -
          state.scrollVel * 0.55;
        const goalZ = -(streamW / blendSum) * 0.55 - silkW * 1.4;
        const goalScale =
          (heroW * (isNarrow ? 0.96 : 1.32) + streamW * (isNarrow ? 0.85 : 1.15)) / blendSum;

        // Exponentially smooth torus motion so transitions glide like silk
        state.torusX = THREE.MathUtils.damp(state.torusX, goalX, 5.2, dt);
        state.torusY = THREE.MathUtils.damp(state.torusY, goalY, 5.2, dt);
        state.torusZ = THREE.MathUtils.damp(state.torusZ, goalZ, 5.2, dt);
        state.torusScale = THREE.MathUtils.damp(state.torusScale, Math.max(0.25, goalScale), 5.0, dt);

        torusGroup.position.set(state.torusX, state.torusY, state.torusZ);
        torusGroup.scale.setScalar(state.torusScale);
        torusGroup.rotation.x =
          -0.18 +
          streamW * streamPhase * Math.PI * 1.35 +
          state.ptrY * 0.2 +
          state.scrollVel * 0.45 +
          state.dragRotX;
        torusGroup.rotation.y =
          -0.36 +
          streamW * Math.sin(streamPhase * Math.PI * 3.0) * 0.68 +
          state.ptrX * 0.26 +
          state.dragRotY;
        mainTorus.rotation.z = state.time * 0.18 + s * Math.PI * 1.65;

        // Strict single-actor dominance so fading actors never clip each other in the depth buffer
        const midSuppress = Math.max(silkW, coilW);
        const torusAlpha = Math.max(heroW, streamW * 0.86) * (1 - smoothstep(0.08, 0.42, midSuppress));
        torusGroup.visible = torusAlpha > 0.04;
        torusMat.depthWrite = torusAlpha > 0.82 && midSuppress < 0.05;
        torusUniforms.uTime.value = state.time;
        torusUniforms.uOpacity.value = torusAlpha;
        torusUniforms.uLightTint.value = streamW * (0.24 + streamTint * 0.66);
        torusUniforms.uPointer.value.set(state.ptrX, state.ptrY);
        const domeAlpha = heroW * (1 - smoothstep(0.05, 0.35, midSuppress));
        domeDisc.visible = domeAlpha > 0.02;
        domeUniforms.uOpacity.value = domeAlpha;
        domeUniforms.uLightTint.value = streamW;
        haloPlane.visible = domeAlpha > 0.02;
        haloUniforms.uOpacity.value = domeAlpha;
        haloUniforms.uLightTint.value = streamW;

        // Silk Wave Actor — vividly fills Act 2
        const silkAlpha = Math.min(1, silkW * 1.12) * (1 - smoothstep(0.55, 0.95, coilW));
        silkMesh.visible = silkAlpha > 0.04;
        silkUniforms.uTime.value = state.time;
        silkUniforms.uOpacity.value = silkAlpha;
        silkUniforms.uPointer.value.set(state.ptrX, state.ptrY);
        silkUniforms.uScroll.value = s;
        silkMesh.rotation.y = state.ptrX * 0.07 + state.dragRotY * 0.2;
        silkMesh.position.y = state.scrollVel * -0.45;

        // Ribbed Violet Coil Actor — bold sweep across Act 3 Breakthroughs (clean crisp #f5f5f9)
        const coilAlpha = Math.min(1, coilW * 1.15);
        coilGroup.visible = coilAlpha > 0.06;
        ringMat.opacity = coilAlpha;
        ringMat.depthWrite = coilAlpha > 0.82 && torusAlpha < 0.08;
        coilSpineMat.opacity = Math.min(0.95, coilAlpha * 0.95);
        coilGroup.position.y = THREE.MathUtils.damp(coilGroup.position.y, -0.05 - state.scrollVel * 0.65, 5.6, dt);
        coilGroup.rotation.x = state.ptrY * 0.08 + state.dragRotX * 0.35;
        coilGroup.rotation.y = state.ptrX * 0.12 + state.dragRotY * 0.35;
        if (coilGroup.visible) {
          updateCoil(state.time, state.ptrX, state.ptrY, s);
        }
      } else {
        // Study Plan: clean handoff between Hero turbine torus and sweeping diagonal coil (zero depth clash)
        const rawHero = measureSectionWeight('[data-stage-act="hero"]');
        state.heroW = THREE.MathUtils.damp(state.heroW, rawHero, 9.0, dt);
        const heroW = state.heroW;
        const coilW = Math.max(0, 1 - smoothstep(0.35, 0.85, heroW));

        const targetBgR = heroW * 8 + (1 - heroW) * 246;
        const targetBgG = heroW * 4 + (1 - heroW) * 246;
        const targetBgB = heroW * 36 + (1 - heroW) * 252;
        state.bgR = THREE.MathUtils.damp(state.bgR, targetBgR, 8.5, dt);
        state.bgG = THREE.MathUtils.damp(state.bgG, targetBgG, 8.5, dt);
        state.bgB = THREE.MathUtils.damp(state.bgB, targetBgB, 8.5, dt);
        container.style.backgroundColor = `rgb(${Math.round(state.bgR)}, ${Math.round(state.bgG)}, ${Math.round(state.bgB)})`;

        torusGroup.visible = heroW > 0.05;
        torusMat.depthWrite = heroW > 0.85;
        torusGroup.position.set((isNarrow ? 0.3 : 2.15) - s * 1.4, (isNarrow ? 0.28 : 0.04) + s * 0.7, 0);
        torusGroup.scale.setScalar(isNarrow ? 0.88 : 1.16);
        torusGroup.rotation.x = -0.18 + state.ptrY * 0.2 + state.dragRotX + s * 0.55;
        torusGroup.rotation.y = -0.34 + state.ptrX * 0.24 + state.dragRotY;
        mainTorus.rotation.z = state.time * 0.18 + s * Math.PI;
        torusUniforms.uTime.value = state.time;
        torusUniforms.uOpacity.value = heroW;
        torusUniforms.uLightTint.value = 0;
        domeDisc.visible = heroW > 0.05;
        domeUniforms.uOpacity.value = heroW;
        haloPlane.visible = heroW > 0.05;
        haloUniforms.uOpacity.value = heroW;

        silkMesh.visible = false;

        coilGroup.visible = coilW > 0.05;
        ringMat.opacity = coilW * 0.58;
        ringMat.depthWrite = coilW > 0.85 && heroW < 0.05;
        coilSpineMat.opacity = coilW * 0.48;
        coilGroup.position.y = (0.5 - s) * 1.6 - state.scrollVel * 0.5;
        coilGroup.rotation.z = -0.25 + s * 0.45;
        coilGroup.rotation.x = state.ptrY * 0.08 + state.dragRotX * 0.25;
        coilGroup.rotation.y = state.ptrX * 0.1 + state.dragRotY * 0.25;
        if (coilGroup.visible) {
          updateCoil(state.time, state.ptrX, state.ptrY, s);
        }
      }

      renderer.render(scene, camera);

      if (reducedMotion) return;
      if (isSoftwareGl) {
        scheduleAfterDraw(
          renderer,
          () => {
            rafId = window.requestAnimationFrame(renderFrame);
          },
          (id) => {
            timerId = id;
          }
        );
      } else {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    onScroll();
    renderFrame(performance.now());

    window.addEventListener('resize', applyBufferSize, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointerdown', onPointerDown);
    container.addEventListener('dblclick', onDoubleClick);

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      window.removeEventListener('resize', applyBufferSize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('dblclick', onDoubleClick);
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [page]);

  return (
    <div
      ref={mountRef}
      data-testid="scroll-stage-3d"
      className="fixed inset-0 z-0 h-screen w-screen overflow-hidden cursor-grab active:cursor-grabbing touch-none"
      title="Scroll to choreograph the 3D scene · Drag anywhere to spin · Double-click to reset"
    />
  );
}
