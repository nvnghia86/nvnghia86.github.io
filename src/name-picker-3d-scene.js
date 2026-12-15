import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateTorus } from '@babylonjs/core/Meshes/Builders/torusBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { CreateDisc } from '@babylonjs/core/Meshes/Builders/discBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import '@babylonjs/core/Culling/ray';
import { renderScale } from './ufo-render-quality';

const PALETTE = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#f43f5e',
];

function seededNoise(seed) {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function roundBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

/**
 * Full Babylon.js WebGL 3D Engine + HTML5 2D Canvas Projected Label & Sparkle Layer
 * supporting all 5 classroom name-picker games:
 * - 'wheel'        : 3D Prize Wheel with LED chasing bulbs & spring-physics clapper
 * - 'duck-race'    : 3D River Duck Race with waving water, buoys, flapping 3D ducks & finish arch
 * - 'claw-machine' : 3D Neon Arcade Claw Cabinet with moving rail, 3-prong mechanical claw & Gacha capsules
 * - 'slot-machine' : 3D Jackpot Machine with 3 rotating cylindrical reels & animated pull lever
 * - 'mystery-box'  : 3D Interactive Treasure Gift Boxes with hinged lids, picking & light beams
 */
export async function createArcade3dScene(
  canvas,
  {
    overlayCanvas,
    initialMode = 'wheel',
    onComplete,
    onTick,
    onClawGrab,
    onInteract,
    onFailure,
  }
) {
  const engine = new Engine(
    canvas,
    true,
    {
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
      antialias: true,
    },
    false
  );

  let overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d', { alpha: true }) : null;
  let scene = new Scene(engine);
  let disposed = false;
  let mode = initialMode;
  let students = [];
  let mission = null;
  let animElapsed = 0;
  let animDuration = 3.8;
  let reducedMotion = false;
  let quality = 'auto';
  let capturedIds = new Set();
  let tappedBoxIndex = null;
  let lastTickIndex = -1;
  let clawCuePlayed = false;
  let clock = 0;
  let lastFrameTime = performance.now();

  let viewport = null;
  let widthRatio = 1;
  let heightRatio = 1;
  let activeBuilder = null;

  const tempProjected = new Vector3();

  function projectToOverlay(worldPos) {
    if (!viewport || !scene?.activeCamera) return null;
    Vector3.ProjectToRef(worldPos, Matrix.IdentityReadOnly, scene.getTransformMatrix(), viewport, tempProjected);
    return {
      x: tempProjected.x * widthRatio,
      y: tempProjected.y * heightRatio,
      z: tempProjected.z,
    };
  }

  function resize() {
    if (disposed) return;
    const w = Math.max(1, canvas.clientWidth || 640);
    const h = Math.max(1, canvas.clientHeight || 440);
    const scale = renderScale(w, h, quality, 1);
    if (Math.abs(engine.getHardwareScalingLevel() - scale) > 0.02) {
      engine.setHardwareScalingLevel(scale);
    }
    engine.resize();
    if (scene?.activeCamera) {
      viewport = scene.activeCamera.viewport.toGlobal(engine.getRenderWidth(), engine.getRenderHeight());
    }
    widthRatio = w / Math.max(1, engine.getRenderWidth());
    heightRatio = h / Math.max(1, engine.getRenderHeight());
    if (overlayCanvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      overlayCanvas.width = Math.round(w * dpr);
      overlayCanvas.height = Math.round(h * dpr);
      overlayCtx = overlayCanvas.getContext('2d', { alpha: true });
      if (overlayCtx) overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function clearSceneAndBuild() {
    if (disposed) return;
    if (activeBuilder?.dispose) activeBuilder.dispose();
    scene.dispose();

    scene = new Scene(engine);
    scene.clearColor = new Color4(0, 0, 0, 0);

    const camera = new FreeCamera('arcade-cam', new Vector3(0, 3.2, -13), scene);
    camera.setTarget(new Vector3(0, 0.2, 0));
    camera.fov = 0.72;
    camera.minZ = 0.2;
    camera.maxZ = 120;

    const hemi = new HemisphericLight('hemi', new Vector3(0, 1, -0.35), scene);
    hemi.intensity = 0.92;
    hemi.groundColor = new Color3(0.18, 0.22, 0.34);

    const keyLight = new DirectionalLight('key', new Vector3(-0.35, -0.8, 0.65), scene);
    keyLight.intensity = 0.85;

    const mats = new Map();
    const textures = [];

    function makeMat(colorHex, { glow = 0, alpha = 1, specular = 0.25 } = {}) {
      const k = `${colorHex}:${glow}:${alpha}:${specular}`;
      if (mats.has(k)) return mats.get(k);
      const m = new StandardMaterial(k, scene);
      m.diffuseColor = Color3.FromHexString(colorHex);
      m.emissiveColor = m.diffuseColor.scale(glow);
      m.specularColor = new Color3(specular, specular, specular);
      m.alpha = alpha;
      mats.set(k, m);
      return m;
    }

    function registerTexture(tex) {
      textures.push(tex);
      return tex;
    }

    const roster = students.length > 0 ? students : [{ studentId: 'empty', nickname: '—' }];

    // =========================================================================
    // 1. 3D WHEEL OF NAMES
    // =========================================================================
    if (mode === 'wheel') {
      camera.position.set(0, 0.4, -10.8);
      camera.setTarget(new Vector3(0, 0.1, 0));

      const stand = CreateCylinder('wheel-stand', { diameterTop: 0.7, diameterBottom: 2.2, height: 4.4, tessellation: 24 }, scene);
      stand.position.set(0, -2.5, 0.8);
      stand.material = makeMat('#334155', { glow: 0.1, specular: 0.5 });

      const wheelGroup = new TransformNode('wheel-group', scene);
      wheelGroup.position.set(0, 0.1, 0);
      wheelGroup.rotation.x = -0.14; // cinematic slight 3D tilt

      // 3D metallic backing drum
      const drum = CreateCylinder('wheel-drum', { diameter: 7.5, height: 0.46, tessellation: 64 }, scene);
      drum.parent = wheelGroup;
      drum.rotation.x = Math.PI / 2;
      drum.material = makeMat('#1e293b', { glow: 0.08, specular: 0.55 });

      // Golden torus rim
      const outerRim = CreateTorus('wheel-rim', { diameter: 7.55, thickness: 0.28, tessellation: 64 }, scene);
      outerRim.parent = wheelGroup;
      outerRim.position.z = -0.22;
      outerRim.material = makeMat('#facc15', { glow: 0.35, specular: 0.7 });

      // DynamicTexture front wheel face (Plane flush on front of drum)
      const wheelSize = 1024;
      const wheelTex = registerTexture(new DynamicTexture('wheel-face-tex', { width: wheelSize, height: wheelSize }, scene, true));
      wheelTex.hasAlpha = true;
      const wCtx = wheelTex.getContext();
      const cx = wheelSize / 2;
      const cy = wheelSize / 2;
      const rad = wheelSize / 2 - 14;
      const slice = (Math.PI * 2) / roster.length;

      wCtx.clearRect(0, 0, wheelSize, wheelSize);
      roster.forEach((st, idx) => {
        const startA = idx * slice;
        const endA = startA + slice;
        wCtx.beginPath();
        wCtx.moveTo(cx, cy);
        wCtx.arc(cx, cy, rad, startA, endA);
        wCtx.closePath();
        wCtx.fillStyle = PALETTE[idx % PALETTE.length];
        wCtx.fill();
        wCtx.lineWidth = 4;
        wCtx.strokeStyle = 'rgba(255,255,255,0.85)';
        wCtx.stroke();

        wCtx.save();
        wCtx.translate(cx, cy);
        wCtx.rotate(startA + slice / 2);
        wCtx.textAlign = 'right';
        wCtx.textBaseline = 'middle';
        wCtx.fillStyle = '#ffffff';
        wCtx.shadowColor = 'rgba(0,0,0,0.45)';
        wCtx.shadowBlur = 6;
        const fSize = roster.length > 26 ? 24 : roster.length > 16 ? 30 : 38;
        wCtx.font = `800 ${fSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
        wCtx.fillText(String(st.nickname || '').slice(0, 18), rad - 36, 0);
        wCtx.restore();
      });
      wheelTex.update();

      const faceMat = new StandardMaterial('wheel-face-mat', scene);
      faceMat.diffuseTexture = wheelTex;
      faceMat.emissiveTexture = wheelTex;
      faceMat.emissiveColor = new Color3(0.28, 0.28, 0.28);
      faceMat.useAlphaFromDiffuseTexture = true;
      faceMat.specularColor = new Color3(0.2, 0.2, 0.2);

      const facePlane = CreatePlane('wheel-face', { size: 7.45 }, scene);
      facePlane.parent = wheelGroup;
      facePlane.position.z = -0.245;
      facePlane.material = faceMat;
      facePlane.isPickable = true;

      // 24 glowing chasing LED bulbs around rim
      const bulbs = [];
      const bulbMatA = makeMat('#fef08a', { glow: 1.0 });
      const bulbMatB = makeMat('#fb923c', { glow: 0.25 });
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const bulb = CreateSphere(`bulb-${i}`, { diameter: 0.22, segments: 10 }, scene);
        bulb.parent = wheelGroup;
        bulb.position.set(Math.cos(a) * 3.78, Math.sin(a) * 3.78, -0.32);
        bulb.material = i % 2 ? bulbMatA : bulbMatB;
        bulbs.push(bulb);
      }

      // 3D Center Hub Button ("QUAY")
      const hubTex = registerTexture(new DynamicTexture('hub-tex', { width: 256, height: 256 }, scene, true));
      const hCtx = hubTex.getContext();
      hCtx.fillStyle = '#dc2626';
      hCtx.fillRect(0, 0, 256, 256);
      hCtx.beginPath();
      hCtx.arc(128, 128, 114, 0, Math.PI * 2);
      hCtx.fillStyle = '#f97316';
      hCtx.fill();
      hCtx.lineWidth = 10;
      hCtx.strokeStyle = '#ffffff';
      hCtx.stroke();
      hCtx.fillStyle = '#ffffff';
      hCtx.font = '900 54px "Plus Jakarta Sans", system-ui, sans-serif';
      hCtx.textAlign = 'center';
      hCtx.textBaseline = 'middle';
      hCtx.fillText('QUAY', 128, 130);
      hubTex.update();

      const hub = CreateCylinder('wheel-hub', { diameter: 1.38, height: 0.36, tessellation: 32 }, scene);
      hub.parent = wheelGroup;
      hub.rotation.x = Math.PI / 2;
      hub.position.z = -0.38;
      hub.material = makeMat('#f97316', { glow: 0.3, specular: 0.7 });
      hub.isPickable = true;

      const hubCap = CreateDisc('wheel-hub-cap', { radius: 0.65, tessellation: 32 }, scene);
      hubCap.parent = wheelGroup;
      hubCap.position.z = -0.57;
      const hubMat = new StandardMaterial('hub-mat', scene);
      hubMat.diffuseTexture = hubTex;
      hubMat.emissiveTexture = hubTex;
      hubMat.emissiveColor = new Color3(0.35, 0.35, 0.35);
      hubCap.material = hubMat;
      hubCap.isPickable = true;

      // Top 3D Spring Clapper Pointer
      const pointerNode = new TransformNode('wheel-pointer', scene);
      pointerNode.position.set(0, 4.05, -0.45);
      const pointerCone = CreateCylinder('pointer-cone', { diameterTop: 0.56, diameterBottom: 0.04, height: 0.85, tessellation: 16 }, scene);
      pointerCone.parent = pointerNode;
      pointerCone.position.y = -0.25;
      pointerCone.material = makeMat('#fde047', { glow: 0.55, specular: 0.8 });

      const rimLight = new PointLight('wheel-spot', new Vector3(0, 1.5, -5.5), scene);
      rimLight.diffuse = Color3.FromHexString('#fde68a');
      rimLight.intensity = 1.25;

      const pointerObs = scene.onBeforeRenderObservable;
      const pickObs = scene.onPointerObservable.add(info => {
        if (info.type === 1 && !mission) {
          const picked = info.pickInfo?.pickedMesh;
          if (picked && (picked === hub || picked === hubCap || picked === facePlane)) {
            onInteract?.({ type: 'wheel-spin' });
          }
        }
      });

      let startAngle = 0;
      let targetAngle = 0;
      let currentAngle = 0;

      activeBuilder = {
        onMissionStart(nextMission) {
          startAngle = currentAngle;
          const winnerId = nextMission.winnerIds?.[0];
          const winnerIdx = Math.max(0, roster.findIndex(s => s.studentId === winnerId));
          const sliceCenter = winnerIdx * slice + slice / 2;
          // World angle of slice center = -sliceCenter + rotZ. We want it at +PI/2 (12 o'clock)
          const targetMod = ((Math.PI / 2 + sliceCenter) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
          const curMod = ((startAngle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const deltaMod = (targetMod - curMod + Math.PI * 2) % (Math.PI * 2);
          targetAngle = startAngle + Math.PI * 2 * 6 + deltaMod;
          lastTickIndex = -1;
        },
        update(dt, p) {
          // Animate chasing bulbs
          const chase = Math.floor(clock * (mission ? 16 : 5));
          bulbs.forEach((b, i) => {
            b.material = (i + chase) % 3 === 0 ? bulbMatA : bulbMatB;
          });

          if (mission) {
            const eased = 1 - Math.pow(1 - p, 3.5);
            currentAngle = startAngle + (targetAngle - startAngle) * eased;
            const tickIdx = Math.floor(currentAngle / slice);
            if (tickIdx !== lastTickIndex && p < 0.98) {
              lastTickIndex = tickIdx;
              onTick?.();
              pointerNode.rotation.z = -0.35;
            }
            // Dramatic slight camera zoom as wheel slows down
            camera.position.z = -10.8 + Math.sin(p * Math.PI) * 1.1;
          } else {
            currentAngle += dt * (reducedMotion ? 0 : 0.14);
            camera.position.z = camera.position.z + (-10.8 - camera.position.z) * Math.min(1, dt * 4);
          }

          wheelGroup.rotation.z = currentAngle;
          pointerNode.rotation.z *= Math.pow(0.84, dt * 60);
        },
        dispose() {
          scene.onPointerObservable.remove(pickObs);
          void pointerObs;
          textures.forEach(t => t.dispose());
          mats.forEach(m => m.dispose());
        },
      };
    }

    // =========================================================================
    // 2. 3D RIVER DUCK RACE
    // =========================================================================
    else if (mode === 'duck-race') {
      camera.position.set(0, 6.6, -13.5);
      camera.setTarget(new Vector3(0, 0.3, 0));

      // Sparkling 3D Riverbed
      const waterTex = registerTexture(new DynamicTexture('water-tex', { width: 512, height: 512 }, scene, true));
      const wtCtx = waterTex.getContext();
      wtCtx.fillStyle = '#0284c7';
      wtCtx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 28; i++) {
        wtCtx.fillStyle = i % 2 ? 'rgba(125,211,252,0.28)' : 'rgba(186,230,253,0.18)';
        wtCtx.fillRect((i * 47) % 480, (i * 23) % 490, 86, 12);
      }
      waterTex.update();
      waterTex.wrapU = 1;
      waterTex.wrapV = 1;

      const waterMat = new StandardMaterial('water-mat', scene);
      waterMat.diffuseTexture = waterTex;
      waterMat.emissiveColor = new Color3(0.06, 0.25, 0.4);
      waterMat.specularColor = new Color3(0.65, 0.8, 0.95);

      const river = CreateBox('river', { width: 22, height: 0.3, depth: 11.5 }, scene);
      river.position.set(0, -0.35, 0);
      river.material = waterMat;

      // Green riverbanks top & bottom
      const bankMat = makeMat('#16a34a', { glow: 0.08 });
      for (const zPos of [-6.1, 6.1]) {
        const bank = CreateBox('bank', { width: 23, height: 0.6, depth: 1.4 }, scene);
        bank.position.set(0, -0.1, zPos);
        bank.material = bankMat;
      }

      // Checkered 3D Finish Arch on right (x = +7.4)
      const finishTex = registerTexture(new DynamicTexture('finish-tex', { width: 256, height: 64 }, scene, true));
      const fCtx = finishTex.getContext();
      for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 12; c++) {
          fCtx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          fCtx.fillRect(c * 22, r * 32, 22, 32);
        }
      }
      finishTex.update();
      const finishMat = new StandardMaterial('finish-mat', scene);
      finishMat.diffuseTexture = finishTex;
      finishMat.emissiveTexture = finishTex;
      finishMat.emissiveColor = new Color3(0.3, 0.3, 0.3);

      const pillarMat = makeMat('#facc15', { glow: 0.25 });
      for (const zPos of [-5.2, 5.2]) {
        const post = CreateCylinder('arch-post', { diameter: 0.32, height: 3.4, tessellation: 14 }, scene);
        post.position.set(7.4, 1.5, zPos);
        post.material = pillarMat;
      }
      const banner = CreateBox('arch-banner', { width: 0.35, height: 0.9, depth: 10.8 }, scene);
      banner.position.set(7.4, 3.0, 0);
      banner.material = finishMat;

      // Select up to 14 ducks (always keeping mission winners / captured winners!)
      const visibleDucks = (() => {
        const important = new Set([...(mission?.winnerIds || []), ...capturedIds]);
        if (roster.length <= 14) return roster;
        const prio = roster.filter(s => important.has(s.studentId));
        const rest = roster.filter(s => !important.has(s.studentId)).slice(0, Math.max(0, 14 - prio.length));
        return [...prio, ...rest];
      })();

      const duckYellow = makeMat('#facc15', { glow: 0.22, specular: 0.5 });
      const duckOrange = makeMat('#f97316', { glow: 0.2 });
      const duckWhite = makeMat('#ffffff', { glow: 0.3 });
      const duckEye = makeMat('#0f172a');
      const wakeMat = makeMat('#e0f2fe', { glow: 0.7, alpha: 0.75 });

      const ducks = visibleDucks.map((student, idx) => {
        const count = visibleDucks.length;
        const z = count === 1 ? 0 : -4.4 + (idx / (count - 1)) * 8.8;
        const root = new TransformNode(`duck-${idx}`, scene);
        root.position.set(-7.6, 0.12, z);

        const body = CreateSphere('duck-body', { diameter: 0.85, segments: 12 }, scene);
        body.parent = root;
        body.scaling.set(1.32, 0.82, 0.95);
        body.material = idx % 4 === 1 ? makeMat('#fef08a', { glow: 0.22 }) : duckYellow;

        const head = CreateSphere('duck-head', { diameter: 0.56, segments: 12 }, scene);
        head.parent = root;
        head.position.set(0.45, 0.45, 0);
        head.material = body.material;

        const beak = CreateCylinder('duck-beak', { diameterTop: 0.12, diameterBottom: 0.26, height: 0.32, tessellation: 10 }, scene);
        beak.parent = root;
        beak.rotation.z = -Math.PI / 2;
        beak.position.set(0.78, 0.38, 0);
        beak.material = duckOrange;

        const eye = CreateSphere('duck-eye', { diameter: 0.1, segments: 8 }, scene);
        eye.parent = root;
        eye.position.set(0.58, 0.54, -0.22);
        eye.material = duckEye;

        const wingL = CreateSphere('wing-l', { diameter: 0.42, segments: 8 }, scene);
        wingL.parent = root;
        wingL.scaling.set(1.1, 0.4, 0.7);
        wingL.position.set(-0.05, 0.14, -0.4);
        wingL.material = duckWhite;

        const wake = CreateDisc('duck-wake', { radius: 0.32, tessellation: 14 }, scene);
        wake.parent = root;
        wake.rotation.x = Math.PI / 2;
        wake.position.set(-0.75, -0.05, 0);
        wake.material = wakeMat;

        return {
          student,
          idx,
          z,
          root,
          wingL,
          wake,
          anchor: new Vector3(0, 1.05, 0),
        };
      });

      activeBuilder = {
        update(dt, p) {
          waterTex.uOffset -= dt * 0.22;
          waterTex.vOffset += Math.sin(clock) * dt * 0.03;

          const winIds = mission?.winnerIds || [];
          let leadX = -4;

          ducks.forEach(d => {
            const rank = winIds.indexOf(d.student.studentId);
            const isWin = rank !== -1;
            const nA = seededNoise((mission?.id || 1) * 29 + d.idx * 7);
            const nB = seededNoise((mission?.id || 1) * 19 + d.idx * 11);

            let x = -7.6;
            if (mission) {
              const surge = Math.sin(p * Math.PI) * (isWin ? 1.4 * nA : 2.8 * nB);
              const finishX = isWin ? 7.2 - rank * 0.55 : 2.2 + nA * 3.8;
              x = clamp(-7.6 + p * (finishX - -7.6) + surge, -7.8, 7.6);
            } else if (capturedIds.has(d.student.studentId)) {
              x = 7.2;
            }
            if (x > leadX) leadX = x;

            d.root.position.set(x, 0.1 + Math.sin(clock * 5.5 + d.idx) * 0.08, d.z);
            d.root.rotation.z = Math.sin(clock * 8 + d.idx) * (mission ? 0.11 : 0.04);
            d.wingL.rotation.x = Math.sin(clock * (mission ? 18 : 4) + d.idx) * 0.45;
            d.wake.scaling.setAll(mission ? 0.9 + Math.sin(clock * 14 + d.idx) * 0.35 : 0.45);
          });

          const camX = mission ? clamp(leadX * 0.22, -1.5, 2.2) : 0;
          camera.position.x += (camX - camera.position.x) * Math.min(1, dt * 3);
        },
        drawOverlay(ctx) {
          if (!ctx) return;
          for (const d of ducks) {
            const pos = projectToOverlay(d.root.position.add(d.anchor));
            if (!pos) continue;
            const isWin = !mission && capturedIds.has(d.student.studentId);
            ctx.save();
            ctx.font = '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
            const text = String(d.student.nickname || '').slice(0, 18);
            const tw = ctx.measureText(text).width + 16;
            ctx.fillStyle = isWin ? '#facc15' : 'rgba(15, 23, 42, 0.84)';
            roundBox(ctx, pos.x - tw / 2, pos.y - 12, tw, 22, 11);
            ctx.fillStyle = isWin ? '#0f172a' : '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, pos.x, pos.y - 1);
            ctx.restore();
          }
        },
        dispose() {
          textures.forEach(t => t.dispose());
          mats.forEach(m => m.dispose());
        },
      };
    }

    // =========================================================================
    // 3. 3D NEON ARCADE CLAW MACHINE
    // =========================================================================
    else if (mode === 'claw-machine') {
      camera.position.set(0, 2.8, -11.6);
      camera.setTarget(new Vector3(0, 0.3, 0));

      const neonPink = makeMat('#ec4899', { glow: 0.75 });
      const neonCyan = makeMat('#06b6d4', { glow: 0.65 });
      const metalDark = makeMat('#1e293b', { glow: 0.1, specular: 0.5 });
      const glassMat = makeMat('#bae6fd', { glow: 0.15, alpha: 0.12 });

      // Cabinet Base & Top
      const base = CreateBox('claw-base', { width: 9.4, height: 1.2, depth: 5.2 }, scene);
      base.position.set(0, -2.7, 0);
      base.material = metalDark;

      const topFrame = CreateBox('claw-top', { width: 9.6, height: 0.7, depth: 5.4 }, scene);
      topFrame.position.set(0, 3.7, 0);
      topFrame.material = neonPink;

      // 4 Neon corner pillars
      for (const [px, pz] of [[-4.5, -2.4], [4.5, -2.4], [-4.5, 2.4], [4.5, 2.4]]) {
        const col = CreateCylinder('pillar', { diameter: 0.34, height: 6.2, tessellation: 12 }, scene);
        col.position.set(px, 0.5, pz);
        col.material = px < 0 ? neonCyan : neonPink;
      }

      // Back wall & subtle front glass
      const backWall = CreatePlane('back-glass', { width: 8.9, height: 5.9 }, scene);
      backWall.position.set(0, 0.5, 2.45);
      backWall.material = makeMat('#311042', { glow: 0.2 });

      const frontGlass = CreatePlane('front-glass', { width: 8.8, height: 5.8 }, scene);
      frontGlass.position.set(0, 0.5, -2.45);
      frontGlass.material = glassMat;

      // Gantry rail & moving 3-prong mechanical claw
      const railBar = CreateCylinder('claw-rail', { diameter: 0.16, height: 8.6, tessellation: 12 }, scene);
      railBar.rotation.z = Math.PI / 2;
      railBar.position.set(0, 3.15, 0);
      railBar.material = makeMat('#e2e8f0', { specular: 0.8 });

      const trolley = new TransformNode('claw-trolley', scene);
      trolley.position.set(0, 3.1, 0);
      const trolleyBox = CreateBox('trolley-box', { width: 0.8, height: 0.36, depth: 0.6 }, scene);
      trolleyBox.parent = trolley;
      trolleyBox.material = makeMat('#facc15', { glow: 0.4 });

      const cable = CreateCylinder('claw-cable', { diameter: 0.08, height: 1, tessellation: 8 }, scene);
      cable.parent = trolley;
      cable.material = makeMat('#f8fafc', { glow: 0.2 });

      const clawHead = new TransformNode('claw-head', scene);
      clawHead.parent = trolley;
      const headCap = CreateSphere('claw-cap', { diameter: 0.52, segments: 12 }, scene);
      headCap.parent = clawHead;
      headCap.material = neonCyan;

      const prongs = [];
      for (let i = 0; i < 3; i++) {
        const pivot = new TransformNode(`prong-pivot-${i}`, scene);
        pivot.parent = clawHead;
        pivot.rotation.y = (i * Math.PI * 2) / 3;
        const arm = CreateBox(`prong-${i}`, { width: 0.11, height: 0.75, depth: 0.14 }, scene);
        arm.parent = pivot;
        arm.position.set(0.28, -0.35, 0);
        arm.rotation.z = -0.32;
        arm.material = makeMat('#f8fafc', { specular: 0.8 });
        prongs.push({ pivot, arm });
      }

      const clawSpot = new PointLight('claw-spot', new Vector3(0, 1.5, 0), scene);
      clawSpot.diffuse = Color3.FromHexString('#f0abfc');
      clawSpot.intensity = 1.3;

      // Gacha Capsules inside pit
      const pitStudents = roster.slice(0, 24);
      const capsules = pitStudents.map((st, idx) => {
        const col = idx % 6;
        const row = Math.floor(idx / 6);
        const x = -3.3 + col * 1.32 + (row % 2 ? 0.25 : -0.15);
        const z = -1.35 + (row % 3) * 1.15;
        const y = -1.78 + Math.floor(row / 3) * 0.52;

        const node = new TransformNode(`cap-${idx}`, scene);
        node.position.set(x, y, z);
        const orb = CreateCapsule(`cap-mesh-${idx}`, { radius: 0.36, height: 0.95 }, scene);
        orb.parent = node;
        orb.rotation.z = (idx % 3 - 1) * 0.28;
        orb.material = makeMat(PALETTE[idx % PALETTE.length], { glow: 0.28, specular: 0.6 });

        return { student: st, idx, homePos: new Vector3(x, y, z), node };
      });

      let targetCapsule = capsules[0];

      activeBuilder = {
        onMissionStart(nextMission) {
          clawCuePlayed = false;
          const winnerId = nextMission.winnerIds?.[0];
          targetCapsule = capsules.find(c => c.student.studentId === winnerId) || capsules[0];
          capsules.forEach(c => {
            c.node.position.copyFrom(c.homePos);
          });
        },
        update(_dt, p) {
          const tx = targetCapsule ? targetCapsule.homePos.x : 0;
          const tz = targetCapsule ? targetCapsule.homePos.z : 0;
          const ty = targetCapsule ? targetCapsule.homePos.y : -1.7;

          let clawX = Math.sin(clock * 0.9) * 1.6;
          let clawZ = 0;
          let dropLen = 0.65;
          let gripAngle = 0.35; // open

          if (mission) {
            if (p < 0.38) {
              const s = p / 0.38;
              clawX = Math.sin(s * Math.PI * 3.5) * (1 - s) * 2.8 + tx * s;
              clawZ = tz * s;
              dropLen = 0.7;
              gripAngle = 0.42;
            } else if (p < 0.64) {
              const d = (p - 0.38) / 0.26;
              clawX = tx;
              clawZ = tz;
              dropLen = 0.7 + d * (3.1 - ty - 1.15);
              gripAngle = d > 0.78 ? 0.05 : 0.42;
              if (d > 0.78 && !clawCuePlayed) {
                clawCuePlayed = true;
                onClawGrab?.();
              }
            } else {
              const lift = (p - 0.64) / 0.36;
              clawX = tx * (1 - lift * 0.85);
              clawZ = tz * (1 - lift * 0.85);
              const maxLen = 3.1 - ty - 1.15;
              dropLen = maxLen - lift * (maxLen - 1.05);
              gripAngle = 0.04;
              if (targetCapsule) {
                targetCapsule.node.position.set(clawX, 3.1 - dropLen - 0.48, clawZ);
              }
            }
          }

          trolley.position.set(clawX, 3.1, clawZ);
          cable.scaling.y = dropLen;
          cable.position.y = -dropLen / 2;
          clawHead.position.y = -dropLen;
          prongs.forEach(pr => {
            pr.arm.rotation.z = -gripAngle;
          });
          clawSpot.position.set(clawX, 2.2, clawZ - 0.6);
        },
        drawOverlay(ctx) {
          if (!ctx) return;
          for (const cap of capsules) {
            const isTarget = Boolean(mission && targetCapsule?.student.studentId === cap.student.studentId && animElapsed / animDuration > 0.64);
            const isWinner = !mission && capturedIds.has(cap.student.studentId);
            const pos = projectToOverlay(cap.node.position.add(new Vector3(0, 0.56, 0)));
            if (!pos) continue;
            ctx.save();
            ctx.font = isTarget || isWinner ? '800 13px "Plus Jakarta Sans", system-ui, sans-serif' : '600 10px "Plus Jakarta Sans", system-ui, sans-serif';
            const label = String(cap.student.nickname || '').slice(0, 15);
            const tw = ctx.measureText(label).width + 12;
            ctx.fillStyle = isTarget || isWinner ? '#fde047' : 'rgba(15, 23, 42, 0.78)';
            roundBox(ctx, pos.x - tw / 2, pos.y - 9, tw, 18, 9);
            ctx.fillStyle = isTarget || isWinner ? '#0f172a' : '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, pos.x, pos.y);
            ctx.restore();
          }
        },
        dispose() {
          textures.forEach(t => t.dispose());
          mats.forEach(m => m.dispose());
        },
      };
    }

    // =========================================================================
    // 4. 3D JACKPOT SLOT MACHINE
    // =========================================================================
    else if (mode === 'slot-machine') {
      camera.position.set(0, 1.3, -10.8);
      camera.setTarget(new Vector3(0, 0.1, 0));

      const goldMat = makeMat('#facc15', { glow: 0.35, specular: 0.85 });
      const darkCabinet = makeMat('#1e293b', { glow: 0.12, specular: 0.5 });

      const body = CreateBox('slot-body', { width: 8.8, height: 4.9, depth: 3.4 }, scene);
      body.position.set(0, -0.1, 0.7);
      body.material = darkCabinet;

      const frameTop = CreateBox('slot-top', { width: 9.2, height: 0.5, depth: 3.7 }, scene);
      frameTop.position.set(0, 2.5, 0.6);
      frameTop.material = goldMat;

      // Marquee Sign
      const marqTex = registerTexture(new DynamicTexture('marquee-tex', { width: 1024, height: 192 }, scene, true));
      const mCtx = marqTex.getContext();
      mCtx.fillStyle = '#7c2d12';
      mCtx.fillRect(0, 0, 1024, 192);
      mCtx.strokeStyle = '#fde047';
      mCtx.lineWidth = 10;
      mCtx.strokeRect(10, 10, 1004, 172);
      mCtx.fillStyle = '#fef08a';
      mCtx.font = '900 66px "Plus Jakarta Sans", system-ui, sans-serif';
      mCtx.textAlign = 'center';
      mCtx.textBaseline = 'middle';
      mCtx.fillText('★ CLASSROOM JACKPOT ★', 512, 98);
      marqTex.update();

      const marqPlane = CreatePlane('marquee', { width: 7.6, height: 1.2 }, scene);
      marqPlane.position.set(0, 1.82, -1.06);
      const marqMat = new StandardMaterial('marq-mat', scene);
      marqMat.diffuseTexture = marqTex;
      marqMat.emissiveTexture = marqTex;
      marqMat.emissiveColor = new Color3(0.45, 0.45, 0.45);
      marqPlane.material = marqMat;

      // Build 8-panel reel texture from first 8 (or repeating) students, dynamically updating winning panels
      const FACE_COUNT = 8;
      const reels = [0, 1, 2].map(reelIdx => {
        const reelTex = registerTexture(new DynamicTexture(`reel-tex-${reelIdx}`, { width: 512, height: 2048 }, scene, true));
        const rMat = new StandardMaterial(`reel-mat-${reelIdx}`, scene);
        rMat.diffuseTexture = reelTex;
        rMat.emissiveTexture = reelTex;
        rMat.emissiveColor = new Color3(0.32, 0.32, 0.32);

        // Cylinder rotated on X axis so its curved wall faces front!
        const cyl = CreateCylinder(`slot-reel-${reelIdx}`, { diameter: 3.1, height: 2.15, tessellation: 24 }, scene);
        cyl.position.set((reelIdx - 1) * 2.55, -0.3, -0.3);
        cyl.rotation.z = Math.PI / 2;
        cyl.material = rMat;

        return { reelIdx, reelTex, cyl, targetStudents: [] };
      });

      function paintReel(reel, assignedWinners) {
        const ctx = reel.reelTex.getContext();
        const W = 512;
        const H = 2048;
        const cellH = H / FACE_COUNT;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < FACE_COUNT; i++) {
          const st = i === 0 && assignedWinners?.[reel.reelIdx]
            ? assignedWinners[reel.reelIdx]
            : roster[(i + reel.reelIdx * 3) % roster.length];
          const y = i * cellH;
          ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#f1f5f9';
          ctx.fillRect(0, y, W, cellH);
          ctx.strokeStyle = '#cbd5e1';
          ctx.lineWidth = 4;
          ctx.strokeRect(4, y + 4, W - 8, cellH - 8);

          // Rotate 90deg because cylinder is turned sideways
          ctx.save();
          ctx.translate(W / 2, y + cellH / 2);
          ctx.rotate(-Math.PI / 2);
          ctx.fillStyle = i === 0 && assignedWinners?.[reel.reelIdx] ? '#b91c1c' : '#0f172a';
          ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(st?.nickname || '🎲').slice(0, 14), 0, 0);
          ctx.restore();
        }
        reel.reelTex.update();
      }

      reels.forEach(r => paintReel(r, []));

      // Animated 3D Pull Lever on the right
      const leverPivot = new TransformNode('lever-pivot', scene);
      leverPivot.position.set(4.75, -0.4, -0.1);
      const leverRod = CreateCylinder('lever-rod', { diameter: 0.2, height: 2.8, tessellation: 12 }, scene);
      leverRod.parent = leverPivot;
      leverRod.position.y = 1.4;
      leverRod.material = makeMat('#e2e8f0', { specular: 0.9 });
      const leverBall = CreateSphere('lever-ball', { diameter: 0.72, segments: 12 }, scene);
      leverBall.parent = leverPivot;
      leverBall.position.y = 2.85;
      leverBall.material = makeMat('#ef4444', { glow: 0.55, specular: 0.8 });
      leverBall.isPickable = true;

      const pickObs = scene.onPointerObservable.add(info => {
        if (info.type === 1 && !mission && (info.pickInfo?.pickedMesh === leverBall || info.pickInfo?.pickedMesh === leverRod)) {
          onInteract?.({ type: 'slot-pull' });
        }
      });

      const lockTimes = [0.46, 0.72, 0.96];
      let reelWinners = [];

      activeBuilder = {
        onMissionStart(nextMission) {
          const winners = (nextMission.winnerIds || [])
            .map(id => roster.find(s => s.studentId === id))
            .filter(Boolean);
          reelWinners = [0, 1, 2].map(i =>
            winners.length === 1 ? winners[0] : winners[i % Math.max(1, winners.length)] || roster[0]
          );
          reels.forEach(r => paintReel(r, reelWinners));
          lastTickIndex = -1;
        },
        update(_dt, p) {
          if (mission) {
            // Pull lever down at start (0..0.22), then spring back
            leverPivot.rotation.x = p < 0.14 ? -(p / 0.14) * 0.95 : p < 0.34 ? -(1 - (p - 0.14) / 0.2) * 0.95 : 0;

            const tickStep = Math.floor(p * 18);
            if (tickStep !== lastTickIndex && p < 0.96) {
              lastTickIndex = tickStep;
              onTick?.();
            }

            reels.forEach((r, idx) => {
              const lockP = lockTimes[idx];
              if (p < lockP) {
                const spinRatio = p / lockP;
                r.cyl.rotation.x = spinRatio * Math.PI * 2 * (6 + idx * 2) - Math.PI / 2;
              } else {
                const settle = Math.min(1, (p - lockP) / 0.12);
                const bounce = Math.sin(settle * Math.PI) * 0.14 * (1 - settle);
                r.cyl.rotation.x = -Math.PI / 2 + bounce;
              }
            });
          } else {
            leverPivot.rotation.x = 0;
            reels.forEach(r => {
              r.cyl.rotation.x = -Math.PI / 2;
            });
          }
        },
        drawOverlay(ctx) {
          if (!ctx) return;
          // Show clean winning nameplate bar once reels lock
          reels.forEach((r, idx) => {
            const locked = mission ? animElapsed / animDuration >= lockTimes[idx] : capturedIds.size > 0;
            if (!locked) return;
            const st = mission ? reelWinners[idx] : [...capturedIds].map(id => roster.find(s => s.studentId === id)).filter(Boolean)[idx % Math.max(1, capturedIds.size)];
            if (!st) return;
            const pos = projectToOverlay(new Vector3((idx - 1) * 2.55, -0.3, -1.9));
            if (!pos) return;
            ctx.save();
            ctx.font = '800 14px "Plus Jakarta Sans", system-ui, sans-serif';
            const text = String(st.nickname || '').slice(0, 16);
            const tw = Math.max(92, ctx.measureText(text).width + 20);
            ctx.fillStyle = '#dcfce7';
            roundBox(ctx, pos.x - tw / 2, pos.y - 16, tw, 32, 10);
            ctx.strokeStyle = '#16a34a';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(pos.x - tw / 2, pos.y - 16, tw, 32);
            ctx.fillStyle = '#14532d';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(text, pos.x, pos.y);
            ctx.restore();
          });
        },
        dispose() {
          scene.onPointerObservable.remove(pickObs);
          textures.forEach(t => t.dispose());
          mats.forEach(m => m.dispose());
        },
      };
    }

    // =========================================================================
    // 5. 3D MYSTERY TREASURE BOXES (Interactive 3D Mesh Picking)
    // =========================================================================
    else if (mode === 'mystery-box') {
      camera.position.set(0, 4.2, -13.2);
      camera.setTarget(new Vector3(0, 0.2, 0));

      const stageFloor = CreateDisc('box-stage', { radius: 8.5, tessellation: 40 }, scene);
      stageFloor.rotation.x = Math.PI / 2;
      stageFloor.position.y = -2.4;
      stageFloor.material = makeMat('#0f172a', { glow: 0.25, specular: 0.4 });

      const boxCount = Math.min(12, Math.max(4, roster.length));
      const cols = boxCount <= 4 ? 4 : boxCount <= 8 ? 4 : 4;
      const rows = Math.ceil(boxCount / cols);

      const goldMat = makeMat('#fde047', { glow: 0.45, specular: 0.8 });
      const beamMat = makeMat('#fef08a', { glow: 1.0, alpha: 0.32 });

      const boxes = Array.from({ length: boxCount }, (_, idx) => {
        const c = idx % cols;
        const r = Math.floor(idx / cols);
        const x = (c - (cols - 1) / 2) * 2.55;
        const y = ((rows - 1) / 2 - r) * 2.15 - 0.15;
        const z = r * 0.45;

        const root = new TransformNode(`mbox-${idx}`, scene);
        root.position.set(x, y, z);

        const bodyMat = makeMat(PALETTE[idx % PALETTE.length], { glow: 0.22, specular: 0.4 });
        const boxBody = CreateBox(`mbox-body-${idx}`, { width: 1.35, height: 1.05, depth: 1.35 }, scene);
        boxBody.parent = root;
        boxBody.material = bodyMat;
        boxBody.isPickable = true;
        boxBody.metadata = { boxIndex: idx };

        const ribbonV = CreateBox(`mbox-rib-v-${idx}`, { width: 0.22, height: 1.08, depth: 1.38 }, scene);
        ribbonV.parent = root;
        ribbonV.material = goldMat;
        ribbonV.isPickable = true;
        ribbonV.metadata = { boxIndex: idx };

        const lidPivot = new TransformNode(`mbox-lid-piv-${idx}`, scene);
        lidPivot.parent = root;
        lidPivot.position.set(0, 0.54, 0.68);

        const lid = CreateBox(`mbox-lid-${idx}`, { width: 1.48, height: 0.28, depth: 1.48 }, scene);
        lid.parent = lidPivot;
        lid.position.set(0, 0.1, -0.68);
        lid.material = bodyMat;
        lid.isPickable = true;
        lid.metadata = { boxIndex: idx };

        const beam = CreateCylinder(`mbox-beam-${idx}`, { diameterTop: 1.6, diameterBottom: 0.5, height: 3.4, tessellation: 18 }, scene);
        beam.parent = root;
        beam.position.set(0, 1.8, 0);
        beam.material = beamMat;
        beam.isVisible = false;

        return { idx, basePos: new Vector3(x, y, z), root, lidPivot, beam };
      });

      const pickObs = scene.onPointerObservable.add(info => {
        if (info.type === 1 && !mission) {
          const meta = info.pickInfo?.pickedMesh?.metadata;
          if (meta && typeof meta.boxIndex === 'number') {
            tappedBoxIndex = meta.boxIndex;
            onInteract?.({ type: 'mystery-box', boxIndex: meta.boxIndex });
          }
        }
      });

      function activeBoxList() {
        if (!mission && capturedIds.size === 0) return [];
        const needed = Math.max(1, mission?.winnerIds?.length || capturedIds.size);
        const start = tappedBoxIndex !== null ? tappedBoxIndex : (mission?.id || 0) % boxCount;
        const list = [start];
        for (let i = 1; list.length < needed && i <= boxCount; i++) {
          const next = (start + i * 3) % boxCount;
          if (!list.includes(next)) list.push(next);
        }
        return list;
      }

      activeBuilder = {
        onMissionStart(_nextMission, optBoxIdx) {
          if (typeof optBoxIdx === 'number') tappedBoxIndex = optBoxIdx;
        },
        update(_dt, p) {
          const chosen = activeBoxList();
          boxes.forEach(b => {
            const slot = chosen.indexOf(b.idx);
            const isTarget = slot !== -1;

            if (mission && isTarget) {
              if (p < 0.62) {
                b.root.position.set(b.basePos.x, b.basePos.y + 0.15, b.basePos.z - 0.5);
                b.root.rotation.z = Math.sin(clock * 28) * 0.14;
                b.lidPivot.rotation.x = 0;
                b.beam.isVisible = false;
              } else {
                const openT = (p - 0.62) / 0.38;
                b.root.position.set(b.basePos.x, b.basePos.y + 0.25, b.basePos.z - 0.55);
                b.root.rotation.z = 0;
                b.lidPivot.rotation.x = Math.min(1.65, openT * 1.9);
                b.beam.isVisible = true;
              }
            } else if (!mission && isTarget && capturedIds.size > 0) {
              b.root.position.set(b.basePos.x, b.basePos.y + 0.22, b.basePos.z - 0.45);
              b.root.rotation.z = 0;
              b.lidPivot.rotation.x = 1.55;
              b.beam.isVisible = true;
            } else {
              b.root.position.set(b.basePos.x, b.basePos.y + Math.sin(clock * 2.2 + b.idx) * 0.08, b.basePos.z);
              b.root.rotation.y = Math.sin(clock * 1.1 + b.idx) * 0.12;
              b.root.rotation.z = 0;
              b.lidPivot.rotation.x = 0;
              b.beam.isVisible = false;
            }
          });
        },
        drawOverlay(ctx) {
          if (!ctx) return;
          const chosen = activeBoxList();
          const winners = [...capturedIds].map(id => roster.find(s => s.studentId === id)).filter(Boolean);
          for (const b of boxes) {
            const pos = projectToOverlay(b.root.position.add(new Vector3(0, -0.78, -0.75)));
            if (!pos) continue;
            const slot = chosen.indexOf(b.idx);
            const revealed = !mission && slot !== -1 && winners[slot % Math.max(1, winners.length)];
            const label = revealed ? `🌟 ${revealed.nickname}` : `Hộp #${b.idx + 1}`;
            ctx.save();
            ctx.font = revealed ? '800 13px "Plus Jakarta Sans", system-ui, sans-serif' : '700 12px "Plus Jakarta Sans", system-ui, sans-serif';
            const tw = ctx.measureText(label).width + 16;
            ctx.fillStyle = revealed ? '#fde047' : 'rgba(15, 23, 42, 0.8)';
            roundBox(ctx, pos.x - tw / 2, pos.y - 10, tw, 22, 10);
            ctx.fillStyle = revealed ? '#0f172a' : '#e2e8f0';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, pos.x, pos.y + 1);
            ctx.restore();
          }
        },
        dispose() {
          scene.onPointerObservable.remove(pickObs);
          textures.forEach(t => t.dispose());
          mats.forEach(m => m.dispose());
        },
      };
    }

    resize();
  }

  clearSceneAndBuild();
  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
  resizeObserver?.observe(canvas);

  const renderLoop = () => {
    if (disposed) return;
    try {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;
      clock += dt;

      let p = 0;
      if (mission) {
        animElapsed += dt;
        p = clamp(animElapsed / animDuration, 0, 1);
      }

      activeBuilder?.update?.(dt, p);
      scene.render();

      if (overlayCtx && overlayCanvas) {
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const w = overlayCanvas.width / dpr;
        const h = overlayCanvas.height / dpr;
        overlayCtx.clearRect(0, 0, w, h);
        activeBuilder?.drawOverlay?.(overlayCtx, w, h);
      }

      if (mission && p >= 1) {
        const doneId = mission.id;
        capturedIds = new Set(mission.winnerIds || []);
        mission = null;
        onComplete?.(doneId);
      }
    } catch (err) {
      engine.stopRenderLoop(renderLoop);
      onFailure?.(err);
    }
  };

  const contextLost = engine.onContextLostObservable.add(() => onFailure?.(new Error('WebGL context lost')));
  engine.runRenderLoop(renderLoop);

  return {
    setMode(nextMode) {
      if (mode !== nextMode) {
        mode = nextMode;
        mission = null;
        capturedIds = new Set();
        tappedBoxIndex = null;
        clearSceneAndBuild();
      }
    },
    setStudents(nextStudents) {
      students = Array.isArray(nextStudents) ? nextStudents : [];
      clearSceneAndBuild();
    },
    setCapturedStudents(list) {
      capturedIds = new Set((list || []).map(s => s.studentId));
    },
    setReducedMotion(val) {
      reducedMotion = Boolean(val);
    },
    setQuality(nextQuality) {
      quality = ['smooth', 'high'].includes(nextQuality) ? nextQuality : 'auto';
      resize();
    },
    start(nextMission, optBoxIdx = null) {
      if (!nextMission) {
        mission = null;
        return;
      }
      mission = nextMission;
      animElapsed = 0;
      const reduce = reducedMotion || nextMission.reducedMotion;
      animDuration = reduce
        ? 0.38
        : mode === 'wheel'
        ? 4.1
        : mode === 'duck-race'
        ? 4.4
        : mode === 'claw-machine'
        ? 3.8
        : mode === 'slot-machine'
        ? 3.4
        : 2.2;
      activeBuilder?.onMissionStart?.(nextMission, optBoxIdx);
    },
    skip() {
      if (mission) {
        animElapsed = animDuration;
        capturedIds = new Set(mission.winnerIds || []);
        const doneId = mission.id;
        mission = null;
        onComplete?.(doneId);
      }
    },
    reset() {
      mission = null;
      capturedIds = new Set();
      tappedBoxIndex = null;
    },
    dispose() {
      disposed = true;
      engine.stopRenderLoop(renderLoop);
      resizeObserver?.disconnect();
      engine.onContextLostObservable.remove(contextLost);
      activeBuilder?.dispose?.();
      scene.dispose();
      engine.dispose();
    },
  };
}
