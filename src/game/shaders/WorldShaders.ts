import * as THREE from 'three';

export interface OceanWaterUniforms {
  uWaterTime: { value: number };
  uWaterSunDir: { value: THREE.Vector3 };
  uWaterHorizon: { value: THREE.Color };
  uWaterNight: { value: number };
}

/**
 * Injects animated Gerstner wave ripples, Fresnel sky reflection, sun specular sparkle,
 * and coastal surf foam onto a physical water MeshStandardMaterial.
 */
export function applyOceanWaterShader(
  mat: THREE.MeshStandardMaterial,
  uniforms: OceanWaterUniforms,
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWaterTime = uniforms.uWaterTime;
    shader.uniforms.uWaterSunDir = uniforms.uWaterSunDir;
    shader.uniforms.uWaterHorizon = uniforms.uWaterHorizon;
    shader.uniforms.uWaterNight = uniforms.uWaterNight;

    shader.vertexShader = `
      uniform float uWaterTime;
      varying vec3 vOceanWorldPos;
      ${shader.vertexShader}
    `
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 oceanWp = modelMatrix * vec4(transformed, 1.0);
         float w1 = sin(oceanWp.x * 0.09 + uWaterTime * 1.45) * cos(oceanWp.z * 0.07 + uWaterTime * 1.1) * 0.16;
         float w2 = sin(oceanWp.x * 0.22 - oceanWp.z * 0.18 + uWaterTime * 2.15) * 0.06;
         transformed.y += w1 + w2;
         vOceanWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = `
      uniform float uWaterTime;
      uniform vec3 uWaterSunDir;
      uniform vec3 uWaterHorizon;
      uniform float uWaterNight;
      varying vec3 vOceanWorldPos;
      ${shader.fragmentShader}
    `
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float waveSpark = sin(vOceanWorldPos.x * 0.45 + uWaterTime * 1.9) * cos(vOceanWorldPos.z * 0.42 - uWaterTime * 1.6);
         roughnessFactor = clamp(0.08 + abs(waveSpark) * 0.09, 0.05, 0.24);`,
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 viewDirW = normalize(cameraPosition - vOceanWorldPos);
         float fresnel = pow(1.0 - max(dot(viewDirW, vec3(0.0, 1.0, 0.0)), 0.0), 4.0);
         vec3 reflSky = mix(uWaterHorizon * 0.88, vec3(0.08, 0.14, 0.26), uWaterNight * 0.72);
         gl_FragColor.rgb = mix(gl_FragColor.rgb, reflSky, clamp(fresnel * 0.65, 0.05, 0.68));

         // Sun glitter specular highlight across wave crests
         vec3 sunD = normalize(uWaterSunDir);
         vec3 waveN = normalize(vec3(
           cos(vOceanWorldPos.x * 0.35 + uWaterTime * 2.0) * 0.14,
           1.0,
           sin(vOceanWorldPos.z * 0.32 - uWaterTime * 1.7) * 0.14
         ));
         vec3 reflRay = reflect(-sunD, waveN);
         float specAmt = pow(max(dot(viewDirW, reflRay), 0.0), 96.0) * max(sunD.y + 0.15, 0.0);
         gl_FragColor.rgb += vec3(1.0, 0.92, 0.78) * specAmt * 1.45;

         // Shoreline surf foam crest along eastern shoreline (x ~ -490..-535)
         float shoreDist = clamp((-492.0 - vOceanWorldPos.x) / 38.0, 0.0, 1.0);
         float surfBand = smoothstep(0.55, 0.02, shoreDist) *
           (0.5 + 0.5 * sin(vOceanWorldPos.x * 0.35 + uWaterTime * 2.6 + sin(vOceanWorldPos.z * 0.08) * 2.2));
         gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.86, 0.91, 0.95) * (1.0 - uWaterNight * 0.55), clamp(surfBand * 0.65, 0.0, 0.7));
         #include <dithering_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => 'redline-ocean-water-v1';
}

/**
 * Injects world-space rain puddles into asphalt PBR materials:
 * Puddle basins darken slightly and become mirror-glossy (roughness ~ 0.045)
 * while surrounding wet tarmac retains realistic micro-aggregate sheen.
 */
export function applyWetAsphaltPuddleShader(
  mat: THREE.MeshStandardMaterial,
  wetnessUniform: { value: number },
  cacheKeySuffix = 'road',
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRoadWetness = wetnessUniform;
    shader.vertexShader = `
      varying vec3 vAsphaltWorldPos;
      ${shader.vertexShader}
    `.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vAsphaltWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
    );

    shader.fragmentShader = `
      uniform float uRoadWetness;
      varying vec3 vAsphaltWorldPos;
      float asphaltHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float asphaltNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(asphaltHash(i + vec2(0.0, 0.0)), asphaltHash(i + vec2(1.0, 0.0)), u.x),
          mix(asphaltHash(i + vec2(0.0, 1.0)), asphaltHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float puddleMaskAt(vec2 xz, float wet) {
        if (wet <= 0.02) return 0.0;
        float n1 = asphaltNoise(xz * 0.075);
        float n2 = asphaltNoise(xz * 0.21 + 17.3) * 0.45;
        float val = n1 * 0.72 + n2 * 0.28;
        float thresh = mix(0.95, 0.46, clamp(wet, 0.0, 1.0));
        return smoothstep(thresh, thresh + 0.14, val);
      }
      ${shader.fragmentShader}
    `
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
         float pMask = puddleMaskAt(vAsphaltWorldPos.xz, uRoadWetness);
         diffuseColor.rgb *= mix(1.0, 0.62, uRoadWetness * 0.55 + pMask * 0.45);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
         float pRoughMask = puddleMaskAt(vAsphaltWorldPos.xz, uRoadWetness);
         float dampRough = mix(roughnessFactor, 0.26, uRoadWetness);
         roughnessFactor = mix(dampRough, 0.045, pRoughMask);`,
      );
  };
  mat.customProgramCacheKey = () => `redline-wet-puddle-${cacheKeySuffix}-v1`;
}

/**
 * Calibrated subtle filmic grading & edge vignette shader pass for GPU post-processing.
 */
export const CinematicGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: 0.22 },
    uContrast: { value: 1.06 },
    uSaturation: { value: 1.08 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uContrast;
    uniform float uSaturation;
    varying vec2 vUv;
    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      vec2 centered = (vUv - 0.5) * 2.0;
      float vig = 1.0 - dot(centered, centered) * uVignette * 0.36;
      col *= clamp(vig, 0.65, 1.0);
      gl_FragColor = vec4(max(col, 0.0), tex.a);
    }
  `,
};
