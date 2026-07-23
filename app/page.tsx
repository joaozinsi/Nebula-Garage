"use client";

import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import * as THREE from "three";

const CAR_TEXTURE = "/assets/nebula-hypercar.png";

const engineeringSystems = [
  {
    kicker: "Aero ativa",
    title: "Superficie viva em alta velocidade",
    copy: "Dutos ocultos, asa adaptativa e difusor variavel ajustam a pressao do ar como se o carro respirasse antes da curva.",
    metric: "420 kg",
    label: "carga simulada",
  },
  {
    kicker: "Propulsao",
    title: "Torque eletrico antes do rugido",
    copy: "O eixo dianteiro eletrificado corrige a entrada da curva enquanto o V8 central entrega a pancada final na reta.",
    metric: "2.4 s",
    label: "0-100 km/h",
  },
  {
    kicker: "Software",
    title: "Modo pista com memoria muscular",
    copy: "Telemetria, freio regenerativo e vetorizacao de torque aprendem o tracado e devolvem controle sem roubar drama.",
    metric: "1000 Hz",
    label: "leitura dinamica",
  },
];

const atelierSteps = [
  "Escaneamento 3D do cockpit do cliente",
  "Laminacao manual do carbono aparente",
  "Cabine em couro tecnico e aluminio frio",
  "Shakedown noturno antes da entrega",
];

const seriesDetails = [
  ["01", "serie fundadora"],
  ["40", "unidades numeradas"],
  ["6", "meses de calibracao"],
  ["1", "engenheiro dedicado"],
];

const ownershipMoments = [
  "Entrega privada em pista fechada",
  "Ajuste fino de direcao, pedal e mapa hibrido",
  "Relatorio cinematico da primeira volta",
  "Convite para o Nebula Night Run anual",
];

type PointerState = {
  x: number;
  y: number;
};

type SceneProps = {
  isMobile: boolean;
  particleCount: number;
  pointer: MutableRefObject<PointerState>;
  reducedMotion: boolean;
};

type ParticleData = {
  base: Float32Array;
  colors: Float32Array;
  positions: Float32Array;
  speeds: Float32Array;
};

function seededUnit(index: number, salt: number) {
  const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453123;
  return value - Math.floor(value);
}

function createParticleData(count: number, isMobile: boolean): ParticleData {
  const base = new Float32Array(count * 3);
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const tunnelDepth = isMobile ? 5.4 : 7.8;

  for (let index = 0; index < count; index += 1) {
    const stride = index * 3;
    const angle = seededUnit(index, 1) * Math.PI * 2;
    const ring = Math.pow(seededUnit(index, 2), 0.48);
    const radius = 1.55 + ring * (isMobile ? 3.2 : 4.7);
    const sideBias =
      seededUnit(index, 3) > 0.62 ? Math.sign(Math.cos(angle)) : 0;

    base[stride] =
      Math.cos(angle) * radius + sideBias * (isMobile ? 0.8 : 1.35);
    base[stride + 1] =
      Math.sin(angle) * radius * 0.34 + (seededUnit(index, 4) - 0.5) * 1.35;
    base[stride + 2] =
      -tunnelDepth + seededUnit(index, 5) * (tunnelDepth + 2.2);

    const redSpark = seededUnit(index, 6) > 0.86;
    colors[stride] = redSpark ? 1 : 0.72 + seededUnit(index, 7) * 0.26;
    colors[stride + 1] = redSpark ? 0.02 : 0.72 + seededUnit(index, 8) * 0.22;
    colors[stride + 2] = redSpark ? 0.08 : 0.74 + seededUnit(index, 9) * 0.22;
    speeds[index] = 0.25 + seededUnit(index, 10) * 0.85;
  }

  positions.set(base);

  return { base, colors, positions, speeds };
}

function useAdaptiveScene() {
  const [state, setState] = useState({
    isMobile: false,
    reducedMotion: false,
  });

  useEffect(() => {
    const mobileQuery = window.matchMedia(
      "(max-width: 760px), (pointer: coarse)",
    );
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

    const update = () => {
      setState({
        isMobile: mobileQuery.matches,
        reducedMotion: motionQuery.matches,
      });
    };

    update();
    mobileQuery.addEventListener("change", update);
    motionQuery.addEventListener("change", update);

    return () => {
      mobileQuery.removeEventListener("change", update);
      motionQuery.removeEventListener("change", update);
    };
  }, []);

  return state;
}

function usePointerTracker() {
  const pointer = useRef<PointerState>({ x: 0, y: 0 });

  useEffect(() => {
    const updatePointer = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((event.clientY / window.innerHeight) * 2 - 1);
    };

    window.addEventListener("pointermove", updatePointer, { passive: true });

    return () => {
      window.removeEventListener("pointermove", updatePointer);
    };
  }, []);

  return pointer;
}

function ParticleField({
  count,
  isMobile,
  pointer,
  reducedMotion,
}: {
  count: number;
  isMobile: boolean;
  pointer: MutableRefObject<PointerState>;
  reducedMotion: boolean;
}) {
  const pointsRef = useRef<THREE.Points>(null);
  const particleData = useMemo(
    () => createParticleData(count, isMobile),
    [count, isMobile],
  );
  const particleDataRef = useRef(particleData);

  useEffect(() => {
    particleDataRef.current = particleData;
  }, [particleData]);

  useFrame(({ clock }) => {
    const points = pointsRef.current;
    if (!points) {
      return;
    }

    const { base, positions, speeds } = particleDataRef.current;
    const elapsed = clock.getElapsedTime();
    const motionScale = reducedMotion ? 0.24 : 1;
    const mouseX = pointer.current.x;
    const mouseY = pointer.current.y;

    for (let index = 0; index < count; index += 1) {
      const stride = index * 3;
      const depth = Math.abs(base[stride + 2]);
      const speed = speeds[index] * motionScale;
      const influence = 1 / (1 + depth * 0.28);
      const wave = elapsed * speed + base[stride] * 0.26 + base[stride + 1];

      positions[stride] =
        base[stride] +
        Math.sin(wave) * 0.13 * motionScale +
        mouseX * influence * (isMobile ? 0.42 : 0.72);
      positions[stride + 1] =
        base[stride + 1] +
        Math.cos(wave * 0.82) * 0.08 * motionScale +
        mouseY * influence * (isMobile ? 0.32 : 0.48);
      positions[stride + 2] =
        base[stride + 2] + Math.sin(wave * 0.36) * 0.22 * motionScale;
    }

    const position = points.geometry.getAttribute("position");
    position.needsUpdate = true;
    points.rotation.z = THREE.MathUtils.lerp(
      points.rotation.z,
      mouseX * 0.035,
      0.05,
    );
    points.rotation.x = THREE.MathUtils.lerp(
      points.rotation.x,
      -mouseY * 0.035,
      0.05,
    );
  });

  return (
    <points ref={pointsRef} renderOrder={3}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[particleData.positions, 3]}
        />
        <bufferAttribute
          attach="attributes-color"
          args={[particleData.colors, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        blending={THREE.AdditiveBlending}
        depthTest={false}
        depthWrite={false}
        opacity={isMobile ? 0.64 : 0.78}
        size={isMobile ? 0.022 : 0.026}
        sizeAttenuation
        transparent
        vertexColors
      />
    </points>
  );
}

function TunnelRibs({
  isMobile,
  pointer,
  reducedMotion,
}: {
  isMobile: boolean;
  pointer: MutableRefObject<PointerState>;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const ribs = useMemo(
    () => Array.from({ length: isMobile ? 8 : 14 }, (_, index) => index),
    [isMobile],
  );

  useFrame(({ clock }) => {
    const group = groupRef.current;
    if (!group) {
      return;
    }

    const elapsed = clock.getElapsedTime();
    const motionScale = reducedMotion ? 0.2 : 1;

    group.rotation.y = THREE.MathUtils.lerp(
      group.rotation.y,
      pointer.current.x * 0.075,
      0.04,
    );
    group.rotation.x = THREE.MathUtils.lerp(
      group.rotation.x,
      -pointer.current.y * 0.045,
      0.04,
    );
    group.position.z = Math.sin(elapsed * 0.34) * 0.18 * motionScale;
  });

  return (
    <group ref={groupRef} position={[0, isMobile ? 0.38 : 0.15, -0.75]}>
      {ribs.map((rib) => {
        const depth = -rib * (isMobile ? 0.58 : 0.64);
        const scale = isMobile
          ? [2.35 + rib * 0.08, 0.84 + rib * 0.028, 1]
          : [3.62 + rib * 0.11, 1.18 + rib * 0.036, 1];
        const isRed = rib % 5 === 0;

        return (
          <mesh key={rib} position={[0, 0, depth]} scale={scale}>
            <torusGeometry args={[1, isRed ? 0.006 : 0.0035, 6, 112]} />
            <meshBasicMaterial
              blending={THREE.AdditiveBlending}
              color={isRed ? "#ff1538" : "#f4f4f4"}
              depthWrite={false}
              opacity={isRed ? 0.28 : 0.075}
              transparent
            />
          </mesh>
        );
      })}
    </group>
  );
}

function HypercarTexture({
  isMobile,
  pointer,
  reducedMotion,
}: {
  isMobile: boolean;
  pointer: MutableRefObject<PointerState>;
  reducedMotion: boolean;
}) {
  const meshRef = useRef<THREE.Mesh>(null);
  const texture = useLoader(THREE.TextureLoader, CAR_TEXTURE);

  useFrame(({ clock }) => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }

    const motionScale = reducedMotion ? 0.2 : 1;
    mesh.rotation.y = THREE.MathUtils.lerp(
      mesh.rotation.y,
      pointer.current.x * 0.06,
      0.06,
    );
    mesh.rotation.x = THREE.MathUtils.lerp(
      mesh.rotation.x,
      -pointer.current.y * 0.025,
      0.06,
    );
    mesh.position.y =
      (isMobile ? 0.48 : 0.05) +
      Math.sin(clock.getElapsedTime() * 0.55) * 0.045 * motionScale;
  });

  return (
    <mesh
      ref={meshRef}
      position={[0, isMobile ? 0.48 : 0.05, 0.25]}
      renderOrder={2}
      scale={isMobile ? [4.95, 2.78, 1] : [7.9, 4.44, 1]}
    >
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial
        depthWrite={false}
        map={texture}
        opacity={0.97}
        toneMapped={false}
        transparent
      />
    </mesh>
  );
}

function NeonFloor({
  isMobile,
  pointer,
}: {
  isMobile: boolean;
  pointer: MutableRefObject<PointerState>;
}) {
  const groupRef = useRef<THREE.Group>(null);

  useFrame(() => {
    const group = groupRef.current;
    if (!group) {
      return;
    }

    group.rotation.z = THREE.MathUtils.lerp(
      group.rotation.z,
      pointer.current.x * 0.025,
      0.05,
    );
  });

  return (
    <group ref={groupRef} position={[0, isMobile ? -1.2 : -1.52, 0.82]}>
      <mesh scale={[isMobile ? 4.2 : 6.7, 0.018, 1]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          blending={THREE.AdditiveBlending}
          color="#ff1538"
          depthWrite={false}
          opacity={0.48}
          transparent
        />
      </mesh>
      <mesh
        position={[0, -0.1, -0.03]}
        scale={[isMobile ? 2.7 : 4.6, 0.006, 1]}
      >
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial
          blending={THREE.AdditiveBlending}
          color="#ffffff"
          depthWrite={false}
          opacity={0.18}
          transparent
        />
      </mesh>
    </group>
  );
}

function HypercarScene({
  isMobile,
  particleCount,
  pointer,
  reducedMotion,
}: SceneProps) {
  return (
    <>
      <color attach="background" args={["#020202"]} />
      <fog attach="fog" args={["#020202", 5.5, 14]} />
      <TunnelRibs
        isMobile={isMobile}
        pointer={pointer}
        reducedMotion={reducedMotion}
      />
      <HypercarTexture
        isMobile={isMobile}
        pointer={pointer}
        reducedMotion={reducedMotion}
      />
      <NeonFloor isMobile={isMobile} pointer={pointer} />
      <ParticleField
        count={particleCount}
        isMobile={isMobile}
        pointer={pointer}
        reducedMotion={reducedMotion}
      />
    </>
  );
}

function HypercarCanvas() {
  const { isMobile, reducedMotion } = useAdaptiveScene();
  const pointer = usePointerTracker();
  const particleCount = reducedMotion ? 220 : isMobile ? 430 : 1180;

  return (
    <Canvas
      camera={{ fov: isMobile ? 44 : 38, position: [0, 0, 7.4] }}
      dpr={isMobile ? [1, 1.25] : [1, 1.8]}
      gl={{
        alpha: false,
        antialias: !isMobile,
        powerPreference: isMobile ? "default" : "high-performance",
      }}
      performance={{ min: 0.65 }}
    >
      <Suspense fallback={null}>
        <HypercarScene
          isMobile={isMobile}
          particleCount={particleCount}
          pointer={pointer}
          reducedMotion={reducedMotion}
        />
      </Suspense>
    </Canvas>
  );
}

function IgnitionIntro() {
  return (
    <div className="ignition-intro" aria-hidden="true">
      <div className="ignition-rig">
        <svg
          className="car-outline-svg"
          focusable="false"
          viewBox="0 0 1200 520"
        >
          <g className="car-outline-base">
            <path
              className="car-outline-line outline-main"
              d="M54 373 C116 330 184 291 276 268 C350 212 467 151 640 139 C782 129 892 164 1010 238 C1076 238 1136 259 1170 304"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-main"
              d="M74 389 C181 421 334 425 470 398 C577 431 771 434 933 407 C1028 389 1114 384 1176 401"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M360 256 C454 188 565 160 690 164 C786 168 874 195 945 248"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M492 218 C581 181 704 181 805 216 C849 231 884 250 914 274"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M118 404 C214 431 345 433 462 414 C642 455 843 452 1012 420"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M503 401 C514 334 570 290 638 292 C708 295 753 348 752 414"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M908 397 C923 336 977 302 1037 310 C1092 319 1130 359 1131 416"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-accent"
              d="M740 306 C796 275 866 272 928 300 C890 333 828 352 748 352"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-accent"
              d="M956 229 C1008 205 1080 191 1158 190 M1040 211 L1186 185"
              pathLength={1}
            />
          </g>
          <g className="car-outline-runner">
            <path
              className="car-outline-line outline-main"
              d="M54 373 C116 330 184 291 276 268 C350 212 467 151 640 139 C782 129 892 164 1010 238 C1076 238 1136 259 1170 304"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-main"
              d="M74 389 C181 421 334 425 470 398 C577 431 771 434 933 407 C1028 389 1114 384 1176 401"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M360 256 C454 188 565 160 690 164 C786 168 874 195 945 248"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M492 218 C581 181 704 181 805 216 C849 231 884 250 914 274"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M118 404 C214 431 345 433 462 414 C642 455 843 452 1012 420"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M503 401 C514 334 570 290 638 292 C708 295 753 348 752 414"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-detail"
              d="M908 397 C923 336 977 302 1037 310 C1092 319 1130 359 1131 416"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-accent"
              d="M740 306 C796 275 866 272 928 300 C890 333 828 352 748 352"
              pathLength={1}
            />
            <path
              className="car-outline-line outline-accent"
              d="M956 229 C1008 205 1080 191 1158 190 M1040 211 L1186 185"
              pathLength={1}
            />
          </g>
        </svg>
      </div>
    </div>
  );
}

export default function Home() {
  const [showIntro, setShowIntro] = useState(true);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const introTimer = window.setTimeout(
      () => setShowIntro(false),
      prefersReducedMotion ? 7600 : 8600,
    );

    return () => {
      window.clearTimeout(introTimer);
    };
  }, []);

  return (
    <main className="site-shell">
      {showIntro ? <IgnitionIntro /> : null}

      <div aria-hidden="true" className="canvas-stage">
        <HypercarCanvas />
      </div>

      <header className="topbar">
        <a className="brand" href="#top" aria-label="Nebula Garage">
          <span className="brand-mark">N</span>
          <span>Nebula Garage</span>
        </a>
        <nav aria-label="Menu principal" className="primary-nav">
          <a href="#atelier">Atelier</a>
          <a href="#engineering">Engenharia</a>
          <a href="#series">Serie 01</a>
          <a href="#experience">Experiencia</a>
        </nav>
        <a className="nav-cta" href="#request">
          Entrar no programa
        </a>
      </header>

      <section className="hero-layout" id="top">
        <div className="product-tag">
          <p>Montadora de hipercarros</p>
          <h1>NEBULA-01</h1>
          <span>Carbono exposto. Propulsao hibrida. Assinatura vermelha.</span>
        </div>

        <aside className="vision-card" id="vision" aria-labelledby="vision-title">
          <p className="eyebrow">Visao da empresa</p>
          <h2 id="vision-title">
            Construir hipercarros como instrumentos de precisao.
          </h2>
          <p>
            A Nebula Garage une aerodinamica ativa, manufatura artesanal e
            software de pista para criar series limitadas que parecem
            silenciosas no escuro e violentas quando a luz vermelha acende.
          </p>
          <div className="spec-grid" aria-label="Indicadores da visao Nebula">
            <span>
              <strong>01</strong>
              Serie fundadora
            </span>
            <span>
              <strong>980</strong>
              cv calibrados
            </span>
            <span>
              <strong>40</strong>
              unidades
            </span>
          </div>
        </aside>
      </section>

      <div className="storyline" aria-label="Experiencia Nebula Garage">
        <section
          className="section engineering-section"
          id="engineering"
          aria-labelledby="engineering-title"
        >
          <div className="section-heading">
            <p className="eyebrow">Engenharia emocional</p>
            <h2 id="engineering-title">
              Um hipercarro que parece uma sombra ate decidir atacar.
            </h2>
            <span>
              Cada sistema foi desenhado para criar contraste: silencio,
              precisao, brutalidade e uma assinatura vermelha que aparece como
              uma faisca no escuro.
            </span>
          </div>

          <div className="systems-grid">
            {engineeringSystems.map((system) => (
              <article className="system-card" key={system.kicker}>
                <p>{system.kicker}</p>
                <h3>{system.title}</h3>
                <span>{system.copy}</span>
                <strong>{system.metric}</strong>
                <small>{system.label}</small>
              </article>
            ))}
          </div>
        </section>

        <section
          className="section atelier-section"
          id="atelier"
          aria-labelledby="atelier-title"
        >
          <div className="atelier-visual" aria-hidden="true">
            <span className="atelier-image" />
            <div className="scanline" />
          </div>

          <div className="atelier-copy">
            <p className="eyebrow">Atelier orbital</p>
            <h2 id="atelier-title">Cada unidade nasce como uma peca unica.</h2>
            <p>
              A Nebula Garage trata configuracao como ritual: proporcao do
              assento, textura do carbono, tom do vermelho e resposta do pedal
              sao refinados em uma sala escura, com o carro aceso por linhas de
              luz.
            </p>
            <div className="atelier-steps">
              {atelierSteps.map((step, index) => (
                <span key={step}>
                  <strong>{String(index + 1).padStart(2, "0")}</strong>
                  {step}
                </span>
              ))}
            </div>
          </div>
        </section>

        <section
          className="section series-section"
          id="series"
          aria-labelledby="series-title"
        >
          <div className="series-intro">
            <p className="eyebrow">Serie 01</p>
            <h2 id="series-title">Quarenta carros. Nenhuma repeticao.</h2>
          </div>

          <div className="series-board">
            <div className="series-number" aria-hidden="true">
              40
            </div>
            <div className="series-copy">
              <p>
                A primeira serie Nebula existe para virar referencia: uma
                colecao curta, obsessiva e feita para clientes que querem
                presenca antes mesmo de ligar o motor.
              </p>
              <div className="series-detail-grid">
                {seriesDetails.map(([value, label]) => (
                  <span key={label}>
                    <strong>{value}</strong>
                    {label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section
          className="section experience-section"
          id="experience"
          aria-labelledby="experience-title"
        >
          <div className="experience-copy">
            <p className="eyebrow">Experiencia de posse</p>
            <h2 id="experience-title">
              O primeiro contato precisa parecer uma cena de cinema.
            </h2>
            <p>
              O cliente nao recebe apenas um carro. Recebe uma narrativa
              pessoal, calibrada para transformar cada entrega, cada volta e
              cada noite de pista em memoria.
            </p>
          </div>

          <div className="ownership-list">
            {ownershipMoments.map((moment) => (
              <span key={moment}>{moment}</span>
            ))}
          </div>
        </section>

        <section className="final-cta" id="request" aria-labelledby="request-title">
          <p className="eyebrow">Convite Nebula</p>
          <h2 id="request-title">Entre no programa antes da luz vermelha apagar.</h2>
          <a className="final-link" href="mailto:atelier@nebulagarage.example">
            Solicitar acesso privado
          </a>
        </section>
      </div>
    </main>
  );
}
