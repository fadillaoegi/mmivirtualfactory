import {
  ACCESSORIES,
  ACCESSORY_LABELS,
  CHARACTERS,
  CHARACTER_IDS,
  COLORS,
  COLOR_IDS,
  DEFAULT_LOOK,
  GENDERS,
  GENDER_LABELS,
  HAIRS,
  HAIR_LABELS,
  NAME_MAX,
  OUTFITS,
  OUTFIT_LABELS,
  SKINS,
  SKIN_IDS,
  characterFor,
  randomLook,
  validateName,
  type CharacterId,
  type Face,
  type Gender,
  type Hair,
  type L,
  type Look,
  type Profile,
} from "@mmivf/shared";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { saveFace, saveMe } from "../api";
import { forgetFace, tryFace } from "../face/store";
import { PrivacyNote } from "./Privacy";
import { ContextWatch } from "./Trouble";
import { useSiteInfo } from "./Contact";
import { FaceScan } from "./FaceScan";
import { LangSwitch, useI18n } from "../i18n";
import { Avatar, type Motion } from "../three/Avatar";
import { useDownloading } from "../three/ready";
import { REALISTIC } from "../three/realistic";
import { LoadingCover, MiniLoader } from "./Loader";
import { Logo } from "./Logo";

/** Close to the face once it is scanned; the whole person otherwise. */
function Aim({ near, low }: { near: boolean; low: boolean }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: { set: (x: number, y: number, z: number) => void } } | null;
  useEffect(() => {
    if (!controls) return;
    const face = low ? 1.57 : 1.66;
    controls.target.set(0, near ? face : 1, 0);
    camera.position.set(0, near ? face + 0.04 : 1.4, near ? 0.95 : 3.6);
  }, [near, low, camera, controls]);
  return null;
}

function Preview({ look, near }: { look: Look; near: boolean }) {
  const motion = useRef<Motion>({ speed: 0 });
  const { t } = useI18n();
  const busy = useDownloading();
  return (
    <>
    <Canvas className="creator-canvas" camera={{ position: [0, 1.4, 3.6], fov: 35 }} dpr={[1, 1.5]}>
      <ContextWatch />
      <color attach="background" args={["#eef1e2"]} />
      <ambientLight intensity={0.8} />
      <directionalLight position={[2, 4, 3]} intensity={1.6} />
      <hemisphereLight args={["#ffffff", "#c9d4ad", 0.6]} />
      {/* Soft light from the front, like a mirror lamp, so the scanned face is easy to judge. */}
      {near && <directionalLight position={[0, 1.9, 3]} intensity={1.1} />}
      <group position={[0, REALISTIC ? 0.01 : -0.05, 0]}>
        <Avatar look={look} motion={motion} fine />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.1, 40]} />
        <meshStandardMaterial color="#dde3c9" />
      </mesh>
      <Aim near={near} low={look.gender === "female"} />
      <OrbitControls makeDefault enablePan={false} enableZoom={false} minPolarAngle={Math.PI / 3} maxPolarAngle={Math.PI / 2} autoRotate={!near} autoRotateSpeed={1.2} />
    </Canvas>
    <LoadingCover show={busy} label={t("loadingPerson")} size={76} />
    </>
  );
}

function Chips<T extends string>({ label, options, labels, value, onChange }: { label: string; options: readonly T[]; labels: Record<T, L>; value: T; onChange: (v: T) => void }) {
  const { tr } = useI18n();
  return (
    <fieldset className="field">
      <legend>{label}</legend>
      <div className="chips">
        {options.map((o) => (
          <button key={o} type="button" className={o === value ? "chip chip--on" : "chip"} aria-pressed={o === value} onClick={() => onChange(o)}>
            {tr(labels[o])}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Realistic look: pick a finished person instead of putting one together. */
function People({ look, onChange }: { look: Look; onChange: (id: CharacterId) => void }) {
  const { t, tr } = useI18n();
  const chosen = characterFor(look);
  return (
    <fieldset className="field">
      <legend>{t("pickPerson")}</legend>
      <div className="people">
        {CHARACTER_IDS.filter((id) => CHARACTERS[id].look.gender === look.gender).map((id) => (
          <button key={id} type="button" className={id === chosen ? "person person--on" : "person"} aria-pressed={id === chosen} onClick={() => onChange(id)}>
            <img src={`/characters/${id}-portrait.webp`} alt="" width={160} height={200} />
            <span>{tr(CHARACTERS[id].name)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
const asPerson = (id: CharacterId): Look => ({ ...CHARACTERS[id].look, character: id });

export function Creator({ initial, mode, onSaved, onCancel, onDeleted }: { onDeleted?: () => void; initial: Profile | null; mode: "checkin" | "edit"; onSaved: (p: Profile) => void; onCancel?: () => void }) {
  const { t, tr } = useI18n();
  const [name, setName] = useState(initial?.name ?? "");
  const [look, setLook] = useState<Look>(initial?.look ?? DEFAULT_LOOK);
  const [error, setError] = useState<{ field: string; message: L } | null>(null);
  const [saving, setSaving] = useState(false);
  const mode3d = useSiteInfo().faceScan;
  const scans = REALISTIC && mode3d !== "off";
  const [scanning, setScanning] = useState(false);
  /** A new scan (`face`), "remove" for the saved one, or nothing changed. */
  const [scanned, setScanned] = useState<{ id: string; face: Face } | "remove" | null>(null);
  const [cameraless, setCameraless] = useState(false);
  const faceId = !scans ? undefined : scanned === "remove" ? undefined : (scanned?.id ?? initial?.look.face);
  const { face: _saved, ...plain } = look;
  const shown: Look = faceId ? { ...plain, face: faceId } : plain;
  const missing = scans && mode3d === "required" && mode === "checkin" && !faceId && !cameraless;
  const takeFace = (face: Face) => {
    if (scanned && scanned !== "remove") forgetFace(scanned.id);
    setScanned({ id: tryFace(face), face });
    setScanning(false);
  };
  const hairByGender = useRef<Partial<Record<Gender, Hair>>>({});
  // Changing a detail drops the finished person picked in the realistic look.
  const set = <K extends keyof Look>(key: K) => (value: Look[K]) => setLook(({ character: _, ...l }) => ({ ...l, [key]: value }));

  function chooseGender(gender: Gender) {
    if (gender === look.gender) return;
    if (REALISTIC) {
      setLook(asPerson(gender === "male" ? "man-shirt" : "woman-hijab"));
      return;
    }
    // Remember custom hair when switching back, while giving each model a clear starter look.
    hairByGender.current[look.gender] = look.hair;
    const hair = hairByGender.current[gender] ?? (gender === "male" ? "short" : "hijab");
    const { character: _, ...rest } = look;
    setLook({ ...rest, gender, hair });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const n = validateName(name);
    if (!n.ok) {
      setError({ field: "name", message: n.message });
      return;
    }
    setSaving(true);
    const res = await saveMe({ name: n.value, look: REALISTIC ? asPerson(characterFor(look)) : look });
    // The face needs a checked-in guest, so it follows the profile.
    const all = res.ok && scanned ? await saveFace(scanned === "remove" ? null : scanned.face) : res;
    setSaving(false);
    if (all.ok) onSaved(all.profile);
    else setError({ field: all.field, message: all.message });
  }

  return (
    <div className={mode === "edit" ? "creator creator--overlay" : "creator"}>
      <div className="creator-stage">
        <div className="brand">
          <Logo size={54} />
          <div>
            <h1>MMI Avatar</h1>
          </div>
        </div>
        <Preview look={shown} near={!!faceId} />
      </div>
      <form className="creator-panel panel" onSubmit={submit} noValidate>
        <header className="creator-head">
          <h2>{mode === "checkin" ? t("checkinTitle") : t("editTitle")}</h2>
          <LangSwitch />
        </header>
        <div className="field">
          <label htmlFor="name">{t("name")}</label>
          <input
            id="name"
            value={name}
            maxLength={NAME_MAX + 5}
            autoComplete="nickname"
            placeholder={t("namePlaceholder")}
            aria-invalid={error?.field === "name"}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
          />
        </div>
        <Chips label={t("gender")} options={GENDERS} labels={GENDER_LABELS} value={look.gender} onChange={chooseGender} />
        {scans && (
          <fieldset className="field">
            <legend>{t("face")}</legend>
            <div className="scan-row">
              <button type="button" className={faceId ? "btn btn--ghost" : "btn btn--primary"} onClick={() => setScanning(true)}>
                <span aria-hidden>📷</span> {t(faceId ? "scanAgain" : "scanStart")}
              </button>
              {faceId && (
                <button type="button" className="link-btn link-btn--warn" onClick={() => setScanned(initial?.look.face ? "remove" : null)}>
                  {t("scanRemove")}
                </button>
              )}
            </div>
            <p className="privacy-note">{t(faceId ? (characterFor(look) === "man-hygiene" ? "scanMasked" : "scanReady") : cameraless ? "scanWithout" : "scanWhy")}</p>
          </fieldset>
        )}
        {REALISTIC ? <People look={look} onChange={(id) => setLook(asPerson(id))} /> : (
          <>
            <fieldset className="field">
              <legend>{t("skin")}</legend>
              <div className="swatches">
                {SKIN_IDS.map((s) => (
                  <button key={s} type="button" className={s === look.skin ? "swatch swatch--on" : "swatch"} style={{ background: SKINS[s] }} aria-label={s} aria-pressed={s === look.skin} onClick={() => set("skin")(s)} />
                ))}
              </div>
            </fieldset>
            <Chips label={t("hair")} options={HAIRS} labels={HAIR_LABELS} value={look.hair} onChange={set("hair")} />
            <Chips label={t("outfit")} options={OUTFITS} labels={OUTFIT_LABELS} value={look.outfit} onChange={set("outfit")} />
            <Chips label={t("accessory")} options={ACCESSORIES} labels={ACCESSORY_LABELS} value={look.accessory} onChange={set("accessory")} />
            <fieldset className="field">
              <legend>{t("mainColor")}</legend>
              <div className="swatches">
                {COLOR_IDS.map((c) => (
                  <button key={c} type="button" className={c === look.color ? "swatch swatch--on" : "swatch"} style={{ background: COLORS[c] }} aria-label={c} aria-pressed={c === look.color} onClick={() => set("color")(c)} />
                ))}
              </div>
            </fieldset>
          </>
        )}
        <PrivacyNote onDeleted={mode === "edit" ? onDeleted : undefined} />
        {error && <p className="field-error">{tr(error.message)}</p>}
        <div className="actions">
          <button type="button" className="btn btn--ghost" onClick={() => setLook(REALISTIC ? asPerson(CHARACTER_IDS[Math.floor(Math.random() * CHARACTER_IDS.length)]!) : randomLook())}>
            {t("random")}
          </button>
          {onCancel && (
            <button type="button" className="btn btn--ghost" onClick={onCancel}>
              {t("cancel")}
            </button>
          )}
          <button type="submit" className="btn btn--primary" disabled={saving || missing}>
            {saving && <MiniLoader />}
            {saving ? t("saving") : mode === "checkin" ? t("enter") : t("save")}
          </button>
        </div>
      </form>
      {scanning && <FaceScan onDone={takeFace} onNoCamera={() => setCameraless(true)} onClose={() => setScanning(false)} />}
    </div>
  );
}
