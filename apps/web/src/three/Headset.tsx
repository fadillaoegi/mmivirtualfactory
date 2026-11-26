import type { Look } from "@mmivf/shared";
import { useMemo } from "react";
import * as THREE from "three";

const BAND_OPTIONS = { depth: 0.046, steps: 1, bevelEnabled: true, bevelSegments: 2, bevelSize: 0.0015, bevelThickness: 0.0015, curveSegments: 24 };
const PAD_OPTIONS = { ...BAND_OPTIONS, depth: 0.036, bevelSize: 0.002, bevelThickness: 0.002 };

function bandShape(radius: number, crown: number, thickness: number, inset = 0) {
  const base = 0.045;
  const shape = new THREE.Shape();
  shape.absellipse(0, base, radius, crown - base, inset, Math.PI - inset, false, 0);
  shape.absellipse(0, base, radius - thickness, crown - base - thickness, Math.PI - inset, inset, true, 0);
  shape.closePath();
  return shape;
}

/** A fitted communications headset. All positions are relative to the avatar's head. */
export function Headset({ look }: { look: Look }) {
  const fit = useMemo(() => {
    switch (look.hair) {
      case "bald": return { radius: look.gender === "male" ? 0.278 : 0.265, crown: 0.284 };
      case "curly": return { radius: 0.335, crown: 0.36 };
      case "hijab": return { radius: 0.315, crown: 0.345 };
      case "long": return { radius: 0.29, crown: 0.32 };
      default: return { radius: 0.287, crown: 0.318 };
    }
  }, [look.hair, look.gender]);
  const band = useMemo(() => bandShape(fit.radius, fit.crown, 0.011), [fit]);
  const padding = useMemo(() => bandShape(fit.radius - 0.011, fit.crown - 0.011, 0.012, 0.17), [fit]);
  const padX = fit.radius + 0.008;
  const shellX = padX + 0.027;
  const outerX = shellX + 0.023;
  const boom = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(-shellX, -0.015, 0.045),
    new THREE.Vector3(-shellX - 0.005, -0.035, 0.11),
    new THREE.Vector3(-0.25, -0.09, 0.235),
    new THREE.Vector3(-0.15, -0.115, 0.285),
    new THREE.Vector3(-0.085, -0.11, 0.292),
  ]), [shellX]);
  const mic = useMemo(() => ({
    point: boom.getPoint(1),
    rotation: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), boom.getTangent(1).normalize()),
  }), [boom]);

  return (
    <group>
      {/* An elliptical ribbon crosses left-to-right over the crown, with a soft inner pad. */}
      <mesh position={[0, 0, -0.05]}>
        <extrudeGeometry args={[band, BAND_OPTIONS]} />
        <meshStandardMaterial color="#303638" roughness={0.42} metalness={0.12} />
      </mesh>
      <mesh position={[0, 0, -0.045]}>
        <extrudeGeometry args={[padding, PAD_OPTIONS]} />
        <meshStandardMaterial color="#42494a" roughness={0.94} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Short telescoping brackets physically connect the band to each earpiece. */}
          <mesh position={[side * (fit.radius + 0.013), 0.025, -0.025]}>
            <boxGeometry args={[0.019, 0.076, 0.026]} />
            <meshStandardMaterial color="#687174" metalness={0.35} roughness={0.38} />
          </mesh>
          <mesh position={[side * ((fit.radius + outerX) / 2), 0.062, -0.025]}>
            <boxGeometry args={[outerX - fit.radius + 0.018, 0.018, 0.026]} />
            <meshStandardMaterial color="#383f42" metalness={0.15} roughness={0.4} />
          </mesh>
          <mesh position={[side * outerX, 0.022, -0.025]}>
            <boxGeometry args={[0.014, 0.09, 0.026]} />
            <meshStandardMaterial color="#383f42" metalness={0.15} roughness={0.4} />
          </mesh>
          {/* Soft oval ear pads and a separate, shallow outer housing. */}
          <mesh position={[side * padX, -0.015, 0]} scale={[0.29, 1, 1]}>
            <capsuleGeometry args={[0.052, 0.052, 6, 20]} />
            <meshStandardMaterial color="#454c4d" roughness={0.95} />
          </mesh>
          <mesh position={[side * shellX, -0.015, 0]} scale={[0.4, 1, 0.94]}>
            <capsuleGeometry args={[0.055, 0.055, 8, 24]} />
            <meshStandardMaterial color="#252d30" roughness={0.38} metalness={0.1} />
          </mesh>
          <mesh position={[side * outerX, -0.015, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.016, 0.016, 0.012, 16]} />
            <meshStandardMaterial color="#737d7f" metalness={0.4} roughness={0.32} />
          </mesh>
          {[-0.025, 0, 0.025].map((y) => (
            <mesh key={y} position={[side * (outerX + 0.001), -0.015 + y, 0.018]}>
              <boxGeometry args={[0.004, 0.003, 0.027]} />
              <meshStandardMaterial color="#566165" roughness={0.55} />
            </mesh>
          ))}
        </group>
      ))}
      {/* The boom starts at the left housing and bends around the cheek, clear of the face. */}
      <mesh position={[-shellX, -0.015, 0.045]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.021, 0.021, 0.024, 16]} />
        <meshStandardMaterial color="#525d60" roughness={0.38} metalness={0.2} />
      </mesh>
      <mesh>
        <tubeGeometry args={[boom, 32, 0.007, 8, false]} />
        <meshStandardMaterial color="#343d40" roughness={0.65} />
      </mesh>
      <mesh position={mic.point} quaternion={mic.rotation}>
        <capsuleGeometry args={[0.015, 0.034, 6, 16]} />
        <meshStandardMaterial color="#192226" roughness={0.98} />
      </mesh>
    </group>
  );
}
