"use client";

import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";

/** Only on High. Contact shadows, a soft glow from lights, and smooth edges. */
export default function Effects() {
  return (
    <EffectComposer multisampling={0}>
      <N8AO aoRadius={0.55} distanceFalloff={0.6} intensity={2.2} quality="medium" halfRes />
      <Bloom mipmapBlur luminanceThreshold={1.02} luminanceSmoothing={0.2} intensity={0.35} />
      <Vignette offset={0.25} darkness={0.42} />
      <SMAA />
    </EffectComposer>
  );
}
