import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { DominantPalette } from './useDominantColors';
import { AuraShader, skinIdToCode, VinylShader, type VinylSkinId } from './VinylShader';

const DUST_COUNT = 120;
const DUMMY_OBJ = new THREE.Object3D();

interface AuraUniforms {
  uColorPrimary: THREE.IUniform<THREE.Color>;
  uColorSecondary: THREE.IUniform<THREE.Color>;
  uBassPulse: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
}

interface VinylUniforms {
  uCoverTexture: THREE.IUniform<THREE.Texture | null>;
  uRotation: THREE.IUniform<number>;
  uTime: THREE.IUniform<number>;
  uSkin: THREE.IUniform<number>;
  uBassPulse: THREE.IUniform<number>;
  uOpacity: THREE.IUniform<number>;
  uAccentColor: THREE.IUniform<THREE.Color>;
}

/** Libera deterministcamente geometrie, materiali e texture WebGL alla chiusura dello stage. */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
      ? [mesh.material]
      : [];
    for (const mat of materials) {
      for (const val of Object.values(mat)) {
        if ((val as THREE.Texture)?.isTexture) {
          (val as THREE.Texture).dispose();
        }
      }
      if ('uniforms' in mat && mat.uniforms) {
        const uniforms = (mat as THREE.ShaderMaterial).uniforms;
        for (const u of Object.values(uniforms)) {
          if ((u?.value as THREE.Texture)?.isTexture) {
            (u.value as THREE.Texture).dispose();
          }
        }
      }
      mat.dispose();
    }
  });
}

interface VinylStage3DProps {
  albumArtUrl?: string;
  isPlaying: boolean;
  rpm: 33 | 45;
  pitchPercent: number;
  skin: VinylSkinId;
  palette: DominantPalette;
  bassLevel: number;
  isAnimationPaused: boolean;
}

function createFallbackDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 36, 256, 256, 256);
    grad.addColorStop(0, '#1e293b');
    grad.addColorStop(0.55, '#090d14');
    grad.addColorStop(1, '#020305');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1.5;
    for (let r = 80; r < 245; r += 18) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('JLAUNCHER STUDIO', 256, 245);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '500 15px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif';
    ctx.fillText('SPATIAL M4 DECK', 256, 274);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const AmbientAuraMesh: React.FC<{
  palette: DominantPalette;
  bassLevelRef: React.MutableRefObject<number>;
}> = ({ palette, bassLevelRef }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const shaderRef = useRef<THREE.ShaderMaterial>(null);

  const auraMaterial = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(AuraShader.uniforms),
      vertexShader: AuraShader.vertexShader,
      fragmentShader: AuraShader.fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const uniforms = mat.uniforms as unknown as AuraUniforms;
    uniforms.uColorPrimary.value.set(palette.primary);
    uniforms.uColorSecondary.value.set(palette.secondary);
    return mat;
  }, []);

  useEffect(() => {
    const uniforms = auraMaterial.uniforms as unknown as AuraUniforms;
    uniforms.uColorPrimary.value.set(palette.primary);
    uniforms.uColorSecondary.value.set(palette.secondary);
  }, [palette.primary, palette.secondary, auraMaterial]);

  useEffect(() => {
    return () => {
      auraMaterial.dispose();
    };
  }, [auraMaterial]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    if (!shaderRef.current) return;
    const uniforms = shaderRef.current.uniforms as unknown as AuraUniforms;
    const bass = bassLevelRef.current;
    uniforms.uTime.value = state.clock.elapsedTime;
    uniforms.uBassPulse.value = THREE.MathUtils.lerp(
      uniforms.uBassPulse.value,
      bass,
      Math.min(1, delta * 8),
    );
    if (meshRef.current) {
      const s = 1.0 + bass * 0.04;
      meshRef.current.scale.set(s, s, 1);
    }
  });

  return (
    <mesh ref={meshRef} position={[0, 0, -0.35]}>
      <planeGeometry args={[7.8, 7.8, 24, 24]} />
      <primitive object={auraMaterial} ref={shaderRef} attach="material" />
    </mesh>
  );
};

const FloatingDustInstanced: React.FC<{
  bassLevelRef: React.MutableRefObject<number>;
}> = ({ bassLevelRef }) => {
  const instancedRef = useRef<THREE.InstancedMesh>(null);

  const particleState = useMemo(() => {
    const pos = new Float32Array(DUST_COUNT * 3);
    const spd = new Float32Array(DUST_COUNT * 3);
    const scl = new Float32Array(DUST_COUNT);
    for (let i = 0; i < DUST_COUNT; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 8.5;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 6.0;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 3.0;

      spd[i * 3] = (Math.random() - 0.5) * 0.07;
      spd[i * 3 + 1] = 0.05 + Math.random() * 0.08;
      spd[i * 3 + 2] = (Math.random() - 0.5) * 0.04;
      scl[i] = 0.012 + Math.random() * 0.018;
    }
    return { pos, spd, scl };
  }, []);

  useFrame((_, rawDelta) => {
    const mesh = instancedRef.current;
    if (!mesh) return;
    const delta = Math.min(rawDelta, 0.05);
    const speedMul = 1.0 + bassLevelRef.current * 1.6;
    const { pos, spd, scl } = particleState;

    for (let i = 0; i < DUST_COUNT; i++) {
      const idx = i * 3;
      let px = (pos[idx] ?? 0) + (spd[idx] ?? 0) * delta * speedMul;
      let py = (pos[idx + 1] ?? 0) + (spd[idx + 1] ?? 0) * delta * speedMul;
      const pz = (pos[idx + 2] ?? 0) + (spd[idx + 2] ?? 0) * delta * speedMul;

      if (py > 3.2) {
        py = -3.2;
        px = (Math.random() - 0.5) * 8.5;
      }
      if (px > 4.4) px = -4.4;
      if (px < -4.4) px = 4.4;

      pos[idx] = px;
      pos[idx + 1] = py;
      pos[idx + 2] = pz;

      DUMMY_OBJ.position.set(px, py, pz);
      DUMMY_OBJ.scale.setScalar(scl[i] ?? 0.015);
      DUMMY_OBJ.updateMatrix();
      mesh.setMatrixAt(i, DUMMY_OBJ.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={instancedRef} args={[undefined, undefined, DUST_COUNT]}>
      <sphereGeometry args={[1, 6, 6]} />
      <meshBasicMaterial
        color="#e2e8f0"
        transparent
        opacity={0.34}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
      />
    </instancedMesh>
  );
};

const VinylSceneContent: React.FC<Omit<VinylStage3DProps, 'isAnimationPaused'>> = ({
  albumArtUrl,
  isPlaying,
  rpm,
  pitchPercent,
  skin,
  palette,
  bassLevel,
}) => {
  const rootRef = useRef<THREE.Group>(null);
  const platterRef = useRef<THREE.Group>(null);
  const tonearmRef = useRef<THREE.Group>(null);
  const materialRef = useRef<THREE.ShaderMaterial>(null);
  const rotRef = useRef<number>(0);
  const smoothedSpeedRef = useRef<number>(0);
  const bassLevelRef = useRef<number>(bassLevel);
  bassLevelRef.current = bassLevel;

  const fallbackTexture = useMemo(() => createFallbackDiscTexture(), []);
  const activeCustomTextureRef = useRef<THREE.Texture | null>(null);

  const vinylMaterial = useMemo(() => {
    const mat = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.clone(VinylShader.uniforms),
      vertexShader: VinylShader.vertexShader,
      fragmentShader: VinylShader.fragmentShader,
      transparent: true,
      side: THREE.DoubleSide,
    });
    const uniforms = mat.uniforms as unknown as VinylUniforms;
    uniforms.uCoverTexture.value = fallbackTexture;
    return mat;
  }, [fallbackTexture]);

  useEffect(() => {
    const uniforms = vinylMaterial.uniforms as unknown as VinylUniforms;
    uniforms.uSkin.value = skinIdToCode(skin);
    try {
      uniforms.uAccentColor.value.set(palette.accent);
    } catch {
      uniforms.uAccentColor.value.set('#0a84ff');
    }
  }, [skin, palette.accent, vinylMaterial]);

  useEffect(() => {
    const uniforms = vinylMaterial.uniforms as unknown as VinylUniforms;
    if (!albumArtUrl) {
      uniforms.uCoverTexture.value = fallbackTexture;
      return;
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      albumArtUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.generateMipmaps = true;
        loaded.minFilter = THREE.LinearMipmapLinearFilter;
        loaded.magFilter = THREE.LinearFilter;
        loaded.wrapS = THREE.ClampToEdgeWrapping;
        loaded.wrapT = THREE.ClampToEdgeWrapping;
        if (activeCustomTextureRef.current) {
          activeCustomTextureRef.current.dispose();
        }
        activeCustomTextureRef.current = loaded;
        uniforms.uCoverTexture.value = loaded;
      },
      undefined,
      () => {
        if (!cancelled) {
          uniforms.uCoverTexture.value = fallbackTexture;
        }
      },
    );

    return () => {
      cancelled = true;
    };
  }, [albumArtUrl, fallbackTexture, vinylMaterial]);

  useEffect(() => {
    const root = rootRef.current;
    return () => {
      if (activeCustomTextureRef.current) {
        activeCustomTextureRef.current.dispose();
        activeCustomTextureRef.current = null;
      }
      fallbackTexture.dispose();
      vinylMaterial.dispose();
      if (root) {
        disposeObject3D(root);
      }
    };
  }, [fallbackTexture, vinylMaterial]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const omegaBase = ((rpm / 60) * Math.PI * 2) * (1 + pitchPercent / 100);
    const targetSpeed = isPlaying ? omegaBase * 0.55 : 0;

    smoothedSpeedRef.current = THREE.MathUtils.lerp(
      smoothedSpeedRef.current,
      targetSpeed,
      Math.min(1, delta * 3.5),
    );
    rotRef.current += smoothedSpeedRef.current * delta;

    if (platterRef.current) {
      platterRef.current.rotation.z = -rotRef.current;
      const pulse = 1.0 + bassLevelRef.current * 0.025;
      platterRef.current.scale.set(pulse, pulse, 1.0);
    }

    if (tonearmRef.current) {
      const targetArmAngle = isPlaying ? -0.34 : 0.04;
      tonearmRef.current.rotation.z = THREE.MathUtils.lerp(
        tonearmRef.current.rotation.z,
        targetArmAngle,
        Math.min(1, delta * 4.5),
      );
    }

    if (materialRef.current) {
      const uniforms = materialRef.current.uniforms as unknown as VinylUniforms;
      uniforms.uTime.value = state.clock.elapsedTime;
      uniforms.uRotation.value = rotRef.current;
      uniforms.uBassPulse.value = bassLevelRef.current;
    }
  });

  return (
    <group ref={rootRef}>
      <ambientLight intensity={0.85} />
      <directionalLight position={[4, 6, 6]} intensity={1.7} />

      <AmbientAuraMesh palette={palette} bassLevelRef={bassLevelRef} />
      <FloatingDustInstanced bassLevelRef={bassLevelRef} />

      {/* Platter + Vinyl */}
      <group ref={platterRef} position={[0, 0, 0]}>
        <mesh position={[0, 0, 0.008]}>
          <ringGeometry args={[0.052, 2.0, 96, 32]} />
          <primitive object={vinylMaterial} ref={materialRef} attach="material" />
        </mesh>
        <mesh position={[0, 0, -0.008]} rotation={[0, Math.PI, 0]}>
          <ringGeometry args={[0.052, 2.0, 96, 32]} />
          <primitive object={vinylMaterial} attach="material" />
        </mesh>
        {/* Rim Edge */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[2.0, 2.0, 0.016, 96, 1, true]} />
          <meshStandardMaterial
            color={skin === 'cyberpunk' ? palette.accent : '#2c2f36'}
            roughness={0.22}
            metalness={0.82}
            transparent
            opacity={skin === 'cyberpunk' ? 0.9 : 0.72}
          />
        </mesh>
      </group>

      {/* Tonearm 3D */}
      <group ref={tonearmRef} position={[2.22, 1.48, 0.14]}>
        <mesh>
          <cylinderGeometry args={[0.2, 0.22, 0.12, 24]} />
          <meshStandardMaterial color="#8e8e93" metalness={0.85} roughness={0.25} />
        </mesh>
        <mesh position={[-0.45, -1.02, 0.04]} rotation={[0, 0, -0.38]}>
          <cylinderGeometry args={[0.032, 0.032, 2.35, 16]} />
          <meshStandardMaterial color="#e5e5ea" metalness={0.9} roughness={0.18} />
        </mesh>
        <mesh position={[-0.95, -2.02, 0.06]} rotation={[0, 0, -0.58]}>
          <boxGeometry args={[0.16, 0.34, 0.08]} />
          <meshStandardMaterial color="#1c1c1e" metalness={0.4} roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
};

const VinylStage3D: React.FC<VinylStage3DProps> = (props) => {
  return (
    <div className="h-[350px] w-full max-w-[520px] rounded-[24px] overflow-hidden relative">
      <Canvas
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance', alpha: true }}
        frameloop={props.isAnimationPaused ? 'never' : 'always'}
        camera={{ position: [0, 0, 5.2], fov: 44 }}
      >
        <VinylSceneContent
          albumArtUrl={props.albumArtUrl}
          isPlaying={props.isPlaying}
          rpm={props.rpm}
          pitchPercent={props.pitchPercent}
          skin={props.skin}
          palette={props.palette}
          bassLevel={props.bassLevel}
        />
      </Canvas>
    </div>
  );
};

export default VinylStage3D;
