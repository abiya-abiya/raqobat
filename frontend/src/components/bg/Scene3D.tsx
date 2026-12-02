/* Small 3D objects for page headers, one per page subject: sheets of paper, a network of laws, a
   lens over a sheet, a timeline of editions, an official seal, a bar chart, company towers.
   Loaded lazily (three.js is heavy), rendered only while on screen, a single still frame when the
   reader prefers reduced motion, and fully disposed on unmount. Without WebGL nothing renders and
   the page keeps its drawn motif. */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export type SceneKind = "papers" | "network" | "lens" | "timeline" | "seal" | "chart" | "tower";

const C = {
  cobalt: 0x2a52b0,
  cobaltDeep: 0x1c3a86,
  turquoise: 0x16a99e,
  saffron: 0xffd86b,
  gold: 0xf2b631,
  carmine: 0xff6b5e,
  paper: 0xf4f7fc,
  ink: 0xc4cfe0,
  night: 0x13245a,
};

type Mats = ReturnType<typeof materials>;

function materials() {
  return {
    paper: new THREE.MeshPhysicalMaterial({ color: C.paper, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.25 }),
    ink: new THREE.MeshStandardMaterial({ color: C.ink, roughness: 0.85 }),
    turquoise: new THREE.MeshPhysicalMaterial({ color: C.turquoise, roughness: 0.3, clearcoat: 0.8 }),
    cobalt: new THREE.MeshPhysicalMaterial({ color: C.cobalt, roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.12 }),
    night: new THREE.MeshPhysicalMaterial({ color: C.night, roughness: 0.3, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.2 }),
    gold: new THREE.MeshPhysicalMaterial({ color: C.gold, metalness: 1, roughness: 0.26 }),
    saffron: new THREE.MeshPhysicalMaterial({ color: C.saffron, roughness: 0.35, clearcoat: 0.7, emissive: C.saffron, emissiveIntensity: 0.18 }),
    glow: new THREE.MeshStandardMaterial({ color: C.saffron, emissive: C.saffron, emissiveIntensity: 0.9, roughness: 0.5 }),
    carmine: new THREE.MeshPhysicalMaterial({ color: C.carmine, roughness: 0.3, clearcoat: 0.8 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: 0.35, roughness: 0.06, ior: 1.45 }),
  };
}

interface Built {
  group: THREE.Group;
  tick: (t: number) => void;
}

/** A sheet of paper: a turquoise header and a few lines of text. */
function sheet(m: Mats, header: THREE.Material, lines = 4, mark = -1): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(2, 2.7, 0.05, 2, 0.04), m.paper));
  const head = new THREE.Mesh(new RoundedBoxGeometry(2, 0.34, 0.06, 2, 0.03), header);
  head.position.set(0, 1.18, 0.006);
  g.add(head);
  for (let i = 0; i < lines; i++) {
    const w = i === lines - 1 ? 0.95 : 1.55;
    const line = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, 0.02), i === mark ? m.carmine : m.ink);
    line.position.set(-0.775 + w / 2, 0.68 - i * 0.32, 0.035);
    g.add(line);
  }
  return g;
}

function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, dir.length(), 8), mat);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

const BUILD: Record<SceneKind, (m: Mats) => Built> = {
  papers(m) {
    const group = new THREE.Group();
    const sheets = [0, 1, 2, 3].map((i) => {
      const s = sheet(m, i === 0 ? m.turquoise : i === 1 ? m.cobalt : m.ink, 5, i === 0 ? 2 : -1);
      s.position.set(-0.9 + i * 0.62, -0.15 + i * 0.1, -i * 0.5);
      s.rotation.set(-0.1, 0.45 - i * 0.14, 0.07 - i * 0.05);
      group.add(s);
      return s;
    });
    const pin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 24, 16), m.carmine);
    pin.position.set(0, 1.42, 0.1);
    sheets[0].add(pin);
    const base = sheets.map((s) => s.position.y);
    return {
      group,
      tick: (t) => {
        sheets.forEach((s, i) => (s.position.y = base[i] + Math.sin(t * 0.8 + i * 1.3) * 0.07));
        group.rotation.y = Math.sin(t * 0.25) * 0.2;
      },
    };
  },

  network(m) {
    const group = new THREE.Group();
    const centre = new THREE.Mesh(new THREE.SphereGeometry(0.42, 48, 32), m.gold);
    group.add(centre);
    const pts: THREE.Vector3[] = [];
    const n = 11;
    for (let i = 0; i < n; i++) {
      // even spread on a sphere (Fibonacci), a little uneven like real collections
      const y = 1 - (i / (n - 1)) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.399963;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y * 0.8, Math.sin(a) * r).multiplyScalar(2.1 + (i % 3) * 0.2));
    }
    const kinds = [m.cobalt, m.turquoise, m.saffron, m.paper];
    const nodes = pts.map((p, i) => {
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.16 + (i % 3) * 0.06, 32, 20), kinds[i % kinds.length]);
      s.position.copy(p);
      group.add(s);
      group.add(rod(new THREE.Vector3(), p, 0.018, m.glow));
      return s;
    });
    for (let i = 0; i < n; i++) if (i % 2 === 0) group.add(rod(pts[i], pts[(i + 3) % n], 0.012, m.ink));
    return {
      group,
      tick: (t) => {
        group.rotation.y = t * 0.16;
        group.rotation.x = Math.sin(t * 0.2) * 0.18;
        nodes.forEach((s, i) => s.scale.setScalar(1 + Math.sin(t * 1.4 + i) * 0.08));
        centre.rotation.y = t * 0.6;
      },
    };
  },

  lens(m) {
    const group = new THREE.Group();
    const page = sheet(m, m.turquoise, 6, 3);
    page.rotation.set(-0.45, 0.25, 0.05);
    page.position.set(-0.3, -0.1, -0.6);
    group.add(page);
    const lens = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.11, 24, 72), m.gold);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.06, 64), m.glass);
    glass.rotation.x = Math.PI / 2;
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 1.5, 24), m.cobalt);
    handle.position.set(0.95, -1.15, 0);
    handle.rotation.z = 0.7;
    lens.add(rim, glass, handle);
    lens.position.set(0.35, 0.15, 0.9);
    lens.rotation.set(0.1, -0.25, 0);
    group.add(lens);
    return {
      group,
      tick: (t) => {
        lens.position.x = 0.35 + Math.sin(t * 0.55) * 0.35;
        lens.position.y = 0.15 + Math.cos(t * 0.45) * 0.25;
        lens.rotation.z = Math.sin(t * 0.4) * 0.12;
        group.rotation.y = Math.sin(t * 0.2) * 0.15;
      },
    };
  },

  timeline(m) {
    const group = new THREE.Group();
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.6, -1.0, -1.3),
      new THREE.Vector3(-1.3, -0.55, -0.5),
      new THREE.Vector3(0, -0.8, 0.1),
      new THREE.Vector3(1.3, -0.45, 0.6),
      new THREE.Vector3(2.6, -0.7, 1.1),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.05, 12, false), m.glow));
    const headers = [m.ink, m.ink, m.cobalt, m.turquoise];
    const sheets = [0.08, 0.36, 0.64, 0.93].map((u, i) => {
      const p = curve.getPointAt(u);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 24, 16), i === 2 ? m.carmine : m.gold);
      knot.position.copy(p);
      group.add(knot);
      const s = sheet(m, headers[i], 4, i === 2 ? 1 : -1);
      s.scale.setScalar(0.46);
      s.position.set(p.x, p.y + 0.95, p.z);
      s.rotation.set(-0.05, 0.35 - u * 0.5, 0.04 * (i - 1.5));
      group.add(s);
      return s;
    });
    const base = sheets.map((s) => s.position.y);
    return {
      group,
      tick: (t) => {
        sheets.forEach((s, i) => (s.position.y = base[i] + Math.sin(t * 0.9 + i) * 0.06));
        group.rotation.y = Math.sin(t * 0.22) * 0.25;
      },
    };
  },

  seal(m) {
    const group = new THREE.Group();
    const seal = new THREE.Group();
    // a coin with bevelled edges, turned to face the viewer
    const profile = [
      [0, -0.16],
      [1.38, -0.16],
      [1.48, -0.07],
      [1.48, 0.07],
      [1.38, 0.16],
      [0, 0.16],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const coin = new THREE.Mesh(new THREE.LatheGeometry(profile, 96), m.gold);
    coin.rotation.x = Math.PI / 2;
    seal.add(coin);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 16, 96), m.gold);
    ring.position.z = 0.17;
    seal.add(ring);
    // the khatam: an eight-pointed star of two squares, as in the logo
    const star = new THREE.Shape();
    const R = 0.92;
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 + Math.PI / 2;
      const r = i % 2 ? R * 0.765 : R;
      if (i === 0) star.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else star.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    star.closePath();
    const starMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(star, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 3 }),
      m.cobalt,
    );
    starMesh.position.z = 0.15;
    seal.add(starMesh);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 32, 20), m.saffron);
    dot.position.z = 0.36;
    seal.add(dot);
    group.add(seal);
    return {
      group,
      tick: (t) => {
        seal.rotation.y = Math.sin(t * 0.5) * 0.7;
        seal.rotation.x = Math.sin(t * 0.3) * 0.12;
        seal.position.y = Math.sin(t * 0.8) * 0.08;
      },
    };
  },

  chart(m) {
    const group = new THREE.Group();
    const plate = new THREE.Mesh(new RoundedBoxGeometry(4, 0.14, 2.1, 3, 0.05), m.night);
    plate.position.y = -1.2;
    group.add(plate);
    const heights = [0.95, 1.55, 1.2, 2.1, 1.75];
    const mats = [m.turquoise, m.cobalt, m.saffron, m.carmine, m.turquoise];
    const bars = heights.map((h, i) => {
      const bar = new THREE.Mesh(new RoundedBoxGeometry(0.46, h, 0.46, 3, 0.07), mats[i]);
      bar.position.set(-1.45 + i * 0.72, -1.13 + h / 2, 0);
      group.add(bar);
      return { bar, h };
    });
    const tops = heights.map((h, i) => new THREE.Vector3(-1.45 + i * 0.72, -1.13 + h + 0.28, 0));
    const trend = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(tops), 80, 0.035, 8, false), m.glow);
    group.add(trend);
    group.rotation.x = 0.32;
    return {
      group,
      tick: (t) => {
        const grow = ease(t / 1.6);
        bars.forEach(({ bar, h }, i) => {
          const k = Math.max(0.02, grow * (1 + Math.sin(t * 0.9 + i) * 0.03));
          bar.scale.y = k;
          bar.position.y = -1.13 + (h * k) / 2;
        });
        trend.scale.y = Math.max(0.02, grow);
        group.rotation.y = -0.45 + Math.sin(t * 0.22) * 0.3;
      },
    };
  },

  tower(m) {
    const group = new THREE.Group();
    const ground = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.08, 64), m.night);
    ground.position.y = -1.45;
    group.add(ground);
    const specs = [
      { x: -0.85, z: 0.1, h: 2.9 },
      { x: 0.2, z: -0.35, h: 2.1 },
      { x: 1.1, z: 0.25, h: 1.45 },
    ];
    const lit = new THREE.MeshStandardMaterial({ color: C.saffron, emissive: C.saffron, emissiveIntensity: 1.1 });
    const dim = new THREE.MeshStandardMaterial({ color: 0x3a5aa8, emissive: 0x1c3a86, emissiveIntensity: 0.4 });
    for (const [k, s] of specs.entries()) {
      const tower = new THREE.Mesh(new RoundedBoxGeometry(0.85, s.h, 0.85, 3, 0.06), k === 0 ? m.cobalt : m.night);
      tower.position.set(s.x, -1.41 + s.h / 2, s.z);
      group.add(tower);
      // windows on the front face
      const rows = Math.floor((s.h - 0.3) / 0.32);
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < 3; c++) {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.02), (r * 3 + c + k) % 4 === 0 ? dim : lit);
          win.position.set(s.x - 0.24 + c * 0.24, -1.41 + 0.3 + r * 0.32, s.z + 0.435);
          group.add(win);
        }
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 16, 64), m.gold);
    ring.position.set(-0.85, 1.95, 0.1);
    group.add(ring);
    return {
      group,
      tick: (t) => {
        group.rotation.y = -0.55 + Math.sin(t * 0.2) * 0.3;
        ring.rotation.x = Math.PI / 2 + Math.sin(t * 0.7) * 0.25;
        ring.rotation.z = t * 0.8;
        ring.position.y = 1.95 + Math.sin(t * 1.1) * 0.08;
      },
    };
  },
};

/** Builds the scene in `el` and returns its teardown; null when WebGL is not available. */
function mount(el: HTMLElement, kind: SceneKind, onReady: () => void): (() => void) | null {
  {
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch {
      return null; // no WebGL: the page keeps its drawn motif
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;opacity:0;transition:opacity .8s ease";
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.add(new THREE.HemisphereLight(0xbfd4ff, 0x0a1430, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(3, 4, 6);
    scene.add(key);
    const warm = new THREE.PointLight(C.saffron, 14, 14);
    warm.position.set(-3.5, 2, 3);
    scene.add(warm);

    const m = materials();
    const built = BUILD[kind](m);
    // fit every object to the same size on screen
    const sphere = new THREE.Box3().setFromObject(built.group).getBoundingSphere(new THREE.Sphere());
    built.group.scale.setScalar(2.35 / Math.max(sphere.radius, 0.001));
    const holder = new THREE.Group();
    holder.add(built.group);
    scene.add(holder);

    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
    camera.position.set(0, 0.25, 10);
    camera.lookAt(0, 0, 0);

    const resize = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();

    // the object leans a little toward the pointer
    const lean = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointer = (e: PointerEvent) => {
      lean.ty = (e.clientX / window.innerWidth - 0.5) * 0.35;
      lean.tx = (e.clientY / window.innerHeight - 0.5) * 0.2;
    };
    window.addEventListener("pointermove", onPointer, { passive: true });

    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let raf = 0;
    let onScreen = true;
    let shown = false;
    const start = performance.now();
    const frame = () => {
      const t = still ? 2.4 : (performance.now() - start) / 1000;
      built.tick(t);
      lean.x += (lean.tx - lean.x) * 0.05;
      lean.y += (lean.ty - lean.y) * 0.05;
      holder.rotation.set(lean.x, lean.y, 0);
      renderer.render(scene, camera);
      if (!shown) {
        shown = true;
        canvas.style.opacity = "1";
        onReady();
      }
    };
    const loop = () => {
      frame();
      raf = onScreen && !document.hidden && !still ? requestAnimationFrame(loop) : 0;
    };
    const wake = () => {
      if (!raf && onScreen && !document.hidden) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen) wake();
    });
    io.observe(el);
    const ro = new ResizeObserver(() => {
      resize();
      if (still || !raf) frame();
    });
    ro.observe(el);
    document.addEventListener("visibilitychange", wake);
    // compile the shaders off the main thread where the browser can, then draw
    let gone = false;
    const draw = () => {
      if (gone) return;
      frame();
      if (!still) raf = requestAnimationFrame(loop);
    };
    if (renderer.extensions.has("KHR_parallel_shader_compile")) renderer.compileAsync(scene, camera).catch(() => undefined).then(draw);
    else draw();

    return () => {
      gone = true;
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pointermove", onPointer);
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((mat) => mat.dispose());
      });
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    };
  }
}

export default function Scene3D({ kind, className, onReady }: { kind: SceneKind; className?: string; onReady?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const readyRef = useRef(onReady);
  readyRef.current = onReady;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    // decoration waits until the page's own work is done
    let teardown: (() => void) | null = null;
    let cancelled = false;
    const begin = () => {
      if (!cancelled) teardown = mount(el, kind, () => readyRef.current?.());
    };
    const idle = "requestIdleCallback" in window;
    const handle = idle ? window.requestIdleCallback(begin, { timeout: 1500 }) : window.setTimeout(begin, 400);
    return () => {
      cancelled = true;
      if (idle) window.cancelIdleCallback(handle);
      else window.clearTimeout(handle);
      teardown?.();
    };
  }, [kind]);

  return <div ref={host} className={className} data-scene={kind} aria-hidden />;
}
