/* KisanMitra — Procedural Real-Life 3D Botanical Crop Models (100% Offline, Three.js r147)
 * Zero sphere/dodecahedron/icosahedron foliage blobs.
 * Every crop uses curved 3D leaf/ribbon geometries + procedural alpha-cutout CanvasTextures
 * with MeshDepthMaterial customDepthMaterial so shadows match exact leaf silhouettes.
 */

(function () {
  "use strict";

  function normKey(name) {
    return String(name || "").trim().toLowerCase().replace(/\s+/g, " ");
  }

  function seededRand(seed) {
    let s = (seed >>> 0) || 1;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function partMatrix(THREE, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    const o = new THREE.Object3D();
    o.position.set(tx || 0, ty || 0, tz || 0);
    o.rotation.set(rx || 0, ry || 0, rz || 0);
    o.scale.set(
      sx === undefined ? 1 : sx,
      sy === undefined ? 1 : sy,
      sz === undefined ? 1 : sz
    );
    o.updateMatrix();
    return o.matrix.clone();
  }

  // =========================================================================
  // 1.1 UV-Preserving Geometry Merger
  // =========================================================================
  function mergeGeometries(THREE, parts) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    let vertexOffset = 0;
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const nm = new THREE.Matrix3();

    for (let p = 0; p < parts.length; p++) {
      const part = parts[p];
      if (!part || !part.geo) continue;
      const g = part.geo.index ? part.geo.toNonIndexed() : part.geo.clone();
      const m = part.matrix || new THREE.Matrix4();
      nm.getNormalMatrix(m);
      const pos = g.attributes.position;
      let norm = g.attributes.normal;
      if (!norm) {
        g.computeVertexNormals();
        norm = g.attributes.normal;
      }
      const uv = g.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m);
        positions.push(v.x, v.y, v.z);
        n.fromBufferAttribute(norm, i).applyMatrix3(nm).normalize();
        normals.push(n.x, n.y, n.z);
        if (uv) {
          uvs.push(uv.getX(i), uv.getY(i));
        } else {
          uvs.push(0.5, 0.5);
        }
        indices.push(vertexOffset++);
      }
      g.dispose();
    }

    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    out.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    out.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    out.setIndex(indices);
    return out;
  }

  // =========================================================================
  // 1.1b Curved 3D Botanical Primitives (Anchored at petiole/base (0,0,0))
  // =========================================================================
  function createCurvedLeafGeo(THREE, opts) {
    const o = Object.assign(
      { width: 0.42, length: 0.72, lift: 0.24, arch: 0.34, vFold: 0.055, twist: 0.0, segW: 4, segL: 8 },
      opts || {}
    );
    const cols = o.segW + 1;
    const rows = o.segL + 1;
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let r = 0; r < rows; r++) {
      const t = r / o.segL; // 0 = base (petiole), 1 = tip
      const z = t * o.length;
      const yCurve = o.lift * t - o.arch * t * t;
      const twistAng = o.twist * t;
      const cosT = Math.cos(twistAng);
      const sinT = Math.sin(twistAng);

      for (let c = 0; c < cols; c++) {
        const u01 = c / o.segW;
        const u = (u01 - 0.5) * 2.0; // -1..1
        const lx = u * (o.width * 0.5);
        const ly = Math.abs(u) * o.vFold * Math.sin(t * Math.PI * 0.92 + 0.12);
        const x = lx * cosT - ly * sinT;
        const y = yCurve + lx * sinT + ly * cosT;
        positions.push(x, y, z);
        uvs.push(u01, t);
      }
    }

    for (let r = 0; r < o.segL; r++) {
      for (let c = 0; c < o.segW; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        indices.push(a, d, b, b, d, e);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createCuppedFlowerGeo(THREE, size, cupDepth) {
    const s = size || 0.22;
    const d = cupDepth === undefined ? 0.04 : cupDepth;
    const segs = 2;
    const g = new THREE.PlaneGeometry(s, s, segs, segs);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const r2 = (x * x + y * y) / Math.max((s * 0.5) * (s * 0.5), 0.0001);
      pos.setZ(i, r2 * d);
    }
    g.rotateX(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }

  function createCrossedFlowerGeo(THREE, size, tilt) {
    const a = createCuppedFlowerGeo(THREE, size, size * 0.16);
    const b = createCuppedFlowerGeo(THREE, size * 0.92, size * 0.16);
    const t = tilt === undefined ? 0.28 : tilt;
    return mergeGeometries(THREE, [
      { geo: a, matrix: partMatrix(THREE, 0, 0, 0, t, 0, 0) },
      { geo: b, matrix: partMatrix(THREE, 0, 0.012, 0, -t, Math.PI / 3, t * 0.5) },
    ]);
  }

  function createTubularShootGeo(THREE, opts) {
    const o = Object.assign({ rBase: 0.028, rTip: 0.004, height: 0.92, lean: 0.14, curve: 0.12, segs: 8, radial: 6 }, opts || {});
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= o.segs; i++) {
      const t = i / o.segs;
      const r = o.rBase + (o.rTip - o.rBase) * Math.pow(t, 1.15);
      const cy = t * o.height;
      const cx = t * o.lean + t * t * o.curve;
      for (let j = 0; j <= o.radial; j++) {
        const ang = (j / o.radial) * Math.PI * 2;
        positions.push(cx + Math.cos(ang) * r, cy, Math.sin(ang) * r);
        uvs.push(j / o.radial, t);
      }
    }
    const stride = o.radial + 1;
    for (let i = 0; i < o.segs; i++) {
      for (let j = 0; j < o.radial; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createCurvedPodGeo(THREE, opts) {
    const o = Object.assign({ rMax: 0.036, length: 0.34, bend: 0.08, segs: 9, radial: 7, profile: "chilli" }, opts || {});
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= o.segs; i++) {
      const t = i / o.segs; // 0 = stem top, 1 = pointed tip hanging down (-y)
      let rFactor;
      if (o.profile === "banana") {
        rFactor = Math.sin(t * Math.PI) * 0.85 + 0.15;
        if (t < 0.08 || t > 0.94) rFactor *= 0.55;
      } else if (o.profile === "pod") {
        rFactor = Math.sin(t * Math.PI) * 0.92 + 0.08;
      } else {
        // chilli: plump near shoulder, long sharp taper
        rFactor = Math.pow(1 - t, 0.82) * (0.45 + 0.65 * Math.sin(Math.min(1, t * 2.2) * Math.PI * 0.5));
      }
      const r = Math.max(0.002, o.rMax * rFactor);
      const cy = -t * o.length;
      const cx = Math.sin(t * Math.PI * 0.85) * o.bend + t * t * o.bend * 0.45;
      for (let j = 0; j <= o.radial; j++) {
        const ang = (j / o.radial) * Math.PI * 2;
        positions.push(cx + Math.cos(ang) * r, cy, Math.sin(ang) * r);
        uvs.push(j / o.radial, t);
      }
    }
    const stride = o.radial + 1;
    for (let i = 0; i < o.segs; i++) {
      for (let j = 0; j < o.radial; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createRingedStalkGeo(THREE, opts) {
    const o = Object.assign({ rBottom: 0.12, rTop: 0.075, height: 2.6, bendX: 0.0, bendZ: 0.0, nodeCount: 8, radial: 8 }, opts || {});
    const segs = Math.max(8, o.nodeCount * 2);
    const positions = [];
    const uvs = [];
    const indices = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const baseR = o.rBottom + (o.rTop - o.rBottom) * t;
      const nodeWave = o.nodeCount > 0 ? Math.pow(Math.abs(Math.sin(t * o.nodeCount * Math.PI)), 10) : 0;
      const r = baseR * (1.0 + nodeWave * 0.14);
      const cy = t * o.height;
      const cx = Math.sin(t * Math.PI * 0.65) * o.bendX;
      const cz = Math.sin(t * Math.PI * 0.65) * o.bendZ;
      for (let j = 0; j <= o.radial; j++) {
        const ang = (j / o.radial) * Math.PI * 2;
        positions.push(cx + Math.cos(ang) * r, cy, cz + Math.sin(ang) * r);
        uvs.push(j / o.radial, t * o.nodeCount);
      }
    }
    const stride = o.radial + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < o.radial; j++) {
        const a = i * stride + j;
        const b = a + 1;
        const c = a + stride;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function createOvalTuberGeo(THREE, rx, ry, rz) {
    // Low-poly organic sculpted rhizome/tuber using cylinder-lathe profile (no sphere blob)
    const pts = [
      new THREE.Vector2(0.002, -ry),
      new THREE.Vector2(rx * 0.68, -ry * 0.72),
      new THREE.Vector2(rx * 1.0, -ry * 0.18),
      new THREE.Vector2(rx * 0.96, ry * 0.28),
      new THREE.Vector2(rx * 0.62, ry * 0.76),
      new THREE.Vector2(0.002, ry),
    ];
    const g = new THREE.LatheGeometry(pts, 10);
    g.scale(1, 1, rz / Math.max(rx, 0.001));
    g.computeVertexNormals();
    return g;
  }

  function createBulbGeo(THREE, radius, height) {
    const pts = [
      new THREE.Vector2(0.002, 0),
      new THREE.Vector2(radius * 0.78, height * 0.12),
      new THREE.Vector2(radius * 1.05, height * 0.42),
      new THREE.Vector2(radius * 0.88, height * 0.72),
      new THREE.Vector2(radius * 0.36, height * 0.92),
      new THREE.Vector2(radius * 0.18, height * 1.08),
    ];
    const g = new THREE.LatheGeometry(pts, 12);
    g.computeVertexNormals();
    return g;
  }

  // =========================================================================
  // 1.2 Procedural Offscreen Canvas Alpha-Cutout Botanical Texture Library
  // =========================================================================
  let cachedTextures = null;

  function makeCanvas(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const ctx = c.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    return { c, ctx };
  }

  function finishTex(THREE, canvas, opts) {
    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    if (opts && opts.repeat) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function drawVeinedLeaflet(ctx, x, y, len, wid, angle, colDark, colMid, colLight, serrated) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    const steps = 14;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const w = Math.sin(t * Math.PI) * wid * (0.85 + 0.15 * (1 - t));
      const ser = serrated && i > 1 && i < steps ? (i % 2 === 0 ? 1.07 : 0.93) : 1.0;
      ctx.lineTo(w * 0.5 * ser, -t * len);
    }
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const w = Math.sin(t * Math.PI) * wid * (0.85 + 0.15 * (1 - t));
      const ser = serrated && i > 1 && i < steps ? (i % 2 === 0 ? 1.07 : 0.93) : 1.0;
      ctx.lineTo(-w * 0.5 * ser, -t * len);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(-wid * 0.5, 0, wid * 0.5, -len);
    g.addColorStop(0.0, colDark);
    g.addColorStop(0.48, colMid);
    g.addColorStop(1.0, colLight);
    ctx.fillStyle = g;
    ctx.fill();

    // Central midrib & lateral veins
    ctx.strokeStyle = colLight;
    ctx.lineWidth = Math.max(1.2, wid * 0.045);
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -len * 0.93);
    ctx.stroke();

    ctx.lineWidth = Math.max(0.8, wid * 0.022);
    ctx.globalAlpha = 0.42;
    for (let k = 1; k <= 5; k++) {
      const vt = k / 6.2;
      const vw = Math.sin(vt * Math.PI) * wid * 0.44;
      ctx.beginPath();
      ctx.moveTo(0, -vt * len);
      ctx.quadraticCurveTo(vw * 0.5, -vt * len - len * 0.04, vw, -vt * len - len * 0.09);
      ctx.moveTo(0, -vt * len);
      ctx.quadraticCurveTo(-vw * 0.5, -vt * len - len * 0.04, -vw, -vt * len - len * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  }

  function getTextureLibrary(THREE) {
    if (cachedTextures) return cachedTextures;
    const t = {};

    // Note: Canvas y=0 is top of image which maps to uv.y = 1 (tip of leaf!).
    // So leaf base sits at bottom (y = h - 8) and grows upward (-y).

    // 1. Compound Pinnate Leaf (Potato, Chickpea, Lentil, Peas, etc.)
    {
      const { c, ctx } = makeCanvas(384, 512);
      // Central rachis stem
      ctx.strokeStyle = "#4d7c2b";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(192, 504);
      ctx.lineTo(192, 128);
      ctx.stroke();
      // 3 lateral pairs + terminal leaflet
      const pairs = [
        { y: 400, len: 126, wid: 74, ang: 1.06 },
        { y: 298, len: 146, wid: 86, ang: 0.98 },
        { y: 196, len: 132, wid: 76, ang: 0.86 },
      ];
      pairs.forEach((p) => {
        drawVeinedLeaflet(ctx, 192, p.y, p.len, p.wid, p.ang, "#245721", "#3b8030", "#6ba847", true);
        drawVeinedLeaflet(ctx, 192, p.y, p.len, p.wid, -p.ang, "#245721", "#3b8030", "#6ba847", true);
      });
      drawVeinedLeaflet(ctx, 192, 152, 146, 94, 0, "#245721", "#3f8a32", "#75b64d", true);
      t.compound_pinnate = finishTex(THREE, c);
    }

    // 2. Groundnut 4-Leaflet Clover-like Compound Leaf
    {
      const { c, ctx } = makeCanvas(384, 384);
      ctx.strokeStyle = "#4f7c2b";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(192, 372);
      ctx.lineTo(192, 168);
      ctx.stroke();
      drawVeinedLeaflet(ctx, 192, 260, 146, 94, 1.04, "#2d6a24", "#458e33", "#79bc4d", false);
      drawVeinedLeaflet(ctx, 192, 260, 146, 94, -1.04, "#2d6a24", "#458e33", "#79bc4d", false);
      drawVeinedLeaflet(ctx, 192, 178, 154, 102, 0.54, "#2d6a24", "#458e33", "#82c254", false);
      drawVeinedLeaflet(ctx, 192, 178, 154, 102, -0.54, "#2d6a24", "#458e33", "#82c254", false);
      t.groundnut_quad = finishTex(THREE, c);
    }

    // 3. Trifoliate Leaf (Arhar/Tur, Moong, Urad, Soyabean, Cowpea, Moth, Kidneybeans)
    {
      const { c, ctx } = makeCanvas(384, 384);
      ctx.strokeStyle = "#477829";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(192, 376);
      ctx.lineTo(192, 210);
      ctx.stroke();
      drawVeinedLeaflet(ctx, 192, 240, 180, 104, 1.08, "#225824", "#378332", "#68b04c", false);
      drawVeinedLeaflet(ctx, 192, 240, 180, 104, -1.08, "#225824", "#378332", "#68b04c", false);
      drawVeinedLeaflet(ctx, 192, 215, 200, 118, 0, "#225824", "#3c8b36", "#71bb52", false);
      t.trifoliate_leaf = finishTex(THREE, c);
    }

    // 4. Broad Oval Veined Leaf (Chillies, Tobacco, Coffee, Mango, Apple, Orange, Jute)
    {
      const { c, ctx } = makeCanvas(320, 448);
      ctx.strokeStyle = "#3f6e25";
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(160, 442);
      ctx.lineTo(160, 392);
      ctx.stroke();
      drawVeinedLeaflet(ctx, 160, 404, 382, 210, 0, "#1c5420", "#2f7f31", "#5ca844", false);
      t.broad_oval_veined = finishTex(THREE, c);
    }

    // 5. 5-Lobed Palmate Leaf (Cotton, Mesta, Grapes, Papaya, Watermelon, Muskmelon)
    {
      const { c, ctx } = makeCanvas(384, 384);
      ctx.strokeStyle = "#486e2b";
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(192, 378);
      ctx.lineTo(192, 250);
      ctx.stroke();
      const lobes = [
        { ang: -1.42, len: 122, wid: 78 },
        { ang: -0.78, len: 186, wid: 108 },
        { ang: 0.0, len: 222, wid: 124 },
        { ang: 0.78, len: 186, wid: 108 },
        { ang: 1.42, len: 122, wid: 78 },
      ];
      lobes.forEach((l) => {
        drawVeinedLeaflet(ctx, 192, 260, l.len, l.wid, l.ang, "#1d5824", "#358034", "#63ac4a", true);
      });
      t.lobed_palmate = finishTex(THREE, c);
    }

    // 6. Deeply-Cut 7-Lobed Star Palmate Leaf (Tapioca / Cassava, Castor seed)
    {
      const { c, ctx } = makeCanvas(512, 512);
      ctx.strokeStyle = "#8a2d36"; // distinctive reddish petiole
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(256, 502);
      ctx.lineTo(256, 300);
      ctx.stroke();
      const lobes = [
        { ang: -2.02, len: 148, wid: 54 },
        { ang: -1.32, len: 214, wid: 66 },
        { ang: -0.66, len: 256, wid: 74 },
        { ang: 0.0, len: 278, wid: 78 },
        { ang: 0.66, len: 256, wid: 74 },
        { ang: 1.32, len: 214, wid: 66 },
        { ang: 2.02, len: 148, wid: 54 },
      ];
      lobes.forEach((l) => {
        drawVeinedLeaflet(ctx, 256, 306, l.len, l.wid, l.ang, "#1b4d22", "#2f7730", "#61a847", false);
      });
      t.star_palmate_7 = finishTex(THREE, c);
    }

    // 7. Cereal / Grass / Maize / Sugarcane Ribbon Blade
    {
      const { c, ctx } = makeCanvas(128, 512);
      ctx.beginPath();
      ctx.moveTo(30, 512);
      ctx.quadraticCurveTo(8, 300, 32, 128);
      ctx.quadraticCurveTo(50, 36, 64, 4);
      ctx.quadraticCurveTo(78, 36, 96, 128);
      ctx.quadraticCurveTo(120, 300, 98, 512);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, 512, 0, 0);
      g.addColorStop(0.0, "#246326");
      g.addColorStop(0.45, "#3d8d36");
      g.addColorStop(0.86, "#6ab344");
      g.addColorStop(1.0, "#a8c94b");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#b9e07a";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(64, 512);
      ctx.lineTo(64, 16);
      ctx.stroke();
      ctx.strokeStyle = "rgba(25,70,22,0.35)";
      ctx.lineWidth = 2;
      [34, 48, 80, 94].forEach((vx) => {
        ctx.beginPath();
        ctx.moveTo(vx, 512);
        ctx.quadraticCurveTo(vx < 64 ? vx - 6 : vx + 6, 260, 64 + (vx - 64) * 0.25, 42);
        ctx.stroke();
      });
      t.cereal_blade = finishTex(THREE, c);
    }

    // 8. Feathered Pinnate Palm Frond (Coconut, Arecanut)
    {
      const { c, ctx } = makeCanvas(512, 512);
      // Central thick rachis
      ctx.strokeStyle = "#4d7827";
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(256, 510);
      ctx.lineTo(256, 16);
      ctx.stroke();
      const pairs = 26;
      for (let i = 0; i < pairs; i++) {
        const f = i / (pairs - 1);
        const y = 472 - f * 432;
        const span = Math.sin(Math.pow(f, 0.72) * Math.PI * 0.96 + 0.08) * 228;
        const bladeW = 14 + (1 - Math.abs(f - 0.45)) * 7;
        const droop = 18 + f * 12;
        // Left leaflet
        ctx.beginPath();
        ctx.moveTo(256, y);
        ctx.quadraticCurveTo(256 - span * 0.55, y - 34, 256 - span, y + droop);
        ctx.quadraticCurveTo(256 - span * 0.52, y - 34 + bladeW, 256, y + 6);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? "#1f6828" : "#2d8233";
        ctx.fill();
        // Right leaflet
        ctx.beginPath();
        ctx.moveTo(256, y);
        ctx.quadraticCurveTo(256 + span * 0.55, y - 34, 256 + span, y + droop);
        ctx.quadraticCurveTo(256 + span * 0.52, y - 34 + bladeW, 256, y + 6);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? "#24722c" : "#358d3a";
        ctx.fill();
      }
      t.feather_palm_frond = finishTex(THREE, c);
    }

    // 9. Giant Split Banana Paddle Leaf
    {
      const { c, ctx } = makeCanvas(384, 512);
      ctx.beginPath();
      ctx.moveTo(192, 508);
      ctx.lineTo(192, 466);
      ctx.moveTo(186, 466);
      ctx.quadraticCurveTo(42, 438, 30, 260);
      ctx.quadraticCurveTo(22, 82, 166, 16);
      ctx.quadraticCurveTo(192, 4, 218, 16);
      ctx.quadraticCurveTo(362, 82, 354, 260);
      ctx.quadraticCurveTo(342, 438, 198, 466);
      ctx.closePath();
      const g = ctx.createLinearGradient(30, 0, 354, 0);
      g.addColorStop(0.0, "#1f6e27");
      g.addColorStop(0.5, "#429b36");
      g.addColorStop(1.0, "#1d6624");
      ctx.fillStyle = g;
      ctx.fill();
      // Parallel lateral ribs
      ctx.strokeStyle = "rgba(170,224,110,0.34)";
      ctx.lineWidth = 2;
      for (let y = 440; y > 40; y -= 14) {
        ctx.beginPath();
        ctx.moveTo(192, y);
        ctx.lineTo(36, y - 16);
        ctx.moveTo(192, y);
        ctx.lineTo(348, y - 16);
        ctx.stroke();
      }
      // Natural wind-split notches via destination-out
      ctx.globalCompositeOperation = "destination-out";
      const splits = [
        [24, 150, 128, 166], [28, 290, 118, 302],
        [360, 115, 250, 134], [356, 240, 242, 256], [344, 368, 262, 378],
      ];
      splits.forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(x1, y1 - 8);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x1, y1 + 10);
        ctx.closePath();
        ctx.fill();
      });
      ctx.globalCompositeOperation = "source-over";
      // Bright yellow-green central midrib
      ctx.strokeStyle = "#9cd159";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(192, 508);
      ctx.lineTo(192, 26);
      ctx.stroke();
      t.banana_paddle = finishTex(THREE, c);
    }

    // 10. Tropical Pleated Lance Leaf (Ginger, Turmeric, Cardamom)
    {
      const { c, ctx } = makeCanvas(256, 512);
      drawVeinedLeaflet(ctx, 128, 500, 488, 168, 0, "#195c24", "#2f8a36", "#6bbf51", false);
      t.tropical_lance = finishTex(THREE, c);
    }

    // 11. Heart-Shaped Vine Leaf (Black pepper, Sweet potato)
    {
      const { c, ctx } = makeCanvas(384, 384);
      ctx.beginPath();
      ctx.moveTo(192, 286);
      ctx.bezierCurveTo(106, 360, 16, 262, 64, 164);
      ctx.bezierCurveTo(100, 92, 162, 54, 192, 12);
      ctx.bezierCurveTo(222, 54, 284, 92, 320, 164);
      ctx.bezierCurveTo(368, 262, 278, 360, 192, 286);
      ctx.closePath();
      const g = ctx.createLinearGradient(60, 320, 300, 20);
      g.addColorStop(0.0, "#164d21");
      g.addColorStop(0.55, "#2b7a31");
      g.addColorStop(1.0, "#5ca342");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "#8bc85b";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(192, 376);
      ctx.lineTo(192, 24);
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.5;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.moveTo(192, 264);
        ctx.quadraticCurveTo(192 + s * 98, 210, 192 + s * 78, 124);
        ctx.stroke();
      });
      t.heart_vine = finishTex(THREE, c);
    }

    // 12. Feathery Lacy Leaf (Coriander, Linseed)
    {
      const { c, ctx } = makeCanvas(384, 384);
      const rng = seededRand(412);
      ctx.strokeStyle = "#3c8432";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(192, 376);
      ctx.lineTo(192, 86);
      ctx.stroke();
      const twigs = [
        [192, 290, 86, 218], [192, 290, 298, 218],
        [192, 220, 96, 140], [192, 220, 288, 140],
        [192, 148, 128, 72], [192, 148, 256, 72],
        [192, 120, 192, 42],
      ];
      twigs.forEach(([x1, y1, x2, y2]) => {
        ctx.strokeStyle = "#3c8432";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        for (let k = 0; k < 5; k++) {
          const ang = Math.atan2(y2 - y1, x2 - x1) + Math.PI / 2 + (k - 2) * 0.62 + (rng() - 0.5) * 0.25;
          drawVeinedLeaflet(ctx, x2, y2, 42 + rng() * 20, 24 + rng() * 10, ang, "#296927", "#48993b", "#86cb5c", true);
        }
      });
      t.feathery_lacy = finishTex(THREE, c);
    }

    // 13. Airy Tree Bough Canopy Cluster (Orchard trees & Distant Valley Trees!)
    {
      const { c, ctx } = makeCanvas(512, 512);
      const rng = seededRand(909);
      ctx.strokeStyle = "#4d3520";
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(256, 488);
      ctx.quadraticCurveTo(248, 340, 256, 180);
      ctx.moveTo(256, 360);
      ctx.lineTo(132, 240);
      ctx.moveTo(256, 340);
      ctx.lineTo(382, 232);
      ctx.moveTo(256, 260);
      ctx.lineTo(176, 130);
      ctx.moveTo(256, 250);
      ctx.lineTo(336, 126);
      ctx.stroke();

      for (let i = 0; i < 68; i++) {
        const ang = rng() * Math.PI * 2;
        const rad = Math.pow(rng(), 0.62) * 188;
        const lx = 256 + Math.cos(ang) * rad;
        const ly = 240 + Math.sin(ang) * rad * 0.86;
        const len = 54 + rng() * 44;
        const wid = 30 + rng() * 22;
        const rot = ang + Math.PI * 0.5 + (rng() - 0.5) * 1.4;
        const shade = rng();
        const cD = shade < 0.35 ? "#1b4620" : "#225726";
        const cM = shade < 0.35 ? "#2b6b2f" : "#3a8438";
        const cL = shade < 0.35 ? "#4a9240" : "#67b24f";
        drawVeinedLeaflet(ctx, lx, ly, len, wid, rot, cD, cM, cL, false);
      }
      t.tree_bough_cluster = finishTex(THREE, c);
    }

    // 14. Flower Cutout: Potato Lavender / White 5-Petal Star Blossom
    {
      const { c, ctx } = makeCanvas(256, 256);
      const cx = 128, cy = 128;
      // Draw cluster of 3 overlapping potato star flowers for rich crown impact
      const buds = [
        { x: 128, y: 120, s: 0.72, rot: 0.2 },
        { x: 82, y: 158, s: 0.48, rot: 0.8 },
        { x: 174, y: 162, s: 0.46, rot: 1.5 },
      ];
      buds.forEach((b) => {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        for (let p = 0; p < 5; p++) {
          ctx.save();
          ctx.rotate((p / 5) * Math.PI * 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(36 * b.s, -36 * b.s, 0, -96 * b.s);
          ctx.quadraticCurveTo(-36 * b.s, -36 * b.s, 0, 0);
          ctx.closePath();
          const g = ctx.createRadialGradient(0, -14 * b.s, 2, 0, -48 * b.s, 96 * b.s);
          g.addColorStop(0.0, "#ffffff");
          g.addColorStop(0.45, "#f0e6fb");
          g.addColorStop(1.0, "#c8a9e8");
          ctx.fillStyle = g;
          ctx.fill();
          ctx.restore();
        }
        // Bright yellow central anther cone
        ctx.fillStyle = "#f5b800";
        ctx.beginPath();
        ctx.arc(0, 0, 17 * b.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#d97706";
        ctx.beginPath();
        ctx.arc(0, 0, 8 * b.s, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      t.flower_potato_lavender = finishTex(THREE, c);
    }

    // 15. Flower Cutout: Mustard Canary-Yellow 4-Petal Raceme Cluster
    {
      const { c, ctx } = makeCanvas(256, 256);
      const pts = [
        [128, 70, 0.9], [72, 128, 0.85], [184, 128, 0.85], [128, 176, 0.8],
        [98, 86, 0.65], [158, 86, 0.65], [128, 122, 0.92],
      ];
      pts.forEach(([fx, fy, sc], idx) => {
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(idx * 0.7);
        for (let p = 0; p < 4; p++) {
          ctx.save();
          ctx.rotate((p / 4) * Math.PI * 2);
          ctx.fillStyle = p % 2 === 0 ? "#facc15" : "#fde047";
          ctx.beginPath();
          ctx.ellipse(0, -28 * sc, 16 * sc, 24 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = "#ca8a04";
        ctx.beginPath();
        ctx.arc(0, 0, 8 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
      t.flower_mustard_yellow = finishTex(THREE, c);
    }

    // 16. Flower Cutout: Sunflower Giant Radiant Head
    {
      const { c, ctx } = makeCanvas(384, 384);
      const cx = 192, cy = 192;
      // 24 golden ray petals (two offset rings)
      for (let ring = 0; ring < 2; ring++) {
        for (let i = 0; i < 16; i++) {
          const ang = ((i + ring * 0.5) / 16) * Math.PI * 2;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          const g = ctx.createLinearGradient(0, -68, 0, -184);
          g.addColorStop(0.0, "#ea8a00");
          g.addColorStop(0.35, "#facc15");
          g.addColorStop(1.0, "#fde047");
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(0, -66);
          ctx.quadraticCurveTo(22, -124, 0, ring === 0 ? -186 : -170);
          ctx.quadraticCurveTo(-22, -124, 0, -66);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
      // Dark chocolate seed disc with phyllotaxis dots
      const dg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 86);
      dg.addColorStop(0.0, "#3b1d0a");
      dg.addColorStop(0.72, "#542a10");
      dg.addColorStop(1.0, "#7c4212");
      ctx.fillStyle = dg;
      ctx.beginPath();
      ctx.arc(cx, cy, 86, 0, Math.PI * 2);
      ctx.fill();
      for (let s = 0; s < 140; s++) {
        const a = s * 2.39996;
        const r = Math.sqrt(s / 140) * 78;
        ctx.fillStyle = s > 90 ? "#a16207" : "#241105";
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
      t.flower_sunflower_head = finishTex(THREE, c);
    }

    // 17. Flower Cutout: White 5-Petal Star Blossom (Chillies, Coffee, Citrus, Coriander)
    {
      const { c, ctx } = makeCanvas(192, 192);
      ctx.translate(96, 96);
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p / 5) * Math.PI * 2);
        ctx.fillStyle = "#f8fafc";
        ctx.beginPath();
        ctx.ellipse(0, -40, 22, 36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      t.flower_white_star = finishTex(THREE, c);
    }

    // 18. Flower Cutout: Tintable 5-Petal / Pea Blossom
    {
      const { c, ctx } = makeCanvas(192, 192);
      ctx.translate(96, 96);
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p / 5) * Math.PI * 2);
        ctx.fillStyle = p === 0 ? "#ffffff" : "#f1f5f9";
        ctx.beginPath();
        ctx.ellipse(0, -42, 26, 38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = "#fde68a";
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      t.flower_tintable = finishTex(THREE, c);
    }

    cachedTextures = t;
    return t;
  }

  // =========================================================================
  // Instancing + Alpha-Cutout Shadow Helpers
  // =========================================================================
  function buildRidgePositions(rows, cols, fieldSize, numRidges, jitterAmt, seed) {
    const rng = seededRand(seed || 2026);
    const list = [];
    for (let r = 0; r < rows; r++) {
      const ridgeIdx = rows === 1
        ? Math.floor(numRidges / 2)
        : Math.round((r / (rows - 1)) * (numRidges - 1));
      const rz = -fieldSize / 2 + (ridgeIdx + 0.5) * (fieldSize / numRidges);
      for (let c = 0; c < cols; c++) {
        const rx = cols === 1
          ? 0
          : -fieldSize / 2 + 2.0 + (c / (cols - 1)) * (fieldSize - 4.0);
        const x = rx + (rng() - 0.5) * jitterAmt;
        const z = rz + (rng() - 0.5) * jitterAmt * 0.42;
        list.push({
          x,
          y: 0.28,
          z,
          rotY: rng() * Math.PI * 2,
          scale: 0.86 + rng() * 0.30,
          seed: rng() * 10,
        });
      }
    }
    return list;
  }

  function makeFoliageMat(THREE, tex, colorHex, alphaTest) {
    return new THREE.MeshStandardMaterial({
      map: tex,
      color: colorHex === undefined ? 0xffffff : colorHex,
      alphaTest: alphaTest === undefined ? 0.42 : alphaTest,
      side: THREE.DoubleSide,
      roughness: 0.64,
      metalness: 0.02,
    });
  }

  function addLayer(THREE, ctx, geo, mat, swayAmp, colorFn) {
    const mesh = new THREE.InstancedMesh(geo, mat, ctx.placements.length);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mat.alphaTest > 0 && mat.map) {
      mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: mat.map,
        alphaTest: mat.alphaTest,
      });
    }
    const dummy = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const origins = [];
    for (let i = 0; i < ctx.placements.length; i++) {
      const p = ctx.placements[i];
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      origins.push({ x: p.x, y: p.y, z: p.z, rotY: p.rotY, scale: p.scale, seed: p.seed });
      if (colorFn) {
        colorFn(cTmp, p, i);
        mesh.setColorAt(i, cTmp);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    ctx.plantRoot.add(mesh);
    ctx.animatedParts.push({ mesh, origins, amp: swayAmp });
    if (mat.emissive) ctx.highlightMats.push(mat);
    return mesh;
  }

  function addRosetteLeaves(THREE, parts, leafGeo, count, baseY, radius, pitchBase, pitchVar, yawOffset, scaleBase, scaleVar, rng) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + yawOffset + (rng() - 0.5) * 0.24;
      const pitch = pitchBase + (rng() - 0.5) * pitchVar;
      const sc = scaleBase + rng() * scaleVar;
      const tx = Math.sin(ang) * radius;
      const tz = Math.cos(ang) * radius;
      parts.push({
        geo: leafGeo,
        matrix: partMatrix(THREE, tx, baseY + (rng() - 0.5) * 0.08, tz, pitch, ang, (rng() - 0.5) * 0.14, sc, sc, sc),
      });
    }
  }

  // =========================================================================
  // 1.3 Tailored Real-Life 3D Botanical Builders
  // =========================================================================
  const BUILDERS = {
    // 1. POTATO — Subtle dark mound + ribbed stems + lush compound pinnate foliage + lavender star blossoms + peeking tubers
    potato(THREE, ctx, tex, p) {
      const rng = seededRand(101);
      const moundParts = [
        { geo: new THREE.CylinderGeometry(0.42, 0.78, 0.12, 10), matrix: partMatrix(THREE, 0, 0.02, 0, 0, 0, 0, 1.18, 1, 0.94) },
      ];
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.032, 0.052, 0.88, 5), matrix: partMatrix(THREE, 0, 0.44, 0, 0.06, 0, 0.05) },
        { geo: new THREE.CylinderGeometry(0.026, 0.044, 0.78, 5), matrix: partMatrix(THREE, 0.16, 0.42, 0.10, 0.28, 0.4, -0.32) },
        { geo: new THREE.CylinderGeometry(0.026, 0.044, 0.76, 5), matrix: partMatrix(THREE, -0.16, 0.42, -0.08, -0.22, -0.2, 0.34) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.62, length: 0.94, lift: 0.36, arch: 0.48, vFold: 0.065 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 8, 0.36, 0.08, -0.30, 0.22, 0.0, 0.98, 0.22, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, 0.68, 0.06, -0.58, 0.22, 0.5, 0.86, 0.20, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 0.94, 0.04, -0.88, 0.18, 1.0, 0.74, 0.16, rng);

      const fGeo = createCuppedFlowerGeo(THREE, 0.42, 0.05);
      const flowerParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0.10, 1.24, 0.08, 0.20, 0.2, -0.14) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.18, 1.18, -0.06, -0.15, 1.4, 0.18, 0.92, 0.92, 0.92) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.24, 1.08, -0.20, 0.22, 2.3, 0.12, 0.86, 0.86, 0.86) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.08, 1.14, 0.24, 0.28, 3.1, -0.1, 0.86, 0.86, 0.86) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.0, 1.32, 0.02, 0.12, 0.9, 0.08, 0.84, 0.84, 0.84) },
      ];
      // Golden-tan potato tubers peeking out from the hilled ridge
      const tuberGeo = createOvalTuberGeo(THREE, 0.14, 0.095, 0.11);
      const tuberParts = [
        { geo: tuberGeo, matrix: partMatrix(THREE, 0.42, 0.07, 0.32, 0.2, 0.5, 0.15) },
        { geo: tuberGeo, matrix: partMatrix(THREE, -0.38, 0.06, 0.28, -0.15, 1.8, 0.2, 0.88, 0.9, 0.9) },
        { geo: tuberGeo, matrix: partMatrix(THREE, 0.10, 0.06, -0.44, 0.1, 2.6, -0.2, 0.85, 0.88, 0.86) },
      ];

      addLayer(THREE, ctx, mergeGeometries(THREE, moundParts), new THREE.MeshStandardMaterial({ color: 0x3f2818, roughness: 0.95 }), 0.0);
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x457b2c, roughness: 0.72 }), 0.045);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.compound_pinnate, 0xffffff, 0.40), 0.055,
        (c, pl) => c.setHSL(0.28 + ((pl.seed % 1) - 0.5) * 0.04, 0.18, 0.88 + (pl.seed % 0.18)));
      addLayer(THREE, ctx, mergeGeometries(THREE, flowerParts), makeFoliageMat(THREE, tex.flower_potato_lavender, 0xffffff, 0.38), 0.065);
      addLayer(THREE, ctx, mergeGeometries(THREE, tuberParts), new THREE.MeshStandardMaterial({ color: 0xb8864b, roughness: 0.82 }), 0.0);
    },

    // 2. ONION & GARLIC — Hollow tubular green shoots + purple-red or white segmented bulbs
    allium(THREE, ctx, tex, p) {
      const rng = seededRand(p.isGarlic ? 202 : 201);
      const bulbGeo = createBulbGeo(THREE, p.isGarlic ? 0.17 : 0.20, p.isGarlic ? 0.22 : 0.26);
      const bulbParts = [
        { geo: bulbGeo, matrix: partMatrix(THREE, 0, -0.02, 0) },
        { geo: bulbGeo, matrix: partMatrix(THREE, 0.30, -0.02, 0.14, 0, 1.2, 0, 0.82, 0.82, 0.82) },
        { geo: bulbGeo, matrix: partMatrix(THREE, -0.28, -0.02, -0.10, 0, 2.5, 0, 0.85, 0.85, 0.85) },
      ];
      const shootParts = [];
      const clusters = [[0, 0], [0.30, 0.14], [-0.28, -0.10]];
      clusters.forEach(([cx, cz], ci) => {
        const count = ci === 0 ? 7 : 5;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + rng() * 0.4;
          const h = (p.isGarlic ? 0.78 : 0.86) + rng() * 0.32;
          const sg = createTubularShootGeo(THREE, {
            rBase: p.isGarlic ? 0.020 : 0.026,
            rTip: 0.004,
            height: h,
            lean: 0.08 + rng() * 0.16,
            curve: 0.05 + rng() * 0.16,
          });
          shootParts.push({ geo: sg, matrix: partMatrix(THREE, cx, 0.16, cz, 0, ang, 0) });
        }
      });
      addLayer(THREE, ctx, mergeGeometries(THREE, bulbParts), new THREE.MeshStandardMaterial({
        color: p.isGarlic ? 0xf3efe4 : 0x9f2255,
        roughness: p.isGarlic ? 0.65 : 0.34,
        metalness: 0.04,
      }), 0.01);
      addLayer(THREE, ctx, mergeGeometries(THREE, shootParts), new THREE.MeshStandardMaterial({
        color: p.isGarlic ? 0x2f7f56 : 0x26793b,
        roughness: 0.56,
      }), 0.08, (c, pl) => c.setHSL(p.isGarlic ? 0.38 : 0.34, 0.44, 0.34 + (pl.seed % 0.10)));

      if (p.isGarlic) {
        // Slender scape with pale white umbel bud
        const scape = mergeGeometries(THREE, [
          { geo: new THREE.CylinderGeometry(0.014, 0.018, 1.05, 5), matrix: partMatrix(THREE, 0.05, 0.65, 0, 0.06, 0, -0.05) },
          { geo: new THREE.ConeGeometry(0.068, 0.14, 7), matrix: partMatrix(THREE, 0.08, 1.22, 0.04) },
        ]);
        addLayer(THREE, ctx, scape, new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }), 0.09);
      }
    },

    // 3. DRY CHILLIES — Branching woody stems + glossy oval leaves + white stars + curved red & green pods
    chilli(THREE, ctx, tex) {
      const rng = seededRand(301);
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.032, 0.055, 0.88, 6), matrix: partMatrix(THREE, 0, 0.44, 0) },
        { geo: new THREE.CylinderGeometry(0.022, 0.034, 0.66, 5), matrix: partMatrix(THREE, 0.18, 0.68, 0.10, 0.25, 0.4, -0.52) },
        { geo: new THREE.CylinderGeometry(0.022, 0.034, 0.64, 5), matrix: partMatrix(THREE, -0.18, 0.70, -0.08, -0.22, -0.3, 0.50) },
        { geo: new THREE.CylinderGeometry(0.020, 0.030, 0.56, 5), matrix: partMatrix(THREE, 0.04, 0.72, -0.20, -0.45, 0, 0.12) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.30, length: 0.48, lift: 0.18, arch: 0.24, vFold: 0.045 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, 0.52, 0.12, -0.22, 0.25, 0.1, 0.90, 0.22, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, 0.82, 0.14, -0.38, 0.25, 0.6, 0.88, 0.20, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 1.06, 0.06, -0.62, 0.22, 1.1, 0.74, 0.18, rng);

      const podGeo = createCurvedPodGeo(THREE, { rMax: 0.042, length: 0.38, bend: 0.09, profile: "chilli" });
      const redPods = [];
      const greenPods = [];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2 + rng() * 0.3;
        const rad = 0.22 + rng() * 0.24;
        const py = 0.78 + rng() * 0.36;
        const entry = {
          geo: podGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * rad, py, Math.cos(ang) * rad, (rng() - 0.5) * 0.35, ang, (rng() - 0.5) * 0.35, 0.85 + rng() * 0.3, 0.85 + rng() * 0.3, 0.85 + rng() * 0.3),
        };
        if (i % 3 === 0) greenPods.push(entry); else redPods.push(entry);
      }
      const flGeo = createCuppedFlowerGeo(THREE, 0.14, 0.02);
      const flParts = [
        { geo: flGeo, matrix: partMatrix(THREE, 0.22, 1.24, 0.18, 0.3, 0.2, 0) },
        { geo: flGeo, matrix: partMatrix(THREE, -0.24, 1.18, -0.14, -0.2, 1.2, 0.2) },
        { geo: flGeo, matrix: partMatrix(THREE, 0.04, 1.32, -0.16, 0.15, 2.2, -0.2) },
      ];

      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x3b6625, roughness: 0.78 }), 0.04);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.broad_oval_veined, 0xffffff, 0.42), 0.055,
        (c, pl) => c.setHSL(0.32 + ((pl.seed % 1) - 0.5) * 0.04, 0.15, 0.82 + (pl.seed % 0.16)));
      addLayer(THREE, ctx, mergeGeometries(THREE, redPods), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.24, metalness: 0.06 }), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, greenPods), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.28, metalness: 0.04 }), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_white_star, 0xffffff, 0.42), 0.06);
    },

    // 4. RICE (Paddy) — Lush emerald multi-blade tufts + drooping golden rice panicles
    rice(THREE, ctx, tex) {
      const rng = seededRand(401);
      const bladeGeo = createCurvedLeafGeo(THREE, { width: 0.15, length: 1.56, lift: 1.32, arch: 0.52, vFold: 0.03, segW: 2, segL: 7 });
      const bladeParts = [];
      for (let i = 0; i < 20; i++) {
        const ang = (i / 20) * Math.PI * 2 + rng() * 0.22;
        const r = 0.04 + rng() * 0.14;
        const sc = 0.85 + rng() * 0.34;
        bladeParts.push({
          geo: bladeGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * r, 0.02, Math.cos(ang) * r, -0.32 - rng() * 0.34, ang, (rng() - 0.5) * 0.14, sc, sc, sc),
        });
      }
      const panParts = [];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + 0.3;
        panParts.push({
          geo: new THREE.CylinderGeometry(0.014, 0.018, 1.24, 4),
          matrix: partMatrix(THREE, Math.sin(ang) * 0.18, 0.62, Math.cos(ang) * 0.18, Math.cos(ang) * 0.18, 0, -Math.sin(ang) * 0.18),
        });
        // Drooping golden seed clusters
        panParts.push({
          geo: createCurvedPodGeo(THREE, { rMax: 0.042, length: 0.48, bend: 0.20, profile: "pod" }),
          matrix: partMatrix(THREE, Math.sin(ang) * 0.32, 1.36 + (i % 2) * 0.12, Math.cos(ang) * 0.32, 0.26, ang, 0),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, bladeParts), makeFoliageMat(THREE, tex.cereal_blade, 0xffffff, 0.38), 0.11,
        (c, pl) => c.setHSL(0.28 + ((pl.seed % 1) - 0.5) * 0.04, 0.16, 0.88 + (pl.seed % 0.16)));
      addLayer(THREE, ctx, mergeGeometries(THREE, panParts), new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.54 }), 0.115,
        (c, pl) => c.setHSL(0.12 + ((pl.seed % 1) - 0.5) * 0.02, 0.84, 0.54 + (pl.seed % 0.08)));
    },

    // 5. CEREALS & MILLETS (Wheat, Barley, Bajra, Jowar, Ragi, Small millets, Other Cereals)
    cereal_head(THREE, ctx, tex, p) {
      const rng = seededRand(501 + (p.variant || "").length * 13);
      const v = p.variant || "wheat";
      const tall = v === "bajra" || v === "jowar";
      const h = v === "jowar" ? 1.95 : v === "bajra" ? 1.85 : v === "ragi" ? 1.15 : 1.32;
      const numCulms = tall ? 4 : 6;
      const bladeGeo = createCurvedLeafGeo(THREE, { width: tall ? 0.18 : 0.10, length: tall ? 1.02 : 0.82, lift: 0.62, arch: 0.38, vFold: 0.03, segW: 2, segL: 6 });

      const culmParts = [];
      const bladeParts = [];
      const headParts = [];

      for (let i = 0; i < numCulms; i++) {
        const ang = (i / numCulms) * Math.PI * 2 + rng() * 0.3;
        const r = tall ? 0.10 : 0.12;
        const ch = h * (0.88 + rng() * 0.22);
        const cx = Math.sin(ang) * r;
        const cz = Math.cos(ang) * r;
        culmParts.push({
          geo: new THREE.CylinderGeometry(tall ? 0.024 : 0.015, tall ? 0.036 : 0.022, ch, 5),
          matrix: partMatrix(THREE, cx, ch * 0.5, cz, Math.cos(ang) * 0.08, 0, -Math.sin(ang) * 0.08),
        });
        for (let b = 0; b < 2; b++) {
          const ba = ang + (b === 0 ? 1.1 : -1.1);
          bladeParts.push({
            geo: bladeGeo,
            matrix: partMatrix(THREE, cx, ch * (0.34 + b * 0.28), cz, -0.28 - rng() * 0.24, ba, 0, 0.85, 0.85, 0.85),
          });
        }
        const tipX = cx + Math.sin(ang) * ch * 0.08;
        const tipZ = cz + Math.cos(ang) * ch * 0.08;
        if (v === "bajra") {
          // Signature cylindrical brown-gold cattail pearl-millet spike
          headParts.push({ geo: new THREE.CylinderGeometry(0.056, 0.062, 0.46, 7), matrix: partMatrix(THREE, tipX, ch + 0.18, tipZ) });
          headParts.push({ geo: new THREE.ConeGeometry(0.056, 0.10, 7), matrix: partMatrix(THREE, tipX, ch + 0.46, tipZ) });
        } else if (v === "jowar") {
          // Compact oval sorghum panicle cluster
          headParts.push({ geo: createOvalTuberGeo(THREE, 0.14, 0.26, 0.14), matrix: partMatrix(THREE, tipX, ch + 0.18, tipZ) });
        } else if (v === "ragi") {
          // 5-finger curved "crow's foot" finger millet seed spikes
          for (let f = 0; f < 5; f++) {
            const fa = (f / 5) * Math.PI * 2;
            headParts.push({
              geo: createCurvedPodGeo(THREE, { rMax: 0.022, length: 0.22, bend: 0.09, profile: "pod" }),
              matrix: partMatrix(THREE, tipX + Math.sin(fa) * 0.02, ch + 0.06, tipZ + Math.cos(fa) * 0.02, 2.25, fa, 0),
            });
          }
        } else {
          // Wheat / Barley bearded spike + fine upward awns
          const earLen = v === "barley" ? 0.34 : 0.30;
          headParts.push({ geo: createOvalTuberGeo(THREE, 0.048, earLen * 0.55, 0.042), matrix: partMatrix(THREE, tipX, ch + 0.10, tipZ, 0.12, ang, 0) });
          const awnLen = v === "barley" ? 0.28 : 0.16;
          for (let a = 0; a < 3; a++) {
            headParts.push({
              geo: new THREE.ConeGeometry(0.008, awnLen, 3),
              matrix: partMatrix(THREE, tipX + (a - 1) * 0.024, ch + 0.24 + awnLen * 0.35, tipZ, 0.14, ang, (a - 1) * 0.12),
            });
          }
        }
      }

      const bladeTint = v === "wheat" || v === "barley" ? 0xd9e892 : 0xffffff;
      const headColor = v === "ragi" ? 0x8a4f26 : v === "bajra" ? 0xb08b46 : v === "jowar" ? 0xe6be68 : v === "barley" ? 0xf5d76e : 0xeab308;

      addLayer(THREE, ctx, mergeGeometries(THREE, culmParts), new THREE.MeshStandardMaterial({ color: v === "wheat" ? 0xa3a63b : 0x4f8c38, roughness: 0.72 }), 0.10);
      addLayer(THREE, ctx, mergeGeometries(THREE, bladeParts), makeFoliageMat(THREE, tex.cereal_blade, bladeTint, 0.40), 0.105);
      addLayer(THREE, ctx, mergeGeometries(THREE, headParts), new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.62 }), 0.115);
    },

    // 6. MAIZE (Corn) — Tall jointed stalks + broad ribbon leaves + husk-wrapped cobs + golden tassels
    maize(THREE, ctx, tex) {
      const rng = seededRand(601);
      const stalkParts = [
        { geo: createRingedStalkGeo(THREE, { rBottom: 0.095, rTop: 0.052, height: 2.58, bendX: 0.06, bendZ: 0.04, nodeCount: 9 }), matrix: partMatrix(THREE, 0, 0, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.30, length: 1.38, lift: 0.48, arch: 0.68, vFold: 0.065, segW: 3, segL: 8 });
      const leafParts = [];
      for (let i = 0; i < 9; i++) {
        const ang = i * 2.2 + rng() * 0.25;
        const h = 0.45 + i * 0.22;
        leafParts.push({
          geo: leafGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * 0.05, h, Math.cos(ang) * 0.05, -0.34, ang, (rng() - 0.5) * 0.1, 0.85 + (i % 3) * 0.12, 1, 0.88 + (i % 2) * 0.18),
        });
      }
      // Two golden corn cobs at mid-stalk joints + branching top feather tassel
      const cobParts = [
        { geo: createOvalTuberGeo(THREE, 0.09, 0.28, 0.09), matrix: partMatrix(THREE, 0.18, 1.32, 0.08, 0.16, 0.4, -0.46) },
        { geo: createOvalTuberGeo(THREE, 0.085, 0.25, 0.085), matrix: partMatrix(THREE, -0.17, 1.56, -0.06, -0.18, -0.3, 0.44) },
      ];
      for (let t = 0; t < 5; t++) {
        const ta = (t / 5) * Math.PI * 2;
        cobParts.push({
          geo: new THREE.ConeGeometry(0.025, 0.48, 4),
          matrix: partMatrix(THREE, 0.06 + Math.sin(ta) * 0.10, 2.74, 0.04 + Math.cos(ta) * 0.10, Math.cos(ta) * 0.42, 0, -Math.sin(ta) * 0.42),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, stalkParts), new THREE.MeshStandardMaterial({ color: 0x3b7a2c, roughness: 0.72 }), 0.075);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.cereal_blade, 0xffffff, 0.40), 0.095,
        (c, pl) => c.setHSL(0.29 + ((pl.seed % 1) - 0.5) * 0.03, 0.12, 0.86 + (pl.seed % 0.14)));
      addLayer(THREE, ctx, mergeGeometries(THREE, cobParts), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.50 }), 0.085);
    },

    // 7. SUGARCANE — Dense stools of tall thick purple-green ringed canes + fountain blade crowns
    sugarcane(THREE, ctx, tex) {
      const rng = seededRand(701);
      const caneParts = [];
      const leafParts = [];
      const bladeGeo = createCurvedLeafGeo(THREE, { width: 0.22, length: 1.52, lift: 0.92, arch: 0.68, vFold: 0.04, segW: 2, segL: 7 });
      for (let c = 0; c < 3; c++) {
        const ang = (c / 3) * Math.PI * 2 + rng() * 0.4;
        const cx = Math.sin(ang) * 0.16;
        const cz = Math.cos(ang) * 0.16;
        const h = 2.95 + rng() * 0.52;
        caneParts.push({
          geo: createRingedStalkGeo(THREE, { rBottom: 0.082, rTop: 0.056, height: h, bendX: Math.sin(ang) * 0.14, bendZ: Math.cos(ang) * 0.14, nodeCount: 12 }),
          matrix: partMatrix(THREE, cx, 0, cz),
        });
        for (let l = 0; l < 6; l++) {
          const la = (l / 6) * Math.PI * 2 + c;
          leafParts.push({
            geo: bladeGeo,
            matrix: partMatrix(THREE, cx + Math.sin(ang) * 0.12, h - 0.22 + (l % 2) * 0.16, cz + Math.cos(ang) * 0.12, -0.52 - rng() * 0.2, la, 0, 0.92, 1, 0.92),
          });
        }
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, caneParts), new THREE.MeshStandardMaterial({ color: 0x627337, roughness: 0.48 }), 0.08,
        (c, pl) => c.setHSL(pl.seed > 5 ? 0.88 : 0.22, 0.28, 0.36 + (pl.seed % 0.08)));
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.cereal_blade, 0xffffff, 0.40), 0.11);
    },

    // 8. COTTON — Woody branching bushes + lobed palmate leaves + white multi-lobe open bolls
    cotton(THREE, ctx, tex) {
      const rng = seededRand(801);
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.036, 0.062, 1.15, 6), matrix: partMatrix(THREE, 0, 0.56, 0) },
        { geo: new THREE.CylinderGeometry(0.022, 0.036, 0.78, 5), matrix: partMatrix(THREE, 0.24, 0.78, 0.12, 0.2, 0.3, -0.62) },
        { geo: new THREE.CylinderGeometry(0.022, 0.036, 0.72, 5), matrix: partMatrix(THREE, -0.22, 0.84, -0.10, -0.18, -0.3, 0.58) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.48, length: 0.52, lift: 0.16, arch: 0.22, vFold: 0.05 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, 0.56, 0.14, -0.18, 0.22, 0.2, 0.96, 0.18, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 0.92, 0.12, -0.32, 0.24, 0.8, 0.88, 0.18, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 4, 1.18, 0.05, -0.58, 0.2, 1.3, 0.72, 0.14, rng);

      // Fluffy open multi-lobe cotton bolls + tiny brown star calyx
      const bollParts = [];
      const bollSpots = [[0.32, 1.02, 0.24], [-0.30, 0.98, 0.22], [0.22, 1.24, -0.22], [-0.24, 1.18, -0.24], [0.06, 0.86, 0.38], [0.04, 1.38, 0.04]];
      bollSpots.forEach(([bx, by, bz]) => {
        for (let l = 0; l < 4; l++) {
          const la = (l / 4) * Math.PI * 2;
          bollParts.push({
            geo: createOvalTuberGeo(THREE, 0.072, 0.064, 0.072),
            matrix: partMatrix(THREE, bx + Math.cos(la) * 0.045, by + (l === 3 ? 0.04 : 0), bz + Math.sin(la) * 0.045),
          });
        }
      });

      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x5c3e28, roughness: 0.88 }), 0.045);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.lobed_palmate, 0xffffff, 0.42), 0.06);
      addLayer(THREE, ctx, mergeGeometries(THREE, bollParts), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.96 }), 0.06);
    },

    // 9. SUNFLOWER — Tall thick stalks + broad heart leaves + huge golden sun-facing flower discs
    sunflower(THREE, ctx, tex) {
      const rng = seededRand(901);
      const stalkParts = [
        { geo: createRingedStalkGeo(THREE, { rBottom: 0.088, rTop: 0.056, height: 2.28, bendX: -0.05, bendZ: -0.10, nodeCount: 6 }), matrix: partMatrix(THREE, 0, 0, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.62, length: 0.72, lift: 0.24, arch: 0.34, vFold: 0.08 });
      const leafParts = [];
      for (let i = 0; i < 8; i++) {
        const ang = i * 2.35 + rng() * 0.2;
        const h = 0.42 + i * 0.21;
        leafParts.push({
          geo: leafGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * 0.06, h, Math.cos(ang) * 0.06, -0.24, ang, 0, 0.95 - i * 0.04, 1, 0.95 - i * 0.04),
        });
      }
      // Huge radiant flower disc tilted gently toward the sun / camera
      const headGeo = createCuppedFlowerGeo(THREE, 1.08, -0.08);
      const headParts = [
        { geo: headGeo, matrix: partMatrix(THREE, -0.05, 2.38, -0.12, Math.PI * 0.40, 0.35, 0) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, stalkParts), new THREE.MeshStandardMaterial({ color: 0x3b7229, roughness: 0.80 }), 0.06);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.broad_oval_veined, 0xd8f0c0, 0.42), 0.07);
      addLayer(THREE, ctx, mergeGeometries(THREE, headParts), makeFoliageMat(THREE, tex.flower_sunflower_head, 0xffffff, 0.40), 0.075);
    },

    // 10. BANANA — Thick pseudostem + giant wind-split paddle leaves + curved yellow banana hands + maroon bud
    banana(THREE, ctx, tex) {
      const rng = seededRand(1001);
      const stemParts = [
        { geo: createRingedStalkGeo(THREE, { rBottom: 0.24, rTop: 0.16, height: 2.75, nodeCount: 6 }), matrix: partMatrix(THREE, 0, 0, 0) },
        // Drooping heavy fruiting stalk
        { geo: new THREE.CylinderGeometry(0.055, 0.075, 1.25, 6), matrix: partMatrix(THREE, 0.42, 2.22, 0.18, 0.2, 0, -0.45) },
      ];
      const paddleGeo = createCurvedLeafGeo(THREE, { width: 1.02, length: 2.55, lift: 1.15, arch: 1.38, vFold: 0.12, segW: 4, segL: 10 });
      const leafParts = [];
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + rng() * 0.22;
        const sc = 0.88 + rng() * 0.22;
        leafParts.push({
          geo: paddleGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * 0.10, 2.55 + (i % 2) * 0.16, Math.cos(ang) * 0.10, -0.25 - (i % 2) * 0.28, ang, 0, sc, sc, sc),
        });
      }
      // Tiered curved yellow banana hands
      const fingerGeo = createCurvedPodGeo(THREE, { rMax: 0.055, length: 0.40, bend: 0.12, profile: "banana" });
      const fruitParts = [];
      for (let tier = 0; tier < 3; tier++) {
        const ty = 2.26 - tier * 0.28;
        const tx = 0.44 + tier * 0.08;
        for (let f = 0; f < 6; f++) {
          const fa = (f / 6) * Math.PI * 1.4 - 0.7;
          fruitParts.push({
            geo: fingerGeo,
            matrix: partMatrix(THREE, tx + Math.sin(fa) * 0.16, ty, 0.20 + Math.cos(fa) * 0.14, 0.3, fa, -0.2),
          });
        }
      }
      const budParts = [
        { geo: new THREE.ConeGeometry(0.14, 0.42, 8), matrix: partMatrix(THREE, 0.66, 1.18, 0.30, Math.PI, 0, 0.12) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x628c3a, roughness: 0.68 }), 0.03);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.banana_paddle, 0xffffff, 0.42), 0.07);
      addLayer(THREE, ctx, mergeGeometries(THREE, fruitParts), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.40 }), 0.035);
      addLayer(THREE, ctx, mergeGeometries(THREE, budParts), new THREE.MeshStandardMaterial({ color: 0x6b1d36, roughness: 0.55 }), 0.035);
    },

    // 11. COCONUT & ARECANUT — Curved ringed palm trunk + feathered pinnate fronds + nut clusters
    palm(THREE, ctx, tex, p) {
      const rng = seededRand(p.isAreca ? 1102 : 1101);
      const h = p.isAreca ? 4.55 : 4.25;
      const bend = p.isAreca ? 0.18 : 0.62;
      const trunkParts = [
        { geo: createRingedStalkGeo(THREE, { rBottom: p.isAreca ? 0.17 : 0.32, rTop: p.isAreca ? 0.11 : 0.18, height: h, bendX: bend, bendZ: 0.12, nodeCount: p.isAreca ? 18 : 14, radial: 10 }), matrix: partMatrix(THREE, 0, 0, 0) },
      ];
      const topX = Math.sin(Math.PI * 0.65) * bend;
      const topZ = Math.sin(Math.PI * 0.65) * 0.12;
      const frondLen = p.isAreca ? 2.15 : 3.25;
      const frondWid = p.isAreca ? 1.15 : 1.58;
      const frondGeo = createCurvedLeafGeo(THREE, { width: frondWid, length: frondLen, lift: p.isAreca ? 0.72 : 1.05, arch: p.isAreca ? 1.12 : 1.62, vFold: 0.14, segW: 4, segL: 10 });
      const frondCount = p.isAreca ? 9 : 12;
      const frondParts = [];
      for (let i = 0; i < frondCount; i++) {
        const ang = (i / frondCount) * Math.PI * 2 + rng() * 0.15;
        const ringPitch = i % 2 === 0 ? -0.22 : -0.58;
        frondParts.push({
          geo: frondGeo,
          matrix: partMatrix(THREE, topX, h - 0.12, topZ, ringPitch, ang, 0),
        });
      }
      const nutParts = [];
      const nutGeo = createOvalTuberGeo(THREE, p.isAreca ? 0.085 : 0.19, p.isAreca ? 0.10 : 0.24, p.isAreca ? 0.085 : 0.19);
      const nCount = p.isAreca ? 10 : 6;
      for (let n = 0; n < nCount; n++) {
        const na = (n / nCount) * Math.PI * 2;
        const nr = p.isAreca ? 0.18 : 0.28;
        nutParts.push({
          geo: nutGeo,
          matrix: partMatrix(THREE, topX + Math.cos(na) * nr, h - (p.isAreca ? 0.34 : 0.42) - (n % 2) * 0.12, topZ + Math.sin(na) * nr),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, trunkParts), new THREE.MeshStandardMaterial({ color: p.isAreca ? 0x6b604f : 0x5c3e26, roughness: 0.90 }), 0.025);
      addLayer(THREE, ctx, mergeGeometries(THREE, frondParts), makeFoliageMat(THREE, tex.feather_palm_frond, 0xffffff, 0.40), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, nutParts), new THREE.MeshStandardMaterial({ color: p.isAreca ? 0xea580c : 0x4e6b2a, roughness: 0.56 }), 0.03);
    },

    // 12. MUSTARD / RAPESEED (and oilseeds total) — Branching stems + clouds of canary-yellow 4-petal flowers
    mustard(THREE, ctx, tex) {
      const rng = seededRand(1201);
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.022, 0.038, 1.38, 5), matrix: partMatrix(THREE, 0, 0.68, 0) },
        { geo: new THREE.CylinderGeometry(0.015, 0.024, 0.72, 4), matrix: partMatrix(THREE, 0.18, 0.96, 0.08, 0.22, 0.4, -0.52) },
        { geo: new THREE.CylinderGeometry(0.015, 0.024, 0.68, 4), matrix: partMatrix(THREE, -0.18, 0.94, -0.06, -0.18, -0.3, 0.50) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.28, length: 0.46, lift: 0.18, arch: 0.22, vFold: 0.04 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, 0.36, 0.06, -0.26, 0.2, 0.0, 0.95, 0.18, rng);
      const fGeo = createCrossedFlowerGeo(THREE, 0.42, 0.28);
      const flParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0.0, 1.46, 0.0) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.30, 1.24, 0.14, 0.2, 1.1, -0.2, 0.88, 0.88, 0.88) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.30, 1.22, -0.12, -0.2, 2.2, 0.2, 0.86, 0.86, 0.86) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.04, 1.30, 0.28, 0.25, 0.5, 0.1, 0.80, 0.80, 0.80) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x3b7d2c, roughness: 0.72 }), 0.065);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.compound_pinnate, 0xffffff, 0.42), 0.07);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_mustard_yellow, 0xffffff, 0.40), 0.08);
    },

    // 13. GROUNDNUT (Peanut) — Low spreading 4-leaflet clover mat + tiny yellow flowers near base
    groundnut(THREE, ctx, tex) {
      const rng = seededRand(1301);
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.42, length: 0.52, lift: 0.20, arch: 0.22, vFold: 0.04 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 8, 0.14, 0.08, -0.22, 0.22, 0.0, 0.94, 0.22, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 0.28, 0.04, -0.52, 0.22, 0.6, 0.82, 0.16, rng);
      const flGeo = createCuppedFlowerGeo(THREE, 0.16, 0.02);
      const flParts = [
        { geo: flGeo, matrix: partMatrix(THREE, 0.28, 0.22, 0.20, 0.2, 0.4, 0) },
        { geo: flGeo, matrix: partMatrix(THREE, -0.24, 0.24, -0.18, -0.2, 1.5, 0) },
        { geo: flGeo, matrix: partMatrix(THREE, 0.10, 0.36, -0.22, 0.18, 2.4, 0) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.groundnut_quad, 0xffffff, 0.42), 0.035);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_tintable, 0xfacc15, 0.42), 0.04);
    },

    // 14. PULSES & LEGUMES (Height tiers: tall shrub, compact pinnate bush, lush trifoliate bush)
    pulse(THREE, ctx, tex, p) {
      const rng = seededRand(1401 + (p.variant || "").length * 7);
      const tall = p.tier === "tall";
      const pinnate = p.leaf === "pinnate";
      const h = tall ? 1.72 : pinnate ? 0.78 : 0.94;
      const stemParts = [
        { geo: new THREE.CylinderGeometry(tall ? 0.038 : 0.024, tall ? 0.062 : 0.042, h * 0.82, 5), matrix: partMatrix(THREE, 0, h * 0.41, 0) },
        { geo: new THREE.CylinderGeometry(0.018, 0.030, h * 0.56, 4), matrix: partMatrix(THREE, 0.16, h * 0.58, 0.10, 0.25, 0.3, -0.52) },
        { geo: new THREE.CylinderGeometry(0.018, 0.030, h * 0.54, 4), matrix: partMatrix(THREE, -0.16, h * 0.56, -0.08, -0.22, -0.2, 0.48) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: pinnate ? 0.34 : 0.42, length: pinnate ? 0.56 : 0.54, lift: 0.22, arch: 0.28, vFold: 0.05 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, h * 0.42, 0.10, -0.32, 0.22, 0.0, 0.90, 0.20, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, h * 0.72, 0.08, -0.55, 0.22, 0.55, 0.82, 0.18, rng);

      const fGeo = createCuppedFlowerGeo(THREE, tall ? 0.22 : 0.18, 0.03);
      const flParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0.22, h * 0.88, 0.18, 0.2, 0.4, 0) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.20, h * 0.86, -0.14, -0.2, 1.3, 0) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.04, h * 0.98, 0.06, 0.15, 2.2, 0) },
      ];
      const podGeo = createCurvedPodGeo(THREE, { rMax: 0.028, length: p.podLen || 0.28, bend: 0.05, profile: "pod" });
      const podParts = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.25;
        podParts.push({
          geo: podGeo,
          matrix: partMatrix(THREE, Math.sin(a) * 0.24, h * 0.66 + (i % 2) * 0.16, Math.cos(a) * 0.24, 0.12, a, 0),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x3b6e28, roughness: 0.78 }), 0.045);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, pinnate ? tex.compound_pinnate : tex.trifoliate_leaf, 0xffffff, 0.42), 0.058,
        (c, pl) => c.setHSL(0.30 + ((pl.seed % 1) - 0.5) * 0.04, 0.14, 0.86 + (pl.seed % 0.14)));
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_tintable, p.flowerHex || 0xfacc15, 0.42), 0.062);
      addLayer(THREE, ctx, mergeGeometries(THREE, podParts), new THREE.MeshStandardMaterial({ color: p.podHex || 0x4d7c2b, roughness: 0.58 }), 0.055);
    },

    // 15. GINGER, TURMERIC & CARDAMOM — Fans of glossy pleated tropical lance leaves
    rhizome_spice(THREE, ctx, tex, p) {
      const rng = seededRand(1501);
      const isTurm = p.variant === "turmeric";
      const isCard = p.variant === "cardamom";
      const h = isCard ? 1.95 : isTurm ? 1.48 : 1.05;
      const bladeGeo = createCurvedLeafGeo(THREE, { width: isCard ? 0.34 : 0.28, length: isCard ? 1.35 : 1.08, lift: 0.58, arch: 0.42, vFold: 0.06, segW: 3, segL: 8 });
      const stemParts = [];
      const leafParts = [];
      const shoots = isCard ? 4 : 3;
      for (let s = 0; s < shoots; s++) {
        const ang = (s / shoots) * Math.PI * 2 + rng() * 0.3;
        const cx = Math.sin(ang) * 0.14;
        const cz = Math.cos(ang) * 0.14;
        stemParts.push({
          geo: new THREE.CylinderGeometry(0.036, 0.052, h * 0.62, 6),
          matrix: partMatrix(THREE, cx, h * 0.31, cz),
        });
        for (let l = 0; l < 5; l++) {
          const ly = 0.28 + (l / 5) * h * 0.56;
          const la = ang + (l % 2 === 0 ? 1.4 : -1.4);
          leafParts.push({
            geo: bladeGeo,
            matrix: partMatrix(THREE, cx, ly, cz, -0.45, la, 0, 0.78 + l * 0.08, 0.85, 0.78 + l * 0.08),
          });
        }
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x3b7a32, roughness: 0.65 }), 0.045);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.tropical_lance, 0xffffff, 0.42), 0.065);

      if (isTurm) {
        const bract = mergeGeometries(THREE, [
          { geo: new THREE.ConeGeometry(0.09, 0.42, 7), matrix: partMatrix(THREE, 0.04, 1.05, 0.04) },
        ]);
        addLayer(THREE, ctx, bract, new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 }), 0.055);
      } else if (isCard) {
        const pan = mergeGeometries(THREE, [
          { geo: createCurvedPodGeo(THREE, { rMax: 0.042, length: 0.48, bend: 0.18, profile: "pod" }), matrix: partMatrix(THREE, 0.34, 0.24, 0.26, 1.32, 0.4, 0) },
          { geo: createCurvedPodGeo(THREE, { rMax: 0.042, length: 0.46, bend: 0.18, profile: "pod" }), matrix: partMatrix(THREE, -0.32, 0.22, -0.22, 1.34, 2.2, 0) },
        ]);
        addLayer(THREE, ctx, pan, new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.48 }), 0.02);
      } else {
        // Ginger knobby tan rhizomes at soil ridge
        const rhiz = mergeGeometries(THREE, [
          { geo: createOvalTuberGeo(THREE, 0.15, 0.07, 0.09), matrix: partMatrix(THREE, 0.22, 0.06, 0.20, 0.1, 0.6, 0) },
          { geo: createOvalTuberGeo(THREE, 0.12, 0.06, 0.08), matrix: partMatrix(THREE, -0.20, 0.05, 0.14, 0, 1.8, 0.1) },
        ]);
        addLayer(THREE, ctx, rhiz, new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.80 }), 0.0);
      }
    },

    // 16. TAPIOCA (Cassava) & CASTOR — Tall knobby stem + umbrella sprays of 7-lobed palmate star leaves
    palmate_star(THREE, ctx, tex, p) {
      const rng = seededRand(p.isCastor ? 1602 : 1601);
      const h = p.isCastor ? 2.15 : 2.02;
      const stemParts = [
        { geo: createRingedStalkGeo(THREE, { rBottom: 0.072, rTop: 0.044, height: h, nodeCount: 11 }), matrix: partMatrix(THREE, 0, 0, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: p.isCastor ? 0.92 : 0.78, length: p.isCastor ? 0.92 : 0.82, lift: 0.14, arch: 0.34, vFold: 0.06 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, h * 0.72, 0.14, -0.18, 0.22, 0.0, 0.95, 0.18, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, h * 0.96, 0.08, -0.46, 0.18, 0.55, 0.88, 0.16, rng);

      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({
        color: p.isCastor ? 0x7f1d32 : 0x6b5b42,
        roughness: 0.84,
      }), 0.045);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.star_palmate_7, 0xffffff, 0.42), 0.068);

      if (p.isCastor) {
        const burrParts = [];
        for (let b = 0; b < 5; b++) {
          const ba = (b / 5) * Math.PI * 2;
          burrParts.push({
            geo: createOvalTuberGeo(THREE, 0.08, 0.10, 0.08),
            matrix: partMatrix(THREE, Math.sin(ba) * 0.12, h + 0.14 + (b % 2) * 0.12, Math.cos(ba) * 0.12),
          });
        }
        addLayer(THREE, ctx, mergeGeometries(THREE, burrParts), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.74 }), 0.065);
      }
    },

    // 17. TOBACCO — Stout stem ringed by huge broad drooping velvety green leaves + pink terminal blooms
    tobacco(THREE, ctx, tex) {
      const rng = seededRand(1701);
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.055, 0.085, 1.56, 7), matrix: partMatrix(THREE, 0, 0.78, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.68, length: 1.06, lift: 0.24, arch: 0.46, vFold: 0.08, segW: 3, segL: 8 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, 0.34, 0.06, -0.18, 0.15, 0.0, 1.05, 0.14, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, 0.72, 0.05, -0.34, 0.16, 0.52, 0.94, 0.14, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 1.08, 0.04, -0.52, 0.16, 1.04, 0.80, 0.12, rng);

      const fGeo = createCrossedFlowerGeo(THREE, 0.34, 0.28);
      const flParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0, 1.62, 0) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.16, 1.50, 0.10, 0.2, 1.2, 0, 0.8, 0.8, 0.8) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x4d7c2b, roughness: 0.78 }), 0.04);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.broad_oval_veined, 0xd8f3b2, 0.42), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_tintable, 0xf9a8d4, 0.42), 0.065);
    },

    // 18. JUTE, MESTA & SANNHAMP — Densely packed very tall straight fibrous green stalks
    fiber_stalk(THREE, ctx, tex, p) {
      const rng = seededRand(1801);
      const h = p.variant === "jute" ? 2.75 : 2.35;
      const stalkParts = [];
      const leafParts = [];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.24, length: 0.44, lift: 0.18, arch: 0.22, vFold: 0.04 });
      for (let s = 0; s < 3; s++) {
        const sa = (s / 3) * Math.PI * 2 + rng() * 0.3;
        const sx = Math.sin(sa) * 0.14;
        const sz = Math.cos(sa) * 0.14;
        const sh = h * (0.90 + rng() * 0.20);
        stalkParts.push({
          geo: new THREE.CylinderGeometry(0.020, 0.036, sh, 5),
          matrix: partMatrix(THREE, sx, sh * 0.5, sz),
        });
        for (let l = 0; l < 5; l++) {
          const la = (l / 5) * Math.PI * 2 + s;
          leafParts.push({
            geo: leafGeo,
            matrix: partMatrix(THREE, sx, sh * (0.62 + l * 0.08), sz, -0.35, la, 0, 0.85, 0.85, 0.85),
          });
        }
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, stalkParts), new THREE.MeshStandardMaterial({
        color: p.variant === "mesta" ? 0x7c3b38 : 0x3b7a2c,
        roughness: 0.72,
      }), 0.08);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, p.variant === "mesta" ? tex.lobed_palmate : tex.broad_oval_veined, 0xffffff, 0.42), 0.09);

      if (p.variant === "sannhamp" || p.variant === "mesta") {
        const flGeo = createCuppedFlowerGeo(THREE, 0.26, 0.03);
        const flParts = [
          { geo: flGeo, matrix: partMatrix(THREE, 0.06, h + 0.06, 0.04) },
          { geo: flGeo, matrix: partMatrix(THREE, -0.10, h - 0.12, 0.08, 0.2, 1.2, 0) },
        ];
        addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_tintable, p.variant === "mesta" ? 0xfda4af : 0xfacc15, 0.42), 0.095);
      }
    },

    // 19. SPECIALTY OILSEEDS (Safflower, Linseed, Sesamum, Niger seed, Soyabean)
    specialty_oilseed(THREE, ctx, tex, p) {
      const rng = seededRand(1901 + (p.variant || "").length * 11);
      const v = p.variant || "soyabean";
      const h = v === "sesamum" ? 1.48 : v === "niger" ? 1.32 : v === "safflower" ? 1.18 : v === "linseed" ? 0.96 : 0.92;
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.020, 0.036, h, 5), matrix: partMatrix(THREE, 0, h * 0.5, 0) },
        { geo: new THREE.CylinderGeometry(0.014, 0.022, h * 0.52, 4), matrix: partMatrix(THREE, 0.15, h * 0.65, 0.08, 0.2, 0.3, -0.45) },
        { geo: new THREE.CylinderGeometry(0.014, 0.022, h * 0.50, 4), matrix: partMatrix(THREE, -0.14, h * 0.62, -0.06, -0.18, -0.2, 0.44) },
      ];
      const leafTex = v === "linseed" ? tex.feathery_lacy : v === "soyabean" ? tex.trifoliate_leaf : tex.broad_oval_veined;
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.34, length: 0.48, lift: 0.20, arch: 0.26, vFold: 0.045 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 6, h * 0.38, 0.08, -0.28, 0.22, 0.0, 0.88, 0.18, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, h * 0.68, 0.06, -0.46, 0.22, 0.6, 0.80, 0.16, rng);

      const flHex = v === "safflower" ? 0xea580c : v === "linseed" ? 0x38bdf8 : v === "sesamum" ? 0xfbcfe8 : v === "niger" ? 0xfacc15 : 0xfef3c7;
      const fSize = v === "safflower" ? 0.30 : v === "niger" ? 0.32 : v === "linseed" ? 0.22 : 0.20;
      const fGeo = createCrossedFlowerGeo(THREE, fSize, 0.25);
      const flParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0, h + 0.04, 0) },
        { geo: fGeo, matrix: partMatrix(THREE, 0.26, h * 0.86, 0.12, 0.2, 1.0, 0, 0.88, 0.88, 0.88) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.24, h * 0.84, -0.10, -0.2, 2.0, 0, 0.86, 0.86, 0.86) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x3d732b, roughness: 0.76 }), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, leafTex, 0xffffff, 0.42), 0.065);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_tintable, flHex, 0.42), 0.072);

      if (v === "soyabean" || v === "sesamum") {
        const podGeo = createCurvedPodGeo(THREE, { rMax: 0.028, length: 0.20, bend: 0.04, profile: "pod" });
        const podParts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          podParts.push({
            geo: podGeo,
            matrix: partMatrix(THREE, Math.sin(a) * 0.18, h * (0.42 + (i % 3) * 0.16), Math.cos(a) * 0.18, v === "sesamum" ? Math.PI : 0.15, a, 0),
          });
        }
        addLayer(THREE, ctx, mergeGeometries(THREE, podParts), new THREE.MeshStandardMaterial({ color: v === "soyabean" ? 0xa3a63b : 0x65a30d, roughness: 0.65 }), 0.055);
      }
    },

    // 20a. BLACK PEPPER — Wooden support pole wrapped in climbing heart-leaf vines + peppercorn spikes
    black_pepper(THREE, ctx, tex) {
      const rng = seededRand(2001);
      const pole = [{ geo: new THREE.CylinderGeometry(0.11, 0.14, 2.75, 7), matrix: partMatrix(THREE, 0, 1.375, 0) }];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.36, length: 0.44, lift: 0.14, arch: 0.28, vFold: 0.05 });
      const leafParts = [];
      const spikeParts = [];
      for (let i = 0; i < 18; i++) {
        const t = i / 17;
        const ang = i * 1.15;
        const y = 0.35 + t * 2.25;
        const r = 0.18 + Math.sin(t * Math.PI) * 0.12;
        leafParts.push({
          geo: leafGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * r, y, Math.cos(ang) * r, -0.35, ang, (rng() - 0.5) * 0.2, 0.85, 0.85, 0.85),
        });
        if (i % 3 === 0) {
          spikeParts.push({
            geo: new THREE.CylinderGeometry(0.022, 0.016, 0.28, 5),
            matrix: partMatrix(THREE, Math.sin(ang + 0.3) * (r + 0.12), y - 0.14, Math.cos(ang + 0.3) * (r + 0.12)),
          });
        }
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, pole), new THREE.MeshStandardMaterial({ color: 0x6b4d32, roughness: 0.94 }), 0.008);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.heart_vine, 0xffffff, 0.42), 0.032);
      addLayer(THREE, ctx, mergeGeometries(THREE, spikeParts), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 }), 0.035);
    },

    // 20b. CORIANDER — Lacy feathery rosettes + flat white umbel flower clusters
    coriander(THREE, ctx, tex) {
      const rng = seededRand(2002);
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.44, length: 0.52, lift: 0.32, arch: 0.24, vFold: 0.04 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 8, 0.08, 0.04, -0.45, 0.25, 0.0, 0.92, 0.22, rng);
      const fGeo = createCuppedFlowerGeo(THREE, 0.34, 0.02);
      const flParts = [
        { geo: fGeo, matrix: partMatrix(THREE, 0.08, 0.72, 0.06) },
        { geo: fGeo, matrix: partMatrix(THREE, -0.14, 0.66, -0.10, 0.1, 1.2, 0, 0.85, 0.85, 0.85) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.feathery_lacy, 0xffffff, 0.42), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, flParts), makeFoliageMat(THREE, tex.flower_white_star, 0xffffff, 0.42), 0.065);
    },

    // 20c. SWEET POTATO — Creeping ground-hugging heart-vine leaves with purple runners
    sweet_potato(THREE, ctx, tex) {
      const rng = seededRand(2003);
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.46, length: 0.52, lift: 0.14, arch: 0.18, vFold: 0.04 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 10, 0.09, 0.12, -0.14, 0.18, 0.0, 0.94, 0.24, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 0.20, 0.04, -0.32, 0.18, 0.5, 0.82, 0.18, rng);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.heart_vine, 0xd8ead2, 0.42), 0.025,
        (c, pl) => c.setHSL(pl.seed > 7 ? 0.82 : 0.30, pl.seed > 7 ? 0.22 : 0.14, 0.86));
    },

    // 20d. WATERMELON & MUSKMELON — Trailing lobed vines + large striped/netted melons on soil ridge
    melon(THREE, ctx, tex, p) {
      const rng = seededRand(p.isMusk ? 2005 : 2004);
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.52, length: 0.54, lift: 0.12, arch: 0.18, vFold: 0.05 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 9, 0.10, 0.20, -0.12, 0.18, 0.0, 0.98, 0.22, rng);
      const melonParts = [
        { geo: createOvalTuberGeo(THREE, p.isMusk ? 0.28 : 0.36, p.isMusk ? 0.24 : 0.28, p.isMusk ? 0.28 : 0.30), matrix: partMatrix(THREE, 0.22, 0.20, 0.18, 0.1, 0.5, 0) },
      ];
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.lobed_palmate, 0xffffff, 0.42), 0.028);
      addLayer(THREE, ctx, mergeGeometries(THREE, melonParts), new THREE.MeshStandardMaterial({
        color: p.isMusk ? 0xd9a760 : 0x166534,
        roughness: p.isMusk ? 0.72 : 0.32,
      }), 0.0);
    },

    // 20e. GRAPES — Wooden vineyard T-trellis + climbing lobed grapevine canopy + purple grape clusters
    grapes(THREE, ctx, tex) {
      const rng = seededRand(2006);
      const trellis = [
        { geo: new THREE.CylinderGeometry(0.08, 0.10, 2.2, 6), matrix: partMatrix(THREE, 0, 1.1, 0) },
        { geo: new THREE.BoxGeometry(1.75, 0.08, 0.08), matrix: partMatrix(THREE, 0, 2.15, 0) },
        { geo: new THREE.BoxGeometry(0.06, 0.04, 2.65), matrix: partMatrix(THREE, 0.78, 2.15, 0) },
        { geo: new THREE.BoxGeometry(0.06, 0.04, 2.65), matrix: partMatrix(THREE, -0.78, 2.15, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.62, length: 0.66, lift: 0.18, arch: 0.28, vFold: 0.06 });
      const leafParts = [];
      for (let i = 0; i < 14; i++) {
        const lx = (rng() - 0.5) * 1.45;
        const lz = (rng() - 0.5) * 1.85;
        leafParts.push({
          geo: leafGeo,
          matrix: partMatrix(THREE, lx, 2.18 + (rng() - 0.5) * 0.22, lz, -0.15 + (rng() - 0.5) * 0.3, rng() * Math.PI * 2, 0),
        });
      }
      const grapeParts = [];
      const berryGeo = createOvalTuberGeo(THREE, 0.062, 0.065, 0.062);
      [[0.46, 1.92, 0.42], [-0.42, 1.88, -0.34], [0.12, 1.90, -0.58]].forEach(([gx, gy, gz]) => {
        for (let b = 0; b < 5; b++) {
          grapeParts.push({
            geo: berryGeo,
            matrix: partMatrix(THREE, gx + Math.sin(b * 1.3) * 0.06, gy - b * 0.065, gz + Math.cos(b * 1.3) * 0.06),
          });
        }
      });
      addLayer(THREE, ctx, mergeGeometries(THREE, trellis), new THREE.MeshStandardMaterial({ color: 0x69482e, roughness: 0.92 }), 0.0);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.lobed_palmate, 0xffffff, 0.42), 0.032);
      addLayer(THREE, ctx, mergeGeometries(THREE, grapeParts), new THREE.MeshStandardMaterial({ color: 0x6b21a8, roughness: 0.28 }), 0.042);
    },

    // 20f. PAPAYA — Straight ringed unbranched trunk + palmate crown + clustered green-orange papayas
    papaya(THREE, ctx, tex) {
      const rng = seededRand(2007);
      const h = 2.85;
      const trunk = [
        { geo: createRingedStalkGeo(THREE, { rBottom: 0.20, rTop: 0.12, height: h, nodeCount: 12 }), matrix: partMatrix(THREE, 0, 0, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.96, length: 1.28, lift: 0.42, arch: 0.48, vFold: 0.08 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 9, h - 0.05, 0.10, -0.35, 0.22, 0.0, 1.0, 0.18, rng);
      const fruitGeo = createOvalTuberGeo(THREE, 0.14, 0.22, 0.14);
      const fruitParts = [];
      for (let f = 0; f < 6; f++) {
        const fa = (f / 6) * Math.PI * 2;
        fruitParts.push({
          geo: fruitGeo,
          matrix: partMatrix(THREE, Math.cos(fa) * 0.22, h - 0.42 - (f % 2) * 0.22, Math.sin(fa) * 0.22, 0.2, fa, 0),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, trunk), new THREE.MeshStandardMaterial({ color: 0x7c7456, roughness: 0.85 }), 0.025);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.lobed_palmate, 0xffffff, 0.42), 0.055);
      addLayer(THREE, ctx, mergeGeometries(THREE, fruitParts), new THREE.MeshStandardMaterial({ color: 0xea9819, roughness: 0.42 }), 0.028);
    },

    // 20g. COFFEE — Glossy dark-green tiered shrub branches + ruby-red coffee cherries
    coffee(THREE, ctx, tex) {
      const rng = seededRand(2008);
      const stemParts = [
        { geo: new THREE.CylinderGeometry(0.045, 0.072, 1.48, 6), matrix: partMatrix(THREE, 0, 0.74, 0) },
      ];
      const leafGeo = createCurvedLeafGeo(THREE, { width: 0.36, length: 0.56, lift: 0.14, arch: 0.24, vFold: 0.05 });
      const leafParts = [];
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, 0.62, 0.12, -0.18, 0.18, 0.0, 0.96, 0.16, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 7, 1.02, 0.10, -0.26, 0.18, 0.45, 0.92, 0.16, rng);
      addRosetteLeaves(THREE, leafParts, leafGeo, 5, 1.38, 0.05, -0.42, 0.18, 0.9, 0.80, 0.14, rng);
      const cherryParts = [];
      const cGeo = createOvalTuberGeo(THREE, 0.058, 0.062, 0.058);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        cherryParts.push({
          geo: cGeo,
          matrix: partMatrix(THREE, Math.sin(a) * 0.28, 0.72 + (i % 3) * 0.28, Math.cos(a) * 0.28),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, stemParts), new THREE.MeshStandardMaterial({ color: 0x4d3622, roughness: 0.88 }), 0.035);
      addLayer(THREE, ctx, mergeGeometries(THREE, leafParts), makeFoliageMat(THREE, tex.broad_oval_veined, 0xd9f0d2, 0.42), 0.048);
      addLayer(THREE, ctx, mergeGeometries(THREE, cherryParts), new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.28 }), 0.048);
    },

    // 20h. ORCHARD TREES (Mango, Apple, Orange, Pomegranate, Cashewnut)
    // Branching bark trunk + 18 layered angled tree_bough_cluster alpha-cutout cards (ZERO sphere blobs!)
    orchard_tree(THREE, ctx, tex, p) {
      const rng = seededRand(2100 + (p.variant || "").length * 17);
      const trunkParts = [
        { geo: new THREE.CylinderGeometry(0.16, 0.28, 1.85, 8), matrix: partMatrix(THREE, 0, 0.92, 0) },
        { geo: new THREE.CylinderGeometry(0.08, 0.14, 1.25, 6), matrix: partMatrix(THREE, 0.34, 1.98, 0.18, 0.28, 0.3, -0.58) },
        { geo: new THREE.CylinderGeometry(0.08, 0.14, 1.22, 6), matrix: partMatrix(THREE, -0.32, 2.02, -0.16, -0.24, -0.3, 0.56) },
        { geo: new THREE.CylinderGeometry(0.07, 0.12, 1.15, 6), matrix: partMatrix(THREE, 0.06, 2.08, -0.34, -0.52, 0, 0.12) },
      ];
      const boughGeo = createCurvedLeafGeo(THREE, { width: 1.95, length: 2.05, lift: 0.32, arch: 0.45, vFold: 0.22, segW: 3, segL: 5 });
      const canopyParts = [];
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + rng() * 0.25;
        const ring = i % 3;
        const ty = ring === 0 ? 2.15 : ring === 1 ? 2.65 : 3.05;
        const rad = ring === 0 ? 0.28 : ring === 1 ? 0.18 : 0.06;
        const pitch = ring === 0 ? -0.18 : ring === 1 ? -0.52 : -0.95;
        const sc = 0.85 + rng() * 0.32;
        canopyParts.push({
          geo: boughGeo,
          matrix: partMatrix(THREE, Math.sin(ang) * rad, ty, Math.cos(ang) * rad, pitch, ang, (rng() - 0.5) * 0.35, sc, sc, sc),
        });
      }
      const fruitGeo = createOvalTuberGeo(THREE, p.fruitR || 0.14, p.fruitH || 0.18, p.fruitR || 0.14);
      const fruitParts = [];
      for (let f = 0; f < 9; f++) {
        const fa = (f / 9) * Math.PI * 2 + rng() * 0.2;
        const fr = 0.72 + rng() * 0.52;
        const fy = 2.05 + rng() * 0.92;
        fruitParts.push({
          geo: fruitGeo,
          matrix: partMatrix(THREE, Math.cos(fa) * fr, fy, Math.sin(fa) * fr, 0.15, fa, 0),
        });
      }
      addLayer(THREE, ctx, mergeGeometries(THREE, trunkParts), new THREE.MeshStandardMaterial({ color: 0x563922, roughness: 0.92 }), 0.012);
      addLayer(THREE, ctx, mergeGeometries(THREE, canopyParts), makeFoliageMat(THREE, tex.tree_bough_cluster, 0xffffff, 0.40), 0.032,
        (c, pl) => c.setHSL(0.30 + ((pl.seed % 1) - 0.5) * 0.04, 0.12, 0.90 + (pl.seed % 0.12)));
      addLayer(THREE, ctx, mergeGeometries(THREE, fruitParts), new THREE.MeshStandardMaterial({ color: p.fruitHex || 0xf59e0b, roughness: 0.32 }), 0.032);
    },
  };

  // =========================================================================
  // Complete Explicit Registry (ALL 55 M1 Crops + ALL 22 M2 Crops + Saffron)
  // =========================================================================
  const RAW_SPECS = [
    // Root, Bulb & Vegetable Crops
    { keys: ["potato"], label: "Potato", silhouetteLabel: "Potato — Compound Pinnate Foliage & Lavender Blossoms", rows: 8, cols: 10, jitter: 0.28, builder: "potato" },
    { keys: ["onion"], label: "Onion", silhouetteLabel: "Onion — Hollow Tubular Shoots & Purple-Red Bulbs", rows: 9, cols: 11, jitter: 0.26, builder: "allium", params: { isGarlic: false } },
    { keys: ["garlic"], label: "Garlic", silhouetteLabel: "Garlic — Slender Tubular Shoots & White Segmented Bulbs", rows: 9, cols: 11, jitter: 0.26, builder: "allium", params: { isGarlic: true } },
    { keys: ["dry chillies"], label: "Dry chillies", silhouetteLabel: "Dry Chillies — Glossy Foliage & Curved Red/Green Pods", rows: 8, cols: 10, jitter: 0.30, builder: "chilli" },
    { keys: ["sweet potato"], label: "Sweet potato", silhouetteLabel: "Sweet Potato — Creeping Heart-Leaf Vines", rows: 9, cols: 11, jitter: 0.34, builder: "sweet_potato" },
    { keys: ["tapioca"], label: "Tapioca", silhouetteLabel: "Tapioca — Woody Stems & 7-Lobed Palmate Star Leaves", rows: 7, cols: 9, jitter: 0.32, builder: "palmate_star", params: { isCastor: false } },

    // Cereals & Millets
    { keys: ["rice"], label: "Rice", silhouetteLabel: "Paddy Rice — Emerald Grass Tufts & Drooping Golden Panicles", rows: 10, cols: 13, jitter: 0.26, builder: "rice" },
    { keys: ["wheat"], label: "Wheat", silhouetteLabel: "Wheat — Golden Culms & Bearded Grain Spikes", rows: 10, cols: 13, jitter: 0.24, builder: "cereal_head", params: { variant: "wheat" } },
    { keys: ["barley"], label: "Barley", silhouetteLabel: "Barley — Pale-Gold Culms & Long-Awned Spikes", rows: 10, cols: 13, jitter: 0.24, builder: "cereal_head", params: { variant: "barley" } },
    { keys: ["bajra"], label: "Bajra", silhouetteLabel: "Bajra — Tall Pearl-Millet Stalks & Cattail Spikes", rows: 8, cols: 11, jitter: 0.28, builder: "cereal_head", params: { variant: "bajra" } },
    { keys: ["jowar"], label: "Jowar", silhouetteLabel: "Jowar — Tall Sorghum Stalks & Oval Grain Panicles", rows: 8, cols: 11, jitter: 0.28, builder: "cereal_head", params: { variant: "jowar" } },
    { keys: ["ragi"], label: "Ragi", silhouetteLabel: "Ragi — Tufts & 5-Finger Crow's-Foot Seed Heads", rows: 9, cols: 12, jitter: 0.26, builder: "cereal_head", params: { variant: "ragi" } },
    { keys: ["small millets"], label: "Small millets", silhouetteLabel: "Small Millets — Slender Tufts & Nodding Panicles", rows: 10, cols: 12, jitter: 0.26, builder: "cereal_head", params: { variant: "millets" } },
    { keys: ["other cereals"], label: "Other Cereals", silhouetteLabel: "Cereals — Upright Culms & Golden Grain Ears", rows: 9, cols: 12, jitter: 0.26, builder: "cereal_head", params: { variant: "other_cereal" } },
    { keys: ["maize"], label: "Maize", silhouetteLabel: "Maize — Jointed Stalks, Ribbon Leaves & Golden Cobs", rows: 8, cols: 10, jitter: 0.28, builder: "maize" },
    { keys: ["sugarcane"], label: "Sugarcane", silhouetteLabel: "Sugarcane — Tall Segmented Canes & Fountain Blade Crowns", rows: 8, cols: 10, jitter: 0.28, builder: "sugarcane" },

    // Fiber & Cash Crops
    { keys: ["cotton(lint)", "cotton"], label: "Cotton", silhouetteLabel: "Cotton — Lobed Shrubs & Fluffy White Open Bolls", rows: 7, cols: 9, jitter: 0.34, builder: "cotton" },
    { keys: ["jute"], label: "Jute", silhouetteLabel: "Jute — Tall Slender Fibrous Stalks & Upper Lance Leaves", rows: 9, cols: 12, jitter: 0.24, builder: "fiber_stalk", params: { variant: "jute" } },
    { keys: ["mesta"], label: "Mesta", silhouetteLabel: "Mesta — Reddish Fibrous Stalks & Rose-Cream Blooms", rows: 8, cols: 11, jitter: 0.26, builder: "fiber_stalk", params: { variant: "mesta" } },
    { keys: ["sannhamp"], label: "Sannhamp", silhouetteLabel: "Sannhamp — Tall Fiber Stalks & Yellow Flower Racemes", rows: 8, cols: 11, jitter: 0.26, builder: "fiber_stalk", params: { variant: "sannhamp" } },
    { keys: ["tobacco"], label: "Tobacco", silhouetteLabel: "Tobacco — Broad Velvety Leaf Rosettes & Pink Blooms", rows: 7, cols: 9, jitter: 0.34, builder: "tobacco" },

    // Oilseeds
    { keys: ["sunflower"], label: "Sunflower", silhouetteLabel: "Sunflower — Tall Stalks & Golden Sun-Facing Flower Discs", rows: 7, cols: 9, jitter: 0.30, builder: "sunflower" },
    { keys: ["rapeseed &mustard", "rapeseed & mustard", "mustard"], label: "Rapeseed &Mustard", silhouetteLabel: "Mustard — Branching Stems & Canary-Yellow Racemes", rows: 9, cols: 11, jitter: 0.28, builder: "mustard" },
    { keys: ["groundnut"], label: "Groundnut", silhouetteLabel: "Groundnut — Low 4-Leaflet Canopy & Yellow Blooms", rows: 9, cols: 11, jitter: 0.32, builder: "groundnut" },
    { keys: ["castor seed"], label: "Castor seed", silhouetteLabel: "Castor — Reddish Stems, Star Leaves & Spiny Burrs", rows: 7, cols: 9, jitter: 0.32, builder: "palmate_star", params: { isCastor: true } },
    { keys: ["safflower"], label: "Safflower", silhouetteLabel: "Safflower — Spiny Stems & Fiery Orange-Red Blooms", rows: 8, cols: 10, jitter: 0.28, builder: "specialty_oilseed", params: { variant: "safflower" } },
    { keys: ["linseed"], label: "Linseed", silhouetteLabel: "Linseed — Airy Stems & Sky-Blue 5-Petal Flax Flowers", rows: 9, cols: 12, jitter: 0.26, builder: "specialty_oilseed", params: { variant: "linseed" } },
    { keys: ["sesamum"], label: "Sesamum", silhouetteLabel: "Sesamum — Upright Stalks, Pink Bell Blooms & Capsules", rows: 8, cols: 10, jitter: 0.28, builder: "specialty_oilseed", params: { variant: "sesamum" } },
    { keys: ["niger seed"], label: "Niger seed", silhouetteLabel: "Niger Seed — Branching Herbs & Golden Daisy Blooms", rows: 8, cols: 10, jitter: 0.28, builder: "specialty_oilseed", params: { variant: "niger" } },
    { keys: ["soyabean"], label: "Soyabean", silhouetteLabel: "Soyabean — Bushy Trifoliate Plants & Bean Pod Clusters", rows: 8, cols: 10, jitter: 0.28, builder: "specialty_oilseed", params: { variant: "soyabean" } },
    { keys: ["oilseeds total", "other oilseeds"], label: "Oilseeds", silhouetteLabel: "Oilseeds — Branching Yellow-Flowering Field Herbs", rows: 9, cols: 11, jitter: 0.28, builder: "mustard" },

    // Pulses & Legumes
    { keys: ["arhar/tur", "pigeonpeas"], label: "Arhar/Tur", silhouetteLabel: "Arhar/Tur — Tall Woody Shrub, Yellow Blooms & Pods", rows: 7, cols: 9, jitter: 0.32, builder: "pulse", params: { variant: "arhar", tier: "tall", leaf: "trifoliate", flowerHex: 0xfacc15, podLen: 0.30, podHex: 0x65a30d } },
    { keys: ["gram", "chickpea"], label: "Gram / Chickpea", silhouetteLabel: "Gram — Feathery Pinnate Bush & Pale-Pink Pea Blooms", rows: 9, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "gram", tier: "low", leaf: "pinnate", flowerHex: 0xfbcfe8, podLen: 0.18, podHex: 0x6d8e35 } },
    { keys: ["masoor", "lentil"], label: "Masoor / Lentil", silhouetteLabel: "Masoor — Compact Pinnate Foliage & Pale-Blue Blossoms", rows: 9, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "masoor", tier: "low", leaf: "pinnate", flowerHex: 0xbae6fd, podLen: 0.16, podHex: 0x84cc16 } },
    { keys: ["moong(green gram)", "mungbean"], label: "Moong / Green Gram", silhouetteLabel: "Moong — Trifoliate Bush, Yellow Blooms & Slender Pods", rows: 8, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "moong", tier: "mid", leaf: "trifoliate", flowerHex: 0xfde047, podLen: 0.32, podHex: 0x4d7c2b } },
    { keys: ["urad", "blackgram"], label: "Urad / Black Gram", silhouetteLabel: "Urad — Trifoliate Bush & Dark Clustered Bean Pods", rows: 8, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "urad", tier: "mid", leaf: "trifoliate", flowerHex: 0xfef08a, podLen: 0.24, podHex: 0x365314 } },
    { keys: ["peas & beans (pulses)"], label: "Peas & Beans", silhouetteLabel: "Peas & Beans — Pinnate Foliage, White Blooms & Pods", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "peas", tier: "low", leaf: "pinnate", flowerHex: 0xf8fafc, podLen: 0.28, podHex: 0x65a30d } },
    { keys: ["kidneybeans"], label: "Kidneybeans", silhouetteLabel: "Kidneybeans — Trifoliate Bush & Hanging Reddish Pods", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "kidney", tier: "mid", leaf: "trifoliate", flowerHex: 0xfda4af, podLen: 0.32, podHex: 0x9f1239 } },
    { keys: ["cowpea(lobia)"], label: "Cowpea (Lobia)", silhouetteLabel: "Cowpea — Trifoliate Canopy & Long Pendulous Pods", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "cowpea", tier: "mid", leaf: "trifoliate", flowerHex: 0xe9d5ff, podLen: 0.38, podHex: 0x65a30d } },
    { keys: ["horse-gram"], label: "Horse-gram", silhouetteLabel: "Horse-gram — Low Pinnate Legume & Cream Blooms", rows: 9, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "horse", tier: "low", leaf: "pinnate", flowerHex: 0xfef9c3, podLen: 0.22, podHex: 0x6d7f32 } },
    { keys: ["khesari"], label: "Khesari", silhouetteLabel: "Khesari — Feathery Pinnate Foliage & Sky-Blue Blooms", rows: 9, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "khesari", tier: "low", leaf: "pinnate", flowerHex: 0x7dd3fc, podLen: 0.20, podHex: 0x65a30d } },
    { keys: ["moth", "mothbeans"], label: "Moth Beans", silhouetteLabel: "Moth — Spreading Trifoliate Mat & Tiny Yellow Blooms", rows: 9, cols: 11, jitter: 0.30, builder: "pulse", params: { variant: "moth", tier: "low", leaf: "trifoliate", flowerHex: 0xfacc15, podLen: 0.20, podHex: 0x65a30d } },
    { keys: ["guar seed"], label: "Guar seed", silhouetteLabel: "Guar — Upright Cluster Bean Shrub & Hanging Pods", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "guar", tier: "tall", leaf: "pinnate", flowerHex: 0xf5d0fe, podLen: 0.26, podHex: 0x4d7c2b } },
    { keys: ["other kharif pulses"], label: "Other Kharif pulses", silhouetteLabel: "Kharif Pulses — Trifoliate Legume Bushes & Pods", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "kharif_p", tier: "mid", leaf: "trifoliate", flowerHex: 0xfde047, podLen: 0.26, podHex: 0x4d7c2b } },
    { keys: ["other rabi pulses"], label: "Other Rabi pulses", silhouetteLabel: "Rabi Pulses — Compact Pinnate Foliage & Pink Blooms", rows: 9, cols: 11, jitter: 0.28, builder: "pulse", params: { variant: "rabi_p", tier: "low", leaf: "pinnate", flowerHex: 0xfbcfe8, podLen: 0.22, podHex: 0x65a30d } },
    { keys: ["other summer pulses"], label: "Other Summer Pulses", silhouetteLabel: "Summer Pulses — Trifoliate Legumes & Yellow Blossoms", rows: 8, cols: 10, jitter: 0.28, builder: "pulse", params: { variant: "summer_p", tier: "mid", leaf: "trifoliate", flowerHex: 0xfef08a, podLen: 0.24, podHex: 0x65a30d } },

    // Spices
    { keys: ["ginger"], label: "Ginger", silhouetteLabel: "Ginger — Pleated Lance Leaves & Tan Soil Rhizomes", rows: 8, cols: 10, jitter: 0.28, builder: "rhizome_spice", params: { variant: "ginger" } },
    { keys: ["turmeric"], label: "Turmeric", silhouetteLabel: "Turmeric — Tall Lance Fans & Cream Bract Spikes", rows: 8, cols: 10, jitter: 0.28, builder: "rhizome_spice", params: { variant: "turmeric" } },
    { keys: ["cardamom"], label: "Cardamom", silhouetteLabel: "Cardamom — Tall Tropical Clumps & Basal Green Pods", rows: 6, cols: 8, jitter: 0.34, builder: "rhizome_spice", params: { variant: "cardamom" } },
    { keys: ["black pepper"], label: "Black pepper", silhouetteLabel: "Black Pepper — Climbing Heart-Leaf Vines & Red Spikes", rows: 5, cols: 7, jitter: 0.38, builder: "black_pepper" },
    { keys: ["coriander"], label: "Coriander", silhouetteLabel: "Coriander — Lacy Feathery Rosettes & White Umbels", rows: 9, cols: 12, jitter: 0.28, builder: "coriander" },

    // Palms, Plantations, Melons, Vines & Orchard Trees
    { keys: ["coconut"], label: "Coconut", silhouetteLabel: "Coconut — Curved Ringed Palm & Feathered Fronds", rows: 4, cols: 4, jitter: 0.55, builder: "palm", params: { isAreca: false } },
    { keys: ["arecanut"], label: "Arecanut", silhouetteLabel: "Arecanut — Slender Ringed Palm & Orange Betel Clusters", rows: 5, cols: 5, jitter: 0.45, builder: "palm", params: { isAreca: true } },
    { keys: ["banana"], label: "Banana", silhouetteLabel: "Banana — Pseudostems, Split Paddle Leaves & Fruit Hands", rows: 5, cols: 6, jitter: 0.42, builder: "banana" },
    { keys: ["papaya"], label: "Papaya", silhouetteLabel: "Papaya — Ringed Trunk, Palmate Crown & Melon Clusters", rows: 5, cols: 6, jitter: 0.42, builder: "papaya" },
    { keys: ["coffee"], label: "Coffee", silhouetteLabel: "Coffee — Glossy Tiered Shrubs & Ruby-Red Cherries", rows: 6, cols: 8, jitter: 0.34, builder: "coffee" },
    { keys: ["grapes"], label: "Grapes", silhouetteLabel: "Grapes — Wooden T-Trellis & Hanging Purple Clusters", rows: 5, cols: 6, jitter: 0.22, builder: "grapes" },
    { keys: ["watermelon"], label: "Watermelon", silhouetteLabel: "Watermelon — Trailing Lobed Vines & Striped Melons", rows: 6, cols: 8, jitter: 0.40, builder: "melon", params: { isMusk: false } },
    { keys: ["muskmelon"], label: "Muskmelon", silhouetteLabel: "Muskmelon — Trailing Lobed Vines & Netted Golden Melons", rows: 6, cols: 8, jitter: 0.40, builder: "melon", params: { isMusk: true } },
    { keys: ["cashewnut"], label: "Cashewnut", silhouetteLabel: "Cashewnut — Branching Canopy & Yellow-Orange Apples", rows: 4, cols: 5, jitter: 0.50, builder: "orchard_tree", params: { variant: "cashew", fruitHex: 0xf97316, fruitR: 0.14, fruitH: 0.18 } },
    { keys: ["mango"], label: "Mango", silhouetteLabel: "Mango — Branching Bough Canopy & Golden-Red Fruits", rows: 4, cols: 5, jitter: 0.50, builder: "orchard_tree", params: { variant: "mango", fruitHex: 0xf59e0b, fruitR: 0.15, fruitH: 0.21 } },
    { keys: ["apple"], label: "Apple", silhouetteLabel: "Apple — Branching Canopy & Hanging Crimson Apples", rows: 4, cols: 5, jitter: 0.50, builder: "orchard_tree", params: { variant: "apple", fruitHex: 0xdc2626, fruitR: 0.13, fruitH: 0.13 } },
    { keys: ["orange"], label: "Orange", silhouetteLabel: "Orange — Branching Citrus Canopy & Bright Oranges", rows: 4, cols: 5, jitter: 0.50, builder: "orchard_tree", params: { variant: "orange", fruitHex: 0xf97316, fruitR: 0.13, fruitH: 0.13 } },
    { keys: ["pomegranate"], label: "Pomegranate", silhouetteLabel: "Pomegranate — Branching Canopy & Ruby-Red Fruits", rows: 4, cols: 5, jitter: 0.50, builder: "orchard_tree", params: { variant: "pomegranate", fruitHex: 0xb91c1c, fruitR: 0.14, fruitH: 0.14 } },
    { keys: ["saffron"], label: "Saffron", silhouetteLabel: "Saffron — Slender Tufts & Violet Crocus Blossoms", rows: 9, cols: 11, jitter: 0.26, builder: "pulse", params: { variant: "saffron", tier: "low", leaf: "pinnate", flowerHex: 0xa855f7, podLen: 0.12, podHex: 0x6b21a8 } },
  ];

  const CROP_REGISTRY = {};
  RAW_SPECS.forEach((spec) => {
    spec.keys.forEach((k) => {
      CROP_REGISTRY[normKey(k)] = spec;
    });
  });

  const FALLBACK_SPEC = {
    keys: ["default"],
    label: "Field Crop",
    silhouetteLabel: "Herbaceous Field Crop — Veined Foliage & Blossoms",
    rows: 8,
    cols: 10,
    jitter: 0.30,
    builder: "pulse",
    params: { variant: "fallback", tier: "mid", leaf: "trifoliate", flowerHex: 0xfef3c7, podLen: 0.20, podHex: 0x4d7c2b },
    isFallback: true,
  };

  function getCropSpec(cropName) {
    const k = normKey(cropName);
    const hit = CROP_REGISTRY[k];
    if (hit) {
      return Object.assign({ hasExplicitSpec: true }, hit);
    }
    return Object.assign({ hasExplicitSpec: false }, FALLBACK_SPEC);
  }

  function buildCropField(options) {
    const THREE = options.THREE;
    const cropName = options.cropName || "Potato";
    const plantRoot = options.plantRoot;
    const fieldSize = options.fieldSize || 28;
    const numRidges = options.numRidges || 10;

    const spec = getCropSpec(cropName);
    const tex = getTextureLibrary(THREE);
    const placements = buildRidgePositions(spec.rows, spec.cols, fieldSize, numRidges, spec.jitter, 2026);

    const ctx = {
      plantRoot,
      placements,
      animatedParts: [],
      highlightMats: [],
    };

    const fn = BUILDERS[spec.builder] || BUILDERS.pulse;
    fn(THREE, ctx, tex, spec.params || {});

    return {
      spec,
      animatedParts: ctx.animatedParts,
      highlightMats: ctx.highlightMats,
    };
  }

  window.KisanMitraCropModels3D = {
    CROP_REGISTRY,
    normKey,
    getCropSpec,
    buildCropField,
    getTreeCanopyTexture: (THREE) => getTextureLibrary(THREE).tree_bough_cluster,
    createCurvedLeafGeo,
    mergeGeometries,
  };
})();
