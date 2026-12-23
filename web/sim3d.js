/* KisanMitra — Vast High-Detail Weather-Reactive 3D Agricultural World (Offline Three.js r147) */

(function () {
  "use strict";

  const HOVER_LABELS = {
    plant: "Click Crops — Select Plant Type",
    soil: "Click Soil — Cultivation & Soil Inputs",
    sun: "Click Sun — Set Temperature",
    clouds: "Click Clouds — Rainfall & Season",
  };

  function cropToArchetype(cropName) {
    if (window.KisanMitraCropModels3D) {
      return window.KisanMitraCropModels3D.getCropSpec(cropName).builder;
    }
    return "pulse";
  }

  function getSilhouetteLabel(cropName) {
    if (window.KisanMitraCropModels3D) {
      return window.KisanMitraCropModels3D.getCropSpec(cropName).silhouetteLabel;
    }
    return String(cropName || "Field Crop");
  }

  function normCropKey(cropName) {
    return String(cropName || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function seededRand(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function tagInteractive(obj, type) {
    obj.userData.interactiveType = type;
    obj.traverse((child) => {
      child.userData.interactiveType = type;
    });
  }

  // =========================================================================
  // Procedural Offscreen Canvas PBR Textures (100% Offline, Zero External URLs)
  // =========================================================================
  function createSoilTextures(THREE) {
    const size = 1024;
    const rng = seededRand(1337);

    // Albedo
    const aCanvas = document.createElement("canvas");
    aCanvas.width = size;
    aCanvas.height = size;
    const aCtx = aCanvas.getContext("2d");
    aCtx.fillStyle = "#5a3a22";
    aCtx.fillRect(0, 0, size, size);

    // Bump / Height
    const bCanvas = document.createElement("canvas");
    bCanvas.width = size;
    bCanvas.height = size;
    const bCtx = bCanvas.getContext("2d");
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Roughness (512x512)
    const rSize = 512;
    const rCanvas = document.createElement("canvas");
    rCanvas.width = rSize;
    rCanvas.height = rSize;
    const rCtx = rCanvas.getContext("2d");
    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, rSize, rSize);

    // Subtle furrow striping (matching ridge axis)
    for (let y = 0; y < size; y += 2) {
      const wave = Math.sin((y / size) * Math.PI * 16) * 0.5 + 0.5;
      const shade = Math.round(70 + wave * 36);
      aCtx.fillStyle = `rgba(${shade}, ${Math.round(shade * 0.65)}, ${Math.round(shade * 0.4)}, 0.16)`;
      aCtx.fillRect(0, y, size, 2);
      const bVal = Math.round(80 + wave * 120);
      bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bCtx.fillRect(0, y, size, 2);
    }

    // Fine organic clods, mineral specks & soil granulation
    for (let i = 0; i < 18000; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const rad = 0.8 + rng() * 3.4;
      const pick = rng();
      if (pick < 0.45) {
        aCtx.fillStyle = `rgba(38, 22, 12, ${0.18 + rng() * 0.25})`;
        bCtx.fillStyle = `rgba(35,35,35,${0.25 + rng() * 0.3})`;
      } else if (pick < 0.88) {
        aCtx.fillStyle = `rgba(118, 78, 46, ${0.14 + rng() * 0.22})`;
        bCtx.fillStyle = `rgba(215,215,215,${0.2 + rng() * 0.3})`;
      } else {
        // Tiny warm pebble / mineral fleck
        aCtx.fillStyle = `rgba(166, 138, 108, ${0.28 + rng() * 0.3})`;
        bCtx.fillStyle = `rgba(245,245,245,0.48)`;
      }
      aCtx.beginPath();
      aCtx.arc(x, y, rad, 0, Math.PI * 2);
      aCtx.fill();
      bCtx.beginPath();
      bCtx.arc(x, y, rad, 0, Math.PI * 2);
      bCtx.fill();
    }

    // Roughness trough vs ridge variation
    for (let y = 0; y < rSize; y += 2) {
      const wave = Math.sin((y / rSize) * Math.PI * 16) * 0.5 + 0.5;
      const rv = Math.round(150 + wave * 95);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, rSize, 2);
    }
    for (let i = 0; i < 4000; i++) {
      const rv = Math.round(120 + rng() * 120);
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
      rCtx.fillRect(rng() * rSize, rng() * rSize, 3 + rng() * 5, 2 + rng() * 4);
    }

    const albedo = new THREE.CanvasTexture(aCanvas);
    albedo.encoding = THREE.sRGBEncoding;
    albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
    albedo.repeat.set(3, 3);
    albedo.anisotropy = 4;

    const bump = new THREE.CanvasTexture(bCanvas);
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(3, 3);

    const rough = new THREE.CanvasTexture(rCanvas);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.repeat.set(3, 3);

    return { albedo, bump, rough };
  }

  function createValleyTexture(THREE) {
    const size = 512;
    const rng = seededRand(4242);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#5c8c42";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 5200; i++) {
      const x = rng() * size;
      const y = rng() * size;
      const r = 4 + rng() * 18;
      ctx.fillStyle = rng() < 0.5
        ? `rgba(56, 108, 38, ${0.12 + rng() * 0.14})`
        : `rgba(128, 162, 74, ${0.10 + rng() * 0.14})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    return tex;
  }

  function createRadialGlowTexture(THREE, innerHex, midHex) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0.0, innerHex);
    g.addColorStop(0.22, midHex);
    g.addColorStop(0.55, "rgba(255, 224, 150, 0.18)");
    g.addColorStop(1.0, "rgba(255, 224, 150, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createStarburstTexture(THREE) {
    const size = 512;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.translate(size / 2, size / 2);
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      ctx.save();
      ctx.rotate((i / rays) * Math.PI * 2);
      const len = i % 2 === 0 ? size * 0.48 : size * 0.34;
      const w = i % 2 === 0 ? 18 : 11;
      const g = ctx.createLinearGradient(0, 0, len, 0);
      g.addColorStop(0, "rgba(255, 248, 210, 0.45)");
      g.addColorStop(0.45, "rgba(255, 232, 165, 0.14)");
      g.addColorStop(1, "rgba(255, 220, 140, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -w * 0.35);
      ctx.lineTo(len, 0);
      ctx.lineTo(0, w * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createLensFlareRingTexture(THREE) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(128, 128, 60, 128, 128, 124);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.62, "rgba(180,230,255,0.16)");
    g.addColorStop(0.84, "rgba(255,240,190,0.22)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(128, 128, 124, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function createSplashRingTexture(THREE) {
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.strokeStyle = "rgba(220, 242, 255, 0.72)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(64, 64, 42, 0, Math.PI * 2);
    ctx.stroke();
    return new THREE.CanvasTexture(canvas);
  }

  function createCloudPuffTexture(THREE) {
    const size = 256;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const g = ctx.createRadialGradient(128, 124, 16, 128, 128, 122);
    g.addColorStop(0.0, "rgba(255, 255, 255, 0.92)");
    g.addColorStop(0.42, "rgba(248, 251, 255, 0.62)");
    g.addColorStop(0.76, "rgba(226, 236, 248, 0.20)");
    g.addColorStop(1.0, "rgba(226, 236, 248, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // =========================================================================
  // Procedural Web Audio API Thunder Synthesizer (Zero External MP3 Files)
  // =========================================================================
  function createThunderAudio() {
    let ctx = null;
    let enabled = false;

    function ensureContext() {
      if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        ctx = new AudioCtx();
      }
      if (ctx && ctx.state === "suspended") {
        ctx.resume().catch(() => {});
      }
      return ctx;
    }

    return {
      setEnabled(flag) {
        enabled = Boolean(flag);
        if (enabled) ensureContext();
      },
      playRumble() {
        if (!enabled) return;
        const ac = ensureContext();
        if (!ac) return;
        try {
          const duration = 2.6;
          const sampleCount = Math.floor(ac.sampleRate * duration);
          const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
          const data = buffer.getChannelData(0);
          let last = 0;
          for (let i = 0; i < sampleCount; i++) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.04 * white) / 1.04;
            const env = i < sampleCount * 0.06
              ? i / (sampleCount * 0.06)
              : Math.pow(1 - (i - sampleCount * 0.06) / (sampleCount * 0.94), 1.65);
            data[i] = last * 3.4 * env;
          }
          const src = ac.createBufferSource();
          src.buffer = buffer;

          const filter = ac.createBiquadFilter();
          filter.type = "lowpass";
          filter.frequency.setValueAtTime(620, ac.currentTime);
          filter.frequency.exponentialRampToValueAtTime(95, ac.currentTime + duration);

          const gain = ac.createGain();
          gain.gain.setValueAtTime(0.38, ac.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ac.currentTime + duration);

          src.connect(filter);
          filter.connect(gain);
          gain.connect(ac.destination);
          src.start();
        } catch (_err) { /* ignore autoplay/audio errors */ }
      },
    };
  }

  // =========================================================================
  // Main 3D World Factory
  // =========================================================================
  function createSim3D(options) {
    const container = options.container;
    const tooltipEl = options.tooltipEl || null;
    const onSelect = typeof options.onSelect === "function" ? options.onSelect : function () {};

    if (!window.THREE || !container) {
      if (container) {
        container.innerHTML = `<div style="display:flex;align-items:center;justify-content:center;height:100%;color:var(--text-muted);font-weight:600;">3D engine unavailable (check static/vendor/three.min.js)</div>`;
      }
      return null;
    }

    const THREE = window.THREE;
    const prefersReducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const thunderAudio = createThunderAudio();

    let currentParams = Object.assign(
      { crop: "Dry chillies", temperature: 24, rainfall: 900, theme: "light" },
      options.initialParams || {}
    );

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 480);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.cursor = "grab";

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xcbe8ff, 0.0085);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.25, 280);
    const orbitTarget = new THREE.Vector3(0, 5.4, -8.5);
    const targetSph = { theta: 0.22, phi: 1.40, radius: 29.5 };
    const curSph = { theta: 0.22, phi: 1.40, radius: 29.5 };

    // Shared procedural textures
    const soilTex = createSoilTextures(THREE);
    const valleyTex = createValleyTexture(THREE);
    const glowTex = createRadialGlowTexture(THREE, "rgba(255,255,245,0.98)", "rgba(255,228,132,0.58)");
    const starTex = createStarburstTexture(THREE);
    const flareTex = createLensFlareRingTexture(THREE);
    const splashTex = createSplashRingTexture(THREE);

    // -----------------------------------------------------------------------
    // 1. Custom Atmospheric Sky Dome
    // -----------------------------------------------------------------------
    const sunWorldPos = new THREE.Vector3(-18, 12.6, -46);
    const skyUniforms = {
      uZenith: { value: new THREE.Color(0x1458b8) },
      uMid: { value: new THREE.Color(0x3b8ce8) },
      uHorizon: { value: new THREE.Color(0xcbe8ff) },
      uSunDir: { value: sunWorldPos.clone().normalize() },
      uSunGlowColor: { value: new THREE.Color(0xfff1c2) },
      uSunGlowStrength: { value: 0.85 },
      uFlash: { value: 0.0 },
    };

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uSunDir;
        uniform vec3 uSunGlowColor;
        uniform float uSunGlowStrength;
        uniform float uFlash;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.34, h));
          col = mix(col, uZenith, smoothstep(0.28, 0.92, h));
          float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
          float mieWide = pow(sunAmt, 6.0) * 0.38 * uSunGlowStrength;
          float mieTight = pow(sunAmt, 42.0) * 0.65 * uSunGlowStrength;
          col += uSunGlowColor * (mieWide + mieTight);
          col += vec3(0.84, 0.90, 1.0) * uFlash * 0.72;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(155, 48, 32), skyMat);
    scene.add(skyDome);

    // -----------------------------------------------------------------------
    // 2. Scene Lighting (2048x2048 Soft Shadows + Lightning PointLight)
    // -----------------------------------------------------------------------
    const hemiLight = new THREE.HemisphereLight(0x8ec5ff, 0x5c4428, 0.72);
    scene.add(hemiLight);

    const ambLight = new THREE.AmbientLight(0xffffff, 0.16);
    scene.add(ambLight);

    const sunLight = new THREE.DirectionalLight(0xfff1cc, 1.55);
    sunLight.position.copy(sunWorldPos);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 115;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 22;
    sunLight.shadow.camera.bottom = -22;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.32);
    rimLight.position.set(22, 12, 18);
    scene.add(rimLight);

    const lightningLight = new THREE.PointLight(0xdbeafe, 0.0, 140, 1.2);
    lightningLight.position.set(8, 26, -16);
    scene.add(lightningLight);

    // -----------------------------------------------------------------------
    // 3. Vast 180 x 180 Agricultural Valley & Distant Rolling Hills
    // -----------------------------------------------------------------------
    const valleyGeo = new THREE.PlaneGeometry(180, 180, 96, 96);
    valleyGeo.rotateX(-Math.PI / 2);
    const vPos = valleyGeo.attributes.position;
    const vColors = new Float32Array(vPos.count * 3);
    const tmpCol = new THREE.Color();

    function valleyHeight(x, z) {
      const dist = Math.hypot(x, z);
      if (dist < 17.0) return -0.32;
      const blend = clamp((dist - 17.0) / 36.0, 0, 1);
      const hills =
        Math.sin(x * 0.065) * Math.cos(z * 0.058) * 6.5 +
        Math.sin(x * 0.12 + z * 0.09) * 2.8 +
        Math.cos(z * 0.042) * 4.2 +
        3.2;
      return -0.32 + Math.max(0, hills) * blend * blend;
    }

    for (let i = 0; i < vPos.count; i++) {
      const x = vPos.getX(i);
      const z = vPos.getZ(i);
      const y = valleyHeight(x, z);
      vPos.setY(i, y);

      const dist = Math.hypot(x, z);
      const patch = Math.sin(x * 0.09) * Math.cos(z * 0.09);
      if (y > 6.0) {
        tmpCol.setHex(0x4b7740); // Deep ridge green
      } else if (patch > 0.35 && dist > 22) {
        tmpCol.setHex(0x889e48); // Golden distant farmland patch
      } else {
        tmpCol.setHex(0x5d8d40); // Meadow green
      }
      vColors[i * 3] = tmpCol.r;
      vColors[i * 3 + 1] = tmpCol.g;
      vColors[i * 3 + 2] = tmpCol.b;
    }
    valleyGeo.setAttribute("color", new THREE.BufferAttribute(vColors, 3));
    valleyGeo.computeVertexNormals();

    const valleyMat = new THREE.MeshStandardMaterial({
      map: valleyTex,
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    });
    const valleyMesh = new THREE.Mesh(valleyGeo, valleyMat);
    valleyMesh.receiveShadow = true;
    scene.add(valleyMesh);

    // Distant instanced background trees across rolling hills (branching trunks + alpha-cutout bough canopies)
    const treeCount = 110;
    const cm = window.KisanMitraCropModels3D;
    const treeDummy = new THREE.Object3D();
    function tm(tx, ty, tz, rx, ry, rz, sx, sy, sz) {
      treeDummy.position.set(tx || 0, ty || 0, tz || 0);
      treeDummy.rotation.set(rx || 0, ry || 0, rz || 0);
      treeDummy.scale.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
      treeDummy.updateMatrix();
      return treeDummy.matrix.clone();
    }
    const bgTrunkGeo = cm
      ? cm.mergeGeometries(THREE, [
          { geo: new THREE.CylinderGeometry(0.16, 0.30, 2.05, 7), matrix: tm(0, 1.02, 0) },
          { geo: new THREE.CylinderGeometry(0.08, 0.14, 1.35, 5), matrix: tm(0.32, 2.15, 0.14, 0.25, 0.2, -0.58) },
          { geo: new THREE.CylinderGeometry(0.08, 0.13, 1.30, 5), matrix: tm(-0.30, 2.12, -0.14, -0.22, -0.2, 0.56) },
          { geo: new THREE.CylinderGeometry(0.07, 0.12, 1.18, 5), matrix: tm(0.04, 2.18, -0.28, -0.50, 0.0, 0.10) },
        ])
      : new THREE.CylinderGeometry(0.18, 0.28, 1.8, 6).translate(0, 0.9, 0);

    const boughCardGeo = cm
      ? cm.createCurvedLeafGeo(THREE, { width: 2.35, length: 2.45, lift: 0.45, arch: 0.58, vFold: 0.24, segW: 3, segL: 5 })
      : new THREE.PlaneGeometry(2.4, 2.4);
    const crownParts = [];
    const cSeed = seededRand(818);
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2 + cSeed() * 0.25;
      const tier = k % 2;
      const cy = tier === 0 ? 2.25 : 2.95;
      const cr = tier === 0 ? 0.26 : 0.10;
      const pitch = tier === 0 ? -0.22 : -0.68;
      const sc = 0.88 + cSeed() * 0.36;
      crownParts.push({
        geo: boughCardGeo,
        matrix: tm(Math.sin(ang) * cr, cy, Math.cos(ang) * cr, pitch, ang, (cSeed() - 0.5) * 0.35, sc, sc, sc),
      });
    }
    const bgCrownGeo = cm ? cm.mergeGeometries(THREE, crownParts) : boughCardGeo;
    const bgTreeTex = cm ? cm.getTreeCanopyTexture(THREE) : null;
    const bgCrownMat = bgTreeTex
      ? new THREE.MeshStandardMaterial({
          map: bgTreeTex,
          color: 0xffffff,
          alphaTest: 0.40,
          side: THREE.DoubleSide,
          roughness: 0.84,
        })
      : new THREE.MeshStandardMaterial({ color: 0x2f6834, roughness: 0.85, side: THREE.DoubleSide });

    const bgTrunks = new THREE.InstancedMesh(bgTrunkGeo, new THREE.MeshStandardMaterial({ color: 0x4d331d, roughness: 0.92 }), treeCount);
    const bgCrowns = new THREE.InstancedMesh(bgCrownGeo, bgCrownMat, treeCount);
    bgCrowns.castShadow = true;
    bgCrowns.receiveShadow = true;
    if (bgTreeTex) {
      bgCrowns.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: bgTreeTex,
        alphaTest: 0.40,
      });
    }
    const tRng = seededRand(888);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < treeCount; i++) {
      const ang = tRng() * Math.PI * 2;
      const dist = 24 + tRng() * 48;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      const ty = valleyHeight(tx, tz) - 0.1;
      const sc = 0.78 + tRng() * 1.18;
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, tRng() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.9 + tRng() * 0.36), sc);
      dummy.updateMatrix();
      bgTrunks.setMatrixAt(i, dummy.matrix);
      bgCrowns.setMatrixAt(i, dummy.matrix);
      tmpCol.setHSL(0.28 + (tRng() - 0.5) * 0.05, 0.16, 0.78 + tRng() * 0.20);
      bgCrowns.setColorAt(i, tmpCol);
    }
    bgTrunks.instanceMatrix.needsUpdate = true;
    bgCrowns.instanceMatrix.needsUpdate = true;
    if (bgCrowns.instanceColor) bgCrowns.instanceColor.needsUpdate = true;
    scene.add(bgTrunks, bgCrowns);

    // -----------------------------------------------------------------------
    // 4. Central High-Detail Furrowed Farm Field ("soil")
    // -----------------------------------------------------------------------
    const FIELD_SIZE = 28;
    const NUM_RIDGES = 10;
    const soilGroup = new THREE.Group();

    const fieldGeo = new THREE.PlaneGeometry(FIELD_SIZE, FIELD_SIZE, 96, 96);
    fieldGeo.rotateX(-Math.PI / 2);
    const fPos = fieldGeo.attributes.position;
    function fieldRidgeHeight(z) {
      // 10 crisp parallel ridges running along X-axis
      const phase = ((z + FIELD_SIZE / 2) / FIELD_SIZE) * NUM_RIDGES * Math.PI * 2;
      return Math.sin(phase - Math.PI / 2) * 0.21 + 0.12;
    }
    for (let i = 0; i < fPos.count; i++) {
      const x = fPos.getX(i);
      const z = fPos.getZ(i);
      const edgeFade = clamp((FIELD_SIZE / 2 - Math.max(Math.abs(x), Math.abs(z))) / 1.4, 0, 1);
      fPos.setY(i, fieldRidgeHeight(z) * edgeFade);
    }
    fieldGeo.computeVertexNormals();

    const soilMat = new THREE.MeshStandardMaterial({
      map: soilTex.albedo,
      bumpMap: soilTex.bump,
      bumpScale: 0.18,
      roughnessMap: soilTex.rough,
      roughness: 0.88,
      metalness: 0.04,
      color: 0x9b704e,
    });
    const fieldMesh = new THREE.Mesh(fieldGeo, soilMat);
    fieldMesh.receiveShadow = true;
    fieldMesh.castShadow = false;
    soilGroup.add(fieldMesh);

    // Raised grassy bund border framing the field
    const bundMat = new THREE.MeshStandardMaterial({ color: 0x3b7838, roughness: 0.88 });
    const bundGeoX = new THREE.BoxGeometry(FIELD_SIZE + 1.4, 0.44, 0.9);
    const bundGeoZ = new THREE.BoxGeometry(0.9, 0.44, FIELD_SIZE + 0.6);
    const bN = new THREE.Mesh(bundGeoX, bundMat); bN.position.set(0, -0.05, -FIELD_SIZE / 2 - 0.2); bN.receiveShadow = true;
    const bS = new THREE.Mesh(bundGeoX, bundMat); bS.position.set(0, -0.05, FIELD_SIZE / 2 + 0.2); bS.receiveShadow = true;
    const bW = new THREE.Mesh(bundGeoZ, bundMat); bW.position.set(-FIELD_SIZE / 2 - 0.2, -0.05, 0); bW.receiveShadow = true;
    const bE = new THREE.Mesh(bundGeoZ, bundMat); bE.position.set(FIELD_SIZE / 2 + 0.2, -0.05, 0); bE.receiveShadow = true;
    soilGroup.add(bN, bS, bW, bE);

    // Weathered wooden farm corner & fence posts
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6e5034, roughness: 0.94 });
    const postGeo = new THREE.CylinderGeometry(0.11, 0.14, 1.35, 7);
    const railGeoX = new THREE.BoxGeometry(FIELD_SIZE + 0.6, 0.11, 0.08);
    const railGeoZ = new THREE.BoxGeometry(0.08, 0.11, FIELD_SIZE + 0.6);
    [-1, 1].forEach((sz) => {
      for (let i = -3; i <= 3; i++) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(i * 4.7, 0.48, sz * (FIELD_SIZE / 2 + 0.25));
        post.castShadow = true;
        soilGroup.add(post);
      }
      const rail = new THREE.Mesh(railGeoX, postMat);
      rail.position.set(0, 0.88, sz * (FIELD_SIZE / 2 + 0.25));
      rail.castShadow = true;
      soilGroup.add(rail);
    });
    [-1, 1].forEach((sx) => {
      for (let i = -2; i <= 2; i++) {
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(sx * (FIELD_SIZE / 2 + 0.25), 0.48, i * 4.7);
        post.castShadow = true;
        soilGroup.add(post);
      }
      const rail = new THREE.Mesh(railGeoZ, postMat);
      rail.position.set(sx * (FIELD_SIZE / 2 + 0.25), 0.88, 0);
      rail.castShadow = true;
      soilGroup.add(rail);
    });

    // Furrow rainwater sheen strips (fade in smoothly during heavy rain > 1300 mm)
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x1e3346,
      roughness: 0.16,
      metalness: 0.24,
      transparent: true,
      opacity: 0.0,
    });
    const waterStrips = new THREE.Group();
    const stripGeo = new THREE.PlaneGeometry(FIELD_SIZE - 1.6, 0.92);
    stripGeo.rotateX(-Math.PI / 2);
    for (let r = 0; r < NUM_RIDGES; r++) {
      const zCenter = -FIELD_SIZE / 2 + (r + 0.5) * (FIELD_SIZE / NUM_RIDGES);
      const troughZ = zCenter + (FIELD_SIZE / NUM_RIDGES) * 0.5;
      if (troughZ > FIELD_SIZE / 2 - 1.0) continue;
      const strip = new THREE.Mesh(stripGeo, waterMat);
      strip.position.set(0, -0.02, troughZ);
      waterStrips.add(strip);
    }
    soilGroup.add(waterStrips);

    // Instanced border grass blades & scattered field pebbles
    const grassCount = 260;
    const gBladeGeo = new THREE.ConeGeometry(0.08, 0.56, 4);
    gBladeGeo.translate(0, 0.28, 0);
    const grassBorder = new THREE.InstancedMesh(
      gBladeGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b8a3c, roughness: 0.78 }),
      grassCount
    );
    const gRng = seededRand(9012);
    for (let i = 0; i < grassCount; i++) {
      const side = i % 4;
      const posAlong = (gRng() - 0.5) * (FIELD_SIZE + 0.8);
      const jitter = (gRng() - 0.5) * 0.5;
      let gx = 0, gz = 0;
      if (side === 0) { gx = posAlong; gz = -FIELD_SIZE / 2 - 0.2 + jitter; }
      else if (side === 1) { gx = posAlong; gz = FIELD_SIZE / 2 + 0.2 + jitter; }
      else if (side === 2) { gx = -FIELD_SIZE / 2 - 0.2 + jitter; gz = posAlong; }
      else { gx = FIELD_SIZE / 2 + 0.2 + jitter; gz = posAlong; }
      dummy.position.set(gx, 0.14, gz);
      dummy.rotation.set((gRng() - 0.5) * 0.28, gRng() * Math.PI * 2, (gRng() - 0.5) * 0.28);
      dummy.scale.set(0.7 + gRng() * 0.8, 0.7 + gRng() * 1.1, 0.7 + gRng() * 0.8);
      dummy.updateMatrix();
      grassBorder.setMatrixAt(i, dummy.matrix);
    }
    grassBorder.instanceMatrix.needsUpdate = true;
    soilGroup.add(grassBorder);

    tagInteractive(soilGroup, "soil");
    scene.add(soilGroup);

    // -----------------------------------------------------------------------
    // 5. Unique Real-Life Botanical 3D Crop Field ("plant")
    //    Delegated to window.KisanMitraCropModels3D (55 M1 + 22 M2 explicit crops)
    // -----------------------------------------------------------------------
    const plantRoot = new THREE.Group();
    scene.add(plantRoot);

    let activeCropKey = "";
    let animatedParts = []; // { mesh, origins, amp }
    let plantHighlightMats = [];
    let growthPulse = 0;
    let swapGrowProgress = 1.0;

    function rebuildCropField(cropName) {
      const nextKey = normCropKey(cropName);
      if (nextKey === activeCropKey && animatedParts.length > 0) return;
      const isSwap = activeCropKey !== "";
      activeCropKey = nextKey;

      while (plantRoot.children.length) {
        const ch = plantRoot.children[0];
        plantRoot.remove(ch);
        if (ch.geometry) ch.geometry.dispose();
        if (ch.customDepthMaterial) ch.customDepthMaterial.dispose();
        // Dispose material ONLY — keep shared procedural CanvasTextures cached in KisanMitraCropModels3D!
        if (ch.material) ch.material.dispose();
      }
      animatedParts = [];
      plantHighlightMats = [];

      if (window.KisanMitraCropModels3D) {
        const built = window.KisanMitraCropModels3D.buildCropField({
          THREE,
          cropName,
          plantRoot,
          fieldSize: FIELD_SIZE,
          numRidges: NUM_RIDGES,
        });
        animatedParts = built.animatedParts;
        plantHighlightMats = built.highlightMats;
      }

      swapGrowProgress = isSwap && !prefersReducedMotion ? 0.0 : 1.0;
      tagInteractive(plantRoot, "plant");
    }

    // -----------------------------------------------------------------------
    // 6. High-Detail Luminous Sun ("sun")
    // -----------------------------------------------------------------------
    const sunGroup = new THREE.Group();
    sunGroup.position.copy(sunWorldPos);

    const sunUniforms = {
      uTime: { value: 0 },
      uCore: { value: new THREE.Color(0xfffde6) },
      uMid: { value: new THREE.Color(0xffc933) },
      uEdge: { value: new THREE.Color(0xf97316) },
    };
    const sunCoreMat = new THREE.ShaderMaterial({
      uniforms: sunUniforms,
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          vNormal = normalize(normalMatrix * normal);
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uCore;
        uniform vec3 uMid;
        uniform vec3 uEdge;
        varying vec3 vNormal;
        varying vec3 vPos;
        void main() {
          float turb = sin(vPos.x * 2.2 + uTime * 1.4) * cos(vPos.y * 2.4 - uTime * 1.1) * sin(vPos.z * 2.0 + uTime * 0.8);
          float rim = 1.0 - abs(vNormal.z);
          vec3 col = mix(uCore, uMid, clamp(rim * 0.9 + turb * 0.25, 0.0, 1.0));
          col = mix(col, uEdge, smoothstep(0.55, 1.0, rim));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 24), sunCoreMat);
    sunGroup.add(sunDisc);

    const coronaSprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe89e,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    coronaSprite.scale.set(18, 18, 1);
    sunGroup.add(coronaSprite);

    const raySprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: starTex,
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    raySprite.scale.set(22, 22, 1);
    sunGroup.add(raySprite);

    const flareRing1 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flareTex,
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.26,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    flareRing1.scale.set(5.5, 5.5, 1);
    flareRing1.position.set(10, -6.5, 12);
    sunGroup.add(flareRing1);

    const flareRing2 = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flareTex,
      color: 0xfde68a,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }));
    flareRing2.scale.set(3.2, 3.2, 1);
    flareRing2.position.set(15, -9.8, 18);
    sunGroup.add(flareRing2);

    // Oversized invisible click hit sphere so clicking the sun is effortless
    const sunHit = new THREE.Mesh(
      new THREE.SphereGeometry(5.6, 12, 12),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false })
    );
    sunGroup.add(sunHit);

    tagInteractive(sunGroup, "sun");
    scene.add(sunGroup);

    // -----------------------------------------------------------------------
    // 7. Soft Naturalistic Clouds, High-Velocity Rain & 3D Lightning Bolts ("clouds")
    // -----------------------------------------------------------------------
    const cloudPuffTex = createCloudPuffTexture(THREE);
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.90,
    });
    const cloudSpriteMat = new THREE.SpriteMaterial({
      map: cloudPuffTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const cloudClusters = [];
    const cloudLayout = [
      { x: 10.5, y: 14.5, z: -26.0, s: 1.48, sp: 0.42 },
      { x: -1.5, y: 15.8, z: -32.0, s: 1.28, sp: 0.34 },
      { x: 22.0, y: 15.4, z: -18.0, s: 1.38, sp: 0.38 },
      { x: -16.0, y: 14.8, z: -22.0, s: 1.18, sp: 0.30 },
      { x: 4.0, y: 14.2, z: -14.0, s: 1.12, sp: 0.46 },
      { x: 16.0, y: 16.8, z: -36.0, s: 1.55, sp: 0.28 },
    ];
    const cRng = seededRand(555);
    cloudLayout.forEach((cfg) => {
      const cl = new THREE.Group();
      const puffSpecs = [
        [0, 0, 0, 2.3], [-2.1, -0.35, 0.35, 1.75], [2.2, -0.3, -0.2, 1.85],
        [0.95, 1.05, 0.25, 1.55], [-0.95, 0.85, -0.45, 1.45], [3.6, -0.65, 0.15, 1.25],
      ];
      puffSpecs.forEach(([px, py, pz, pr]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(pr, 18, 14), cloudMat);
        puff.position.set(px + (cRng() - 0.5) * 0.3, py, pz + (cRng() - 0.5) * 0.3);
        puff.scale.set(1.22, 0.72, 1.08);
        cl.add(puff);
        // Soft billowy sprite puff for naturalistic cloud edges
        const sp = new THREE.Sprite(cloudSpriteMat);
        sp.position.copy(puff.position);
        sp.position.y += 0.22;
        sp.scale.set(pr * 3.1, pr * 2.1, 1);
        cl.add(sp);
      });
      cl.position.set(cfg.x, cfg.y, cfg.z);
      cl.scale.setScalar(cfg.s);
      cl.userData.baseX = cfg.x;
      cl.userData.baseScale = cfg.s;
      cl.userData.speed = cfg.sp;
      cloudsGroup.add(cl);
      cloudClusters.push(cl);
    });
    tagInteractive(cloudsGroup, "clouds");
    scene.add(cloudsGroup);

    // High-Velocity Rain Streak System (up to 2,800 slanted streaks)
    const MAX_DROPS = 2800;
    const rainPos = new Float32Array(MAX_DROPS * 6);
    const rainSeeds = [];
    const rRng = seededRand(7777);
    for (let i = 0; i < MAX_DROPS; i++) {
      rainSeeds.push({
        x: (rRng() - 0.5) * 44,
        y: rRng() * 24,
        z: (rRng() - 0.5) * 44,
        speed: 14 + rRng() * 9,
      });
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
    const rainMat = new THREE.LineBasicMaterial({
      color: 0xd0ecff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    });
    const rainLines = new THREE.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    scene.add(rainLines);

    // Subtle delicate ground rain splash rings shimmering over wet soil furrows
    const MAX_SPLASH = 65;
    const splashGeo = new THREE.PlaneGeometry(0.42, 0.42);
    splashGeo.rotateX(-Math.PI / 2);
    const splashMat = new THREE.MeshBasicMaterial({
      map: splashTex,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    const splashMesh = new THREE.InstancedMesh(splashGeo, splashMat, MAX_SPLASH);
    const splashStates = [];
    for (let i = 0; i < MAX_SPLASH; i++) {
      splashStates.push({
        x: (rRng() - 0.5) * (FIELD_SIZE - 2),
        z: (rRng() - 0.5) * (FIELD_SIZE - 2),
        age: rRng(),
        life: 0.35 + rRng() * 0.25,
      });
      dummy.position.set(0, -10, 0);
      dummy.scale.setScalar(0.01);
      dummy.updateMatrix();
      splashMesh.setMatrixAt(i, dummy.matrix);
    }
    splashMesh.instanceMatrix.needsUpdate = true;
    scene.add(splashMesh);

    // 3D Branching Lightning Bolt System
    const lightningGroup = new THREE.Group();
    scene.add(lightningGroup);
    let lightningTimer = 0;
    let lightningCooldown = 2.6;
    let flashIntensity = 0;
    let cameraShake = 0;

    function buildBoltGeometry(startX, startY, startZ, endY) {
      const segs = [];
      let cx = startX, cy = startY, cz = startZ;
      const steps = 11;
      for (let i = 0; i < steps; i++) {
        const ny = lerp(startY, endY, (i + 1) / steps);
        const nx = cx + (Math.random() - 0.5) * 3.1;
        const nz = cz + (Math.random() - 0.5) * 2.2;
        segs.push(cx, cy, cz, nx, ny, nz);
        // Secondary forks
        if (i >= 2 && i <= 7 && Math.random() < 0.55) {
          let bx = nx, by = ny, bz = nz;
          for (let f = 0; f < 3; f++) {
            const bnx = bx + (Math.random() - 0.5) * 2.8;
            const bny = by - 1.6 - Math.random() * 1.4;
            const bnz = bz + (Math.random() - 0.5) * 1.8;
            segs.push(bx, by, bz, bnx, bny, bnz);
            bx = bnx; by = bny; bz = bnz;
          }
        }
        cx = nx; cy = ny; cz = nz;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(segs, 3));
      return g;
    }

    function triggerLightning() {
      // Clear previous bolts
      while (lightningGroup.children.length) {
        const c = lightningGroup.children[0];
        lightningGroup.remove(c);
        if (c.geometry) c.geometry.dispose();
        if (c.material) c.material.dispose();
      }
      const sx = -10 + Math.random() * 24;
      const sz = -22 + Math.random() * 12;
      const bGeo = buildBoltGeometry(sx, 17.5, sz, 0.4);
      const core = new THREE.LineSegments(bGeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1.0 }));
      const halo = new THREE.LineSegments(bGeo.clone(), new THREE.LineBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending }));
      lightningGroup.add(core, halo);
      lightningLight.position.set(sx, 18, sz + 4);
      lightningTimer = 0.28;
      flashIntensity = 1.0;
      cameraShake = 1.0;
      thunderAudio.playRumble();
    }

    // -----------------------------------------------------------------------
    // 8. Dynamic Environment & Weather Controller
    // -----------------------------------------------------------------------
    let activeRainCount = 0;
    let rainSpeedMult = 1.0;
    let windStrength = 1.0;
    let stormMode = false;

    function getWeatherState() {
      const r = Number(currentParams.rainfall ?? 900);
      if (r >= 1800) return "Thunderstorm";
      if (r >= 1200) return "Heavy Rain";
      if (r >= 300) return "Light Showers";
      return Number(currentParams.temperature ?? 24) > 32 ? "Hot & Sunny" : "Sunny";
    }

    function applyEnvironment() {
      const temp = Number(currentParams.temperature ?? 24);
      const rain = Number(currentParams.rainfall ?? 900);
      const isDark = currentParams.theme === "dark";

      const stormT = clamp((rain - 900) / 1400, 0, 1);
      const rainT = clamp((rain - 250) / 2200, 0, 1);
      stormMode = rain >= 1800;

      // Sky colors (vivid blue daylight vs rich twilight dark vs dramatic monsoon storm)
      const clearZ = new THREE.Color(isDark ? 0x0b1836 : 0x1458b8);
      const clearM = new THREE.Color(isDark ? 0x1e3a6e : 0x3b8ce8);
      const clearH = new THREE.Color(isDark ? 0x6b5368 : 0xcbe8ff);

      const stormZ = new THREE.Color(0x162234);
      const stormM = new THREE.Color(0x283a52);
      const stormH = new THREE.Color(0x46586f);

      skyUniforms.uZenith.value.copy(clearZ).lerp(stormZ, stormT);
      skyUniforms.uMid.value.copy(clearM).lerp(stormM, stormT);
      skyUniforms.uHorizon.value.copy(clearH).lerp(stormH, stormT);
      scene.fog.color.copy(skyUniforms.uHorizon.value);
      scene.fog.density = lerp(isDark ? 0.009 : 0.0075, 0.0145, stormT);

      // Sun hue & glow from temperature (dimmed behind storm clouds)
      if (temp < 18) {
        sunUniforms.uCore.value.setHex(0xf8fafc);
        sunUniforms.uMid.value.setHex(0xe0f2fe);
        sunUniforms.uEdge.value.setHex(0x93c5fd);
        sunLight.color.setHex(0xe6f2ff);
        sunGroup.scale.setScalar(0.92);
      } else if (temp <= 32) {
        sunUniforms.uCore.value.setHex(0xfffde6);
        sunUniforms.uMid.value.setHex(0xffcf3d);
        sunUniforms.uEdge.value.setHex(0xf59e0b);
        sunLight.color.setHex(isDark ? 0xffd2a1 : 0xfff1cc);
        sunGroup.scale.setScalar(1.0);
      } else {
        sunUniforms.uCore.value.setHex(0xfff7d6);
        sunUniforms.uMid.value.setHex(0xfb923c);
        sunUniforms.uEdge.value.setHex(0xea580c);
        sunLight.color.setHex(0xffc994);
        sunGroup.scale.setScalar(1.22);
      }

      const sunVis = lerp(1.0, 0.28, stormT);
      skyUniforms.uSunGlowStrength.value = (isDark ? 0.72 : 0.90) * sunVis;
      coronaSprite.material.opacity = 0.92 * sunVis;
      raySprite.material.opacity = 0.65 * sunVis;
      flareRing1.material.opacity = 0.25 * (1 - stormT);
      flareRing2.material.opacity = 0.20 * (1 - stormT);

      sunLight.intensity = lerp(isDark ? 1.05 : 1.58, 0.42, stormT);
      hemiLight.intensity = lerp(isDark ? 0.56 : 0.76, 0.36, stormT);
      ambLight.intensity = lerp(0.18, 0.12, stormT);
      renderer.toneMappingExposure = lerp(isDark ? 1.08 : 1.05, 0.96, stormT);

      // Soil moisture & heat response
      const drySoil = new THREE.Color(temp > 32 ? 0xc09266 : 0x9b704e);
      const wetSoil = new THREE.Color(0x3a2415);
      soilMat.color.copy(drySoil).lerp(wetSoil, rainT);
      soilMat.roughness = lerp(0.95, 0.40, rainT);
      waterMat.opacity = clamp((rain - 1350) / 1400, 0, 0.26);

      // Cloud density & cumulonimbus storm darkening
      const cloudBright = new THREE.Color(isDark ? 0xa5b4fc : 0xffffff);
      const cloudDark = new THREE.Color(0x334155);
      cloudMat.color.copy(cloudBright).lerp(cloudDark, stormT);
      cloudSpriteMat.color.copy(cloudBright).lerp(cloudDark, stormT * 0.92);
      cloudClusters.forEach((cl) => {
        cl.scale.setScalar(cl.userData.baseScale * lerp(0.92, 1.38, rainT));
      });

      // Rain & wind scaling
      if (rain < 260) {
        activeRainCount = 0;
        rainSpeedMult = 0.8;
        windStrength = 0.9;
        splashMat.opacity = 0;
      } else if (rain < 1200) {
        const lt = (rain - 260) / 940;
        activeRainCount = Math.round(lerp(280, 950, lt));
        rainSpeedMult = lerp(0.9, 1.35, lt);
        windStrength = lerp(1.0, 1.5, lt);
        rainMat.opacity = lerp(0.32, 0.50, lt);
        splashMat.opacity = lerp(0.08, 0.16, lt);
      } else if (rain < 2000) {
        const ht = (rain - 1200) / 800;
        activeRainCount = Math.round(lerp(950, 1950, ht));
        rainSpeedMult = lerp(1.35, 2.2, ht);
        windStrength = lerp(1.5, 2.4, ht);
        rainMat.opacity = lerp(0.50, 0.65, ht);
        splashMat.opacity = lerp(0.16, 0.24, ht);
      } else {
        const mt = clamp((rain - 2000) / 1500, 0, 1);
        activeRainCount = Math.round(lerp(1950, MAX_DROPS, mt));
        rainSpeedMult = lerp(2.2, 3.3, mt);
        windStrength = lerp(2.4, 3.5, mt);
        rainMat.opacity = lerp(0.65, 0.80, mt);
        splashMat.opacity = lerp(0.24, 0.32, mt);
      }
      rainGeo.setDrawRange(0, activeRainCount * 2);
      splashMesh.visible = activeRainCount > 0;

      // Update crops
      rebuildCropField(currentParams.crop);
    }

    applyEnvironment();

    // -----------------------------------------------------------------------
    // 9. Orbit, Zoom, Raycast Hover & Click Disambiguation
    // -----------------------------------------------------------------------
    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    let hoveredType = null;
    let isDragging = false;
    let lastX = 0, lastY = 0, dragDist = 0;

    function pickInteractive(evt) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNDC.x = ((evt.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
      pointerNDC.y = -((evt.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
      raycaster.setFromCamera(pointerNDC, camera);
      const targets = [sunGroup, cloudsGroup, plantRoot, soilGroup];
      const hits = raycaster.intersectObjects(targets, true);
      for (let i = 0; i < hits.length; i++) {
        const t = hits[i].object.userData && hits[i].object.userData.interactiveType;
        if (t) return t;
      }
      return null;
    }

    function setHover(type, evt) {
      if (type !== hoveredType) {
        if (hoveredType === "plant") {
          plantHighlightMats.forEach((m) => { m.emissive.setHex(0x000000); m.emissiveIntensity = 0; });
        } else if (hoveredType === "soil") {
          soilMat.emissive.setHex(0x000000); soilMat.emissiveIntensity = 0;
        } else if (hoveredType === "clouds") {
          cloudMat.emissive.setHex(0x000000); cloudMat.emissiveIntensity = 0;
        }
        hoveredType = type;
        if (hoveredType === "plant") {
          plantHighlightMats.forEach((m) => { m.emissive.setHex(0x4ade80); m.emissiveIntensity = 0.14; });
        } else if (hoveredType === "soil") {
          soilMat.emissive.setHex(0x38bdf8); soilMat.emissiveIntensity = 0.10;
        } else if (hoveredType === "clouds") {
          cloudMat.emissive.setHex(0x60a5fa); cloudMat.emissiveIntensity = 0.14;
        }
      }

      if (hoveredType) {
        renderer.domElement.style.cursor = "pointer";
        if (tooltipEl && evt) {
          const i18nTip = window.KisanI18n ? window.KisanI18n.t(`sim.hover.${hoveredType}`) : "";
          tooltipEl.textContent = i18nTip || HOVER_LABELS[hoveredType] || "";
          tooltipEl.hidden = false;
          const rect = container.getBoundingClientRect();
          tooltipEl.style.left = `${clamp(evt.clientX - rect.left + 14, 12, rect.width - 250)}px`;
          tooltipEl.style.top = `${clamp(evt.clientY - rect.top - 36, 12, rect.height - 36)}px`;
        }
      } else {
        renderer.domElement.style.cursor = isDragging ? "grabbing" : "grab";
        if (tooltipEl) tooltipEl.hidden = true;
      }
    }

    renderer.domElement.addEventListener("pointerdown", (e) => {
      isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
      renderer.domElement.setPointerCapture(e.pointerId);
      renderer.domElement.style.cursor = "grabbing";
    });
    renderer.domElement.addEventListener("pointermove", (e) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        dragDist += Math.hypot(dx, dy);
        targetSph.theta -= dx * 0.0075;
        targetSph.phi = clamp(targetSph.phi - dy * 0.0055, 0.55, 1.50);
        if (tooltipEl) tooltipEl.hidden = true;
      } else {
        setHover(pickInteractive(e), e);
      }
    });
    function onUp(e) {
      if (!isDragging) return;
      isDragging = false;
      try { renderer.domElement.releasePointerCapture(e.pointerId); } catch (_err) { /* ignore */ }
      if (dragDist < 6) {
        onSelect(pickInteractive(e) || null);
      }
      setHover(pickInteractive(e), e);
    }
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointercancel", onUp);
    renderer.domElement.addEventListener("pointerleave", () => { if (!isDragging) setHover(null); });
    renderer.domElement.addEventListener("wheel", (e) => {
      e.preventDefault();
      targetSph.radius = clamp(targetSph.radius + e.deltaY * 0.012, 10.5, 42.0);
    }, { passive: false });

    function syncSize() {
      const w = Math.max(Math.round(container.clientWidth), 300);
      const h = Math.max(Math.round(container.clientHeight), 260);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
    }

    const ro = new ResizeObserver(() => {
      syncSize();
    });
    ro.observe(container);
    const onResizeEvent = () => syncSize();
    window.addEventListener("resize", onResizeEvent);
    document.addEventListener("fullscreenchange", onResizeEvent);
    document.addEventListener("webkitfullscreenchange", onResizeEvent);

    // -----------------------------------------------------------------------
    // 10. Animation Loop (60fps Instanced Wind Waves, Rain, Lightning & Shake)
    // -----------------------------------------------------------------------
    let rafId = null;
    let lastTime = performance.now();
    const mDummy = new THREE.Object3D();

    function animate(now) {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastTime) * 0.001, 0.05);
      lastTime = now;
      const t = now * 0.001;

      sunUniforms.uTime.value = t;
      raySprite.material.rotation = t * 0.08;

      // Damped camera + micro thunder rumble shake
      curSph.theta = lerp(curSph.theta, targetSph.theta, 0.09);
      curSph.phi = lerp(curSph.phi, targetSph.phi, 0.09);
      curSph.radius = lerp(curSph.radius, targetSph.radius, 0.09);
      const sinP = Math.sin(curSph.phi);
      let shakeX = 0, shakeY = 0;
      if (cameraShake > 0.01) {
        shakeX = (Math.random() - 0.5) * 0.42 * cameraShake;
        shakeY = (Math.random() - 0.5) * 0.32 * cameraShake;
        cameraShake = Math.max(0, cameraShake - dt * 2.4);
      }
      camera.position.set(
        orbitTarget.x + curSph.radius * sinP * Math.sin(curSph.theta) + shakeX,
        orbitTarget.y + curSph.radius * Math.cos(curSph.phi) + shakeY,
        orbitTarget.z + curSph.radius * sinP * Math.cos(curSph.theta)
      );
      camera.lookAt(orbitTarget);

      // Cloud drift
      if (!prefersReducedMotion) {
        const driftMult = lerp(1.0, 2.8, clamp(windStrength / 3.2, 0, 1));
        cloudClusters.forEach((cl) => {
          cl.position.x = cl.userData.baseX + Math.sin(t * 0.14 * driftMult + cl.userData.speed * 10) * 4.5;
        });
      }

      // Growth-transition animation (380ms cubic ease-out on crop swap) + pulse + rolling wind waves
      let pulseScale = 1.0;
      if (growthPulse > 0) {
        growthPulse = Math.max(0, growthPulse - dt * 1.5);
        pulseScale = 1.0 + Math.sin((1 - growthPulse) * Math.PI) * 0.22;
      }
      const growing = swapGrowProgress < 1.0;
      if (growing) {
        swapGrowProgress = Math.min(1.0, swapGrowProgress + dt / 0.38);
      }
      const easeGrow = 1 - Math.pow(1 - swapGrowProgress, 3);
      const scaleYMult = Math.max(0.08, easeGrow) * pulseScale;
      const scaleXZMult = (0.72 + 0.28 * easeGrow) * pulseScale;

      if (!prefersReducedMotion || growthPulse > 0 || growing) {
        const wFreq = lerp(1.5, 4.2, clamp((windStrength - 1) / 2.5, 0, 1));
        for (let pIdx = 0; pIdx < animatedParts.length; pIdx++) {
          const part = animatedParts[pIdx];
          const origins = part.origins;
          for (let i = 0; i < origins.length; i++) {
            const o = origins[i];
            const wave = prefersReducedMotion
              ? 0
              : Math.sin(t * wFreq + o.x * 0.25 + o.z * 0.20 + o.seed) * part.amp * windStrength;
            mDummy.position.set(o.x, o.y, o.z);
            mDummy.rotation.set(wave * 0.45, o.rotY, wave);
            mDummy.scale.set(o.scale * scaleXZMult, o.scale * scaleYMult, o.scale * scaleXZMult);
            mDummy.updateMatrix();
            part.mesh.setMatrixAt(i, mDummy.matrix);
          }
          part.mesh.instanceMatrix.needsUpdate = true;
        }
      }

      // High-velocity slanted rain streaks + ground splash rings
      if (activeRainCount > 0 && !prefersReducedMotion) {
        const slant = 0.22 * windStrength;
        const streakLen = lerp(0.85, 2.15, clamp(windStrength / 3.5, 0, 1));
        const pArr = rainGeo.attributes.position.array;
        for (let i = 0; i < activeRainCount; i++) {
          const d = rainSeeds[i];
          d.y -= d.speed * rainSpeedMult * dt;
          d.x -= slant * d.speed * 0.35 * dt;
          if (d.y < 0.05) {
            d.y = 19 + Math.random() * 5;
            d.x = (Math.random() - 0.5) * 44;
          }
          const b = i * 6;
          pArr[b] = d.x;
          pArr[b + 1] = d.y;
          pArr[b + 2] = d.z;
          pArr[b + 3] = d.x + slant * streakLen * 0.42;
          pArr[b + 4] = d.y + streakLen;
          pArr[b + 5] = d.z;
        }
        rainGeo.attributes.position.needsUpdate = true;

        for (let i = 0; i < MAX_SPLASH; i++) {
          const s = splashStates[i];
          s.age += dt;
          if (s.age > s.life) {
            s.age = 0;
            s.x = (Math.random() - 0.5) * (FIELD_SIZE - 2);
            s.z = (Math.random() - 0.5) * (FIELD_SIZE - 2);
          }
          const sc = 0.25 + (s.age / s.life) * 0.65;
          mDummy.position.set(s.x, 0.22, s.z);
          mDummy.rotation.set(0, 0, 0);
          mDummy.scale.set(sc, 1, sc);
          mDummy.updateMatrix();
          splashMesh.setMatrixAt(i, mDummy.matrix);
        }
        splashMesh.instanceMatrix.needsUpdate = true;
      }

      // Storm lightning scheduler & double-flicker illumination flash
      if (stormMode && !prefersReducedMotion) {
        lightningCooldown -= dt;
        if (lightningCooldown <= 0) {
          triggerLightning();
          const freq = clamp((Number(currentParams.rainfall) - 1800) / 1700, 0, 1);
          lightningCooldown = lerp(4.8, 1.9, freq) + Math.random() * 1.6;
        }
      }
      if (lightningTimer > 0) {
        lightningTimer -= dt;
        const flicker = Math.sin(lightningTimer * 65) > -0.25 ? 1.0 : 0.2;
        flashIntensity = Math.max(0, (lightningTimer / 0.28) * flicker);
        skyUniforms.uFlash.value = flashIntensity;
        lightningLight.intensity = flashIntensity * 12.0;
        lightningGroup.visible = lightningTimer > 0.04;
      } else {
        skyUniforms.uFlash.value = 0;
        lightningLight.intensity = 0;
        lightningGroup.visible = false;
      }

      renderer.render(scene, camera);
    }

    rafId = requestAnimationFrame(animate);

    return {
      updateParams(nextParams) {
        Object.assign(currentParams, nextParams || {});
        applyEnvironment();
      },
      setTheme(theme) {
        currentParams.theme = theme === "dark" ? "dark" : "light";
        applyEnvironment();
      },
      triggerGrowthPulse() {
        growthPulse = 1.0;
      },
      triggerLightning,
      setAudioEnabled(flag) {
        thunderAudio.setEnabled(flag);
      },
      getWeatherState,
      focusPart(type) {
        if (type === "sun") {
          targetSph.theta = -0.35;
          targetSph.phi = 1.06;
          targetSph.radius = 25.0;
        } else if (type === "clouds") {
          targetSph.theta = 0.55;
          targetSph.phi = 1.04;
          targetSph.radius = 25.0;
        } else if (type === "plant") {
          targetSph.theta = 0.36;
          targetSph.phi = 1.24;
          targetSph.radius = 16.5;
        } else if (type === "soil") {
          targetSph.theta = 0.52;
          targetSph.phi = 1.12;
          targetSph.radius = 21.0;
        }
      },
      resetCamera() {
        targetSph.theta = 0.22;
        targetSph.phi = 1.40;
        targetSph.radius = 29.5;
      },
      resize: syncSize,
      dispose() {
        if (rafId) cancelAnimationFrame(rafId);
        ro.disconnect();
        window.removeEventListener("resize", onResizeEvent);
        document.removeEventListener("fullscreenchange", onResizeEvent);
        document.removeEventListener("webkitfullscreenchange", onResizeEvent);
        renderer.dispose();
      },
    };
  }

  window.KisanMitraSim3D = {
    create: createSim3D,
    cropToArchetype: cropToArchetype,
    getSilhouetteLabel: getSilhouetteLabel,
  };
})();
