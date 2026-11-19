import * as THREE from 'three';

export type VinylSkinId = 'picture' | 'classic' | 'prism' | 'cyberpunk';

export const VINYL_SKINS: Array<{ id: VinylSkinId; label: string; skinCode: number }> = [
  { id: 'classic', label: 'Classic', skinCode: 1 },
  { id: 'picture', label: 'Picture', skinCode: 0 },
  { id: 'prism', label: 'Prism', skinCode: 2 },
  { id: 'cyberpunk', label: 'Cyberpunk', skinCode: 3 },
];

export function skinIdToCode(skin: VinylSkinId): number {
  switch (skin) {
    case 'classic':
      return 1;
    case 'prism':
      return 2;
    case 'cyberpunk':
      return 3;
    case 'picture':
    default:
      return 0;
  }
}

export const VinylShader = {
  uniforms: {
    uCoverTexture: { value: null as THREE.Texture | null },
    uRotation: { value: 0 },
    uTime: { value: 0 },
    uSkin: { value: 1 },
    uBassPulse: { value: 0 },
    uOpacity: { value: 1.0 },
    uAccentColor: { value: new THREE.Color('#0a84ff') },
  },

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vLocalPosition;
    varying vec3 vWorldPosition;

    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vLocalPosition = position;

      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPos.xyz;

      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D uCoverTexture;
    uniform float uTime;
    uniform float uRotation;
    uniform int uSkin;
    uniform float uBassPulse;
    uniform float uOpacity;
    uniform vec3 uAccentColor;

    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vLocalPosition;
    varying vec3 vWorldPosition;

    void main() {
      vec3 pos = vLocalPosition;
      float r = length(pos.xy);

      if (r < 0.052) {
        discard;
      }

      vec3 N = normalize(vNormal);
      vec3 V = normalize(cameraPosition - vWorldPosition);

      if (r >= 0.052 && r < 0.075) {
        float ringEdge = smoothstep(0.052, 0.055, r);
        float ringOuter = smoothstep(0.075, 0.072, r);
        vec3 metallicSpindle = vec3(0.82, 0.84, 0.88);
        vec3 L = normalize(vec3(0.5, 1.0, 1.5));
        vec3 H = normalize(L + V);
        float spec = pow(max(0.0, dot(N, H)), 32.0) * 0.45;
        gl_FragColor = vec4((metallicSpindle * 0.78 + spec) * ringEdge * ringOuter, uOpacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        return;
      }

      float discRadius = 2.0;
      float outerRim = smoothstep(2.0, 1.988, r);
      float innerShadow = smoothstep(0.075, 0.082, r);

      vec2 fullUv = vec2(
        (pos.x / (discRadius * 2.0)) + 0.5,
        (pos.y / (discRadius * 2.0)) + 0.5
      );
      fullUv = clamp(fullUv, 0.001, 0.999);

      vec4 coverColor = texture2D(uCoverTexture, fullUv);
      float nDotV = max(0.0, dot(N, V));
      float fresnel = pow(1.0 - nDotV, 3.5);

      vec3 finalColor = vec3(0.0);
      float alpha = outerRim;

      // Skin 0: Picture Disc
      if (uSkin == 0) {
        float subtleGroove = sin(r * 900.0) * 0.015;
        float rimSheen = smoothstep(1.92, 1.99, r) * 0.18;
        finalColor = coverColor.rgb * (1.0 + subtleGroove);
        finalColor += vec3(0.92, 0.94, 1.0) * (fresnel * 0.22 + rimSheen);
      }
      // Skin 1: Classic Obsidian Vinyl
      else if (uSkin == 1) {
        float labelRadius = 0.78;
        if (r < labelRadius) {
          vec2 labelUv = vec2(
            (pos.x / (labelRadius * 2.0)) + 0.5,
            (pos.y / (labelRadius * 2.0)) + 0.5
          );
          labelUv = clamp(labelUv, 0.001, 0.999);
          vec4 labelColor = texture2D(uCoverTexture, labelUv);
          float labelBorder = smoothstep(labelRadius, labelRadius - 0.015, r);
          finalColor = labelColor.rgb * labelBorder + vec3(0.08) * fresnel;
        } else {
          vec3 vinylBlack = vec3(0.035, 0.035, 0.042);
          float angle = atan(pos.y, pos.x);
          float anisoA = pow(abs(cos(angle + 0.6)), 24.0) * 0.36;
          float anisoB = pow(abs(sin(angle + 0.6)), 24.0) * 0.36;
          float grooves = sin(r * 850.0) * 0.045;
          float runOut = smoothstep(0.78, 0.85, r) * smoothstep(1.95, 1.88, r);
          finalColor = vinylBlack + vec3(0.85, 0.88, 0.95) * (anisoA + anisoB + grooves) * runOut;
          finalColor += vec3(0.7, 0.72, 0.78) * fresnel * 0.25;
        }
      }
      // Skin 2: Prism Crystal
      else if (uSkin == 2) {
        float chromaticShift = 0.014 * (1.0 + uBassPulse * 0.45);
        vec4 colR = texture2D(uCoverTexture, fullUv + vec2(chromaticShift, 0.0));
        vec4 colG = texture2D(uCoverTexture, fullUv);
        vec4 colB = texture2D(uCoverTexture, fullUv - vec2(chromaticShift, 0.0));
        vec3 frostedArtwork = vec3(colR.r, colG.g, colB.b) * 0.58;
        vec3 glassEdge = vec3(0.72, 0.86, 1.0) * pow(1.0 - nDotV, 2.0) * 0.62;
        float glassGroove = sin(r * 500.0) * 0.03;
        finalColor = frostedArtwork + glassEdge + glassGroove;
        alpha = outerRim * (0.68 + fresnel * 0.32);
      }
      // Skin 3: Neon Cyberpunk
      else {
        vec3 darkArt = coverColor.rgb * 0.35;
        float rimStart = 1.82 - uBassPulse * 0.06;
        float neonGlow = smoothstep(rimStart, 1.98, r);
        vec3 neonColor = uAccentColor * (1.9 + uBassPulse * 1.4);
        float innerNeon = smoothstep(0.11, 0.08, r) * smoothstep(0.075, 0.082, r);
        finalColor = darkArt + neonColor * neonGlow + uAccentColor * innerNeon * 1.8;
        finalColor += vec3(1.0) * fresnel * 0.16;
      }

      gl_FragColor = vec4(finalColor * innerShadow * outerRim, alpha * uOpacity);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};

export const AuraShader = {
  uniforms: {
    uColorPrimary: { value: new THREE.Color('#0a84ff') },
    uColorSecondary: { value: new THREE.Color('#ff9f0a') },
    uBassPulse: { value: 0 },
    uTime: { value: 0 },
    uOpacity: { value: 0.9 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColorPrimary;
    uniform vec3 uColorSecondary;
    uniform float uBassPulse;
    uniform float uTime;
    uniform float uOpacity;
    varying vec2 vUv;

    void main() {
      vec2 center = vUv - 0.5;
      float dist = length(center) * 2.0;
      float glow = exp(-dist * 2.6) * (0.35 + uBassPulse * 0.32);
      float wave = sin(dist * 6.0 - uTime * 1.4) * 0.04;
      glow = max(0.0, glow + wave);
      vec3 auraCol = mix(uColorPrimary, uColorSecondary, clamp(dist, 0.0, 1.0));
      float borderFade = smoothstep(1.0, 0.58, dist);
      float alpha = glow * borderFade * uOpacity;
      gl_FragColor = vec4(auraCol * alpha, alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};
