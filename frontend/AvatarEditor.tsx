import { useEffect, useRef, useState } from "react";
import {
  Upload,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  Minimize2,
  RefreshCw,
  X,
  Check,
  Image as ImageIcon,
  Palette,
  Trash2,
} from "lucide-react";
import { AVATAR_GRADIENTS, Face, PORTRAIT_POS, initials } from "./shared";

type Props = {
  value?: string;
  name: string;
  existing: any[];
  onApply: (avatar: string) => void;
  onClose: () => void;
};

const STAGE = 240;

export function AvatarEditor({ value = "", name, existing, onApply, onClose }: Props) {
  const [tab, setTab] = useState<"upload" | "presets" | "monogram">("upload");
  const [src, setSrc] = useState<string>(value.startsWith("data:image/") ? value : "");
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [fitMode, setFitMode] = useState<"cover" | "contain">("cover");
  const [bgFill, setBgFill] = useState("#122432");
  const [selected, setSelected] = useState(value);
  const [drag, setDrag] = useState<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const [err, setErr] = useState("");
  const imgRef = useRef<HTMLImageElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!src) {
      imgRef.current = null;
      setNatural(null);
      return;
    }
    const im = new Image();
    im.onload = () => {
      imgRef.current = im;
      setNatural({ w: im.naturalWidth, h: im.naturalHeight });
    };
    im.onerror = () => {
      setErr("Could not decode that image. Try JPG, PNG, or WebP.");
      setSrc("");
    };
    im.src = src;
  }, [src]);

  function loadFile(file?: File | null) {
    if (!file) return;
    setErr("");
    if (!/^image\/(jpeg|png|webp|gif)$/i.test(file.type)) {
      setErr("Choose a JPG, PNG, WebP, or GIF image.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setErr("Image must be under 8 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSrc(String(reader.result || ""));
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setRotation(0);
      setFitMode("cover");
      setTab("upload");
    };
    reader.readAsDataURL(file);
  }

  function exportAvatar(): string {
    const im = imgRef.current;
    if (!im || !natural) return "";
    const outSize = 256;
    const canvas = document.createElement("canvas");
    canvas.width = outSize;
    canvas.height = outSize;
    const ctx = canvas.getContext("2d");
    if (!ctx) return "";
    ctx.fillStyle = bgFill;
    ctx.fillRect(0, 0, outSize, outSize);
    const ratio = outSize / STAGE;
    const swap = rotation % 180 !== 0;
    const rw = swap ? natural.h : natural.w;
    const rh = swap ? natural.w : natural.h;
    const baseScale =
      fitMode === "cover"
        ? Math.max(STAGE / rw, STAGE / rh)
        : Math.min(STAGE / rw, STAGE / rh);
    const drawScale = baseScale * zoom * ratio;
    ctx.translate(outSize / 2 + offset.x * ratio, outSize / 2 + offset.y * ratio);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(
      im,
      (-natural.w * drawScale) / 2,
      (-natural.h * drawScale) / 2,
      natural.w * drawScale,
      natural.h * drawScale,
    );
    let url = canvas.toDataURL("image/webp", 0.86);
    if (url.length > 105000 || !url.startsWith("data:image/webp")) {
      url = canvas.toDataURL("image/jpeg", 0.82);
    }
    if (url.length > 115000) {
      url = canvas.toDataURL("image/jpeg", 0.65);
    }
    return url;
  }

  function computeTransform(): React.CSSProperties {
    if (!natural) return {};
    const swap = rotation % 180 !== 0;
    const rw = swap ? natural.h : natural.w;
    const rh = swap ? natural.w : natural.h;
    const baseScale =
      fitMode === "cover"
        ? Math.max(STAGE / rw, STAGE / rh)
        : Math.min(STAGE / rw, STAGE / rh);
    const s = baseScale * zoom;
    return {
      position: "absolute",
      left: "50%",
      top: "50%",
      width: natural.w,
      height: natural.h,
      maxWidth: "none",
      maxHeight: "none",
      transform: `translate(-50%, -50%) translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg) scale(${s})`,
      transformOrigin: "center center",
      userSelect: "none",
      pointerEvents: "none",
    };
  }

  const savedCustomAvatars = Array.from(
    new Map(
      existing
        .filter(
          (p) =>
            typeof p.avatar === "string" &&
            (p.avatar.startsWith("data:image/") || p.avatar.startsWith("/demo-avatars/")),
        )
        .map((p) => [p.avatar, p]),
    ).values(),
  );

  function handleSave() {
    if (tab === "upload" && src && natural) {
      const out = exportAvatar();
      if (!out) {
        setErr("Failed to process image.");
        return;
      }
      onApply(out);
      onClose();
      return;
    }
    onApply(selected);
    onClose();
  }

  return (
    <div className="admModalBackdrop" role="dialog" aria-modal="true" aria-label="Persona avatar editor">
      <div className="admModal">
        <div className="admModalHead">
          <div>
            <h3>Persona avatar</h3>
            <small>Upload & crop, pick an existing portrait, or use a monogram.</small>
          </div>
          <button type="button" className="admIconBtn" aria-label="Close avatar editor" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="admSegTabs">
          <button type="button" aria-pressed={tab === "upload"} onClick={() => setTab("upload")}>
            <Upload size={14} /> Upload & fit
          </button>
          <button type="button" aria-pressed={tab === "presets"} onClick={() => setTab("presets")}>
            <ImageIcon size={14} /> Existing photos
          </button>
          <button type="button" aria-pressed={tab === "monogram"} onClick={() => setTab("monogram")}>
            <Palette size={14} /> Monograms
          </button>
        </div>

        <div className="admModalBody">
          {tab === "upload" && (
            <div className="admCropLayout">
              <div>
                {!src ? (
                  <div
                    className={"admDropZone " + (fileOver ? "over" : "")}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setFileOver(true);
                    }}
                    onDragLeave={() => setFileOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setFileOver(false);
                      loadFile(e.dataTransfer.files?.[0]);
                    }}
                    onClick={() => fileRef.current?.click()}
                  >
                    <Upload size={26} />
                    <b>Drop a photo here or click to browse</b>
                    <small>JPG, PNG, or WebP · Max 8 MB · Auto-compressed to 256×256</small>
                  </div>
                ) : (
                  <>
                    <div
                      className="admCropStage"
                      style={{ width: STAGE, height: STAGE, background: bgFill }}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDrag({ x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y });
                      }}
                      onPointerMove={(e) => {
                        if (!drag) return;
                        setOffset({
                          x: drag.ox + (e.clientX - drag.x),
                          y: drag.oy + (e.clientY - drag.y),
                        });
                      }}
                      onPointerUp={() => setDrag(null)}
                      onWheel={(e) => {
                        e.preventDefault();
                        setZoom((z) => Math.max(0.5, Math.min(3.5, +(z - e.deltaY * 0.001).toFixed(2))));
                      }}
                    >
                      <img src={src} alt="Crop preview" draggable={false} style={computeTransform()} />
                      <div className="admCropMask" />
                    </div>
                    <div className="admCropControls">
                      <button
                        type="button"
                        className="admIconBtn"
                        title="Zoom out"
                        onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
                      >
                        <ZoomOut size={15} />
                      </button>
                      <input
                        type="range"
                        aria-label="Zoom"
                        min={0.5}
                        max={3.5}
                        step={0.05}
                        value={zoom}
                        onChange={(e) => setZoom(Number(e.target.value))}
                      />
                      <button
                        type="button"
                        className="admIconBtn"
                        title="Zoom in"
                        onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.15).toFixed(2)))}
                      >
                        <ZoomIn size={15} />
                      </button>
                    </div>
                    <div className="admCropToolbar">
                      <button
                        type="button"
                        className="admChipBtn"
                        aria-pressed={fitMode === "cover"}
                        onClick={() => {
                          setFitMode("cover");
                          setZoom(1);
                          setOffset({ x: 0, y: 0 });
                        }}
                      >
                        <Maximize2 size={13} /> Fill
                      </button>
                      <button
                        type="button"
                        className="admChipBtn"
                        aria-pressed={fitMode === "contain"}
                        onClick={() => {
                          setFitMode("contain");
                          setZoom(1);
                          setOffset({ x: 0, y: 0 });
                        }}
                      >
                        <Minimize2 size={13} /> Fit
                      </button>
                      <button
                        type="button"
                        className="admChipBtn"
                        onClick={() => setRotation((r) => (r + 90) % 360)}
                      >
                        <RotateCw size={13} /> 90°
                      </button>
                      <button
                        type="button"
                        className="admChipBtn"
                        onClick={() => {
                          setZoom(1);
                          setOffset({ x: 0, y: 0 });
                          setRotation(0);
                        }}
                      >
                        <RefreshCw size={13} /> Reset
                      </button>
                      <button
                        type="button"
                        className="admChipBtn"
                        onClick={() => fileRef.current?.click()}
                      >
                        Replace
                      </button>
                    </div>
                    {fitMode === "contain" && (
                      <div className="admBgRow">
                        <small>Backdrop:</small>
                        {["#122432", "#f1f5f9", "#0f766e", "#312e81", "#111827"].map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={"admSwatch " + (bgFill === c ? "active" : "")}
                            style={{ background: c }}
                            aria-label={"Backdrop " + c}
                            onClick={() => setBgFill(c)}
                          />
                        ))}
                      </div>
                    )}
                  </>
                )}
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  hidden
                  onChange={(e) => loadFile(e.target.files?.[0])}
                />
              </div>
              <div className="admPreviewCol">
                <small>Live preview</small>
                <div className="admPreviewRow">
                  <div className="admPreviewItem">
                    <div
                      className="admPreviewBox circle"
                      style={{ width: 72, height: 72, background: bgFill }}
                    >
                      {src && natural ? (
                        <img
                          src={src}
                          alt=""
                          style={{
                            ...computeTransform(),
                            transform: `translate(-50%, -50%) translate(${(offset.x * 72) / STAGE}px, ${(offset.y * 72) / STAGE}px) rotate(${rotation}deg) scale(${
                              (fitMode === "cover"
                                ? Math.max(STAGE / (rotation % 180 ? natural.h : natural.w), STAGE / (rotation % 180 ? natural.w : natural.h))
                                : Math.min(STAGE / (rotation % 180 ? natural.h : natural.w), STAGE / (rotation % 180 ? natural.w : natural.h))) *
                              zoom *
                              (72 / STAGE)
                            })`,
                          }}
                        />
                      ) : (
                        <Face p={{ name, avatar: selected }} size={72} />
                      )}
                    </div>
                    <span>Interview</span>
                  </div>
                  <div className="admPreviewItem">
                    <div
                      className="admPreviewBox rounded"
                      style={{ width: 58, height: 58, background: bgFill }}
                    >
                      {src && natural ? (
                        <img
                          src={src}
                          alt=""
                          style={{
                            ...computeTransform(),
                            transform: `translate(-50%, -50%) translate(${(offset.x * 58) / STAGE}px, ${(offset.y * 58) / STAGE}px) rotate(${rotation}deg) scale(${
                              (fitMode === "cover"
                                ? Math.max(STAGE / (rotation % 180 ? natural.h : natural.w), STAGE / (rotation % 180 ? natural.w : natural.h))
                                : Math.min(STAGE / (rotation % 180 ? natural.h : natural.w), STAGE / (rotation % 180 ? natural.w : natural.h))) *
                              zoom *
                              (58 / STAGE)
                            })`,
                          }}
                        />
                      ) : (
                        <Face p={{ name, avatar: selected }} size={58} rounded />
                      )}
                    </div>
                    <span>Card</span>
                  </div>
                </div>
                {src && (
                  <small className="admHint">Drag photo to reposition · Scroll to zoom</small>
                )}
              </div>
            </div>
          )}

          {tab === "presets" && (
            <div className="admPresetSection">
              <small>Studio portraits</small>
              <div className="admPresetGrid">
                {Object.keys(PORTRAIT_POS).map((id, idx) => {
                  const key = "preset:" + id;
                  const active = selected === key;
                  return (
                    <button
                      key={id}
                      type="button"
                      className={"admPresetCard " + (active ? "active" : "")}
                      onClick={() => {
                        setSelected(key);
                        setSrc("");
                      }}
                    >
                      <Face p={{ id, name, avatar: key }} size={64} rounded />
                      <span>Portrait {idx + 1}</span>
                    </button>
                  );
                })}
              </div>
              {savedCustomAvatars.length > 0 && (
                <>
                  <small style={{ marginTop: 14 }}>Previously uploaded in workspace</small>
                  <div className="admPresetGrid">
                    {savedCustomAvatars.map((p) => {
                      const active = selected === p.avatar;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          className={"admPresetCard " + (active ? "active" : "")}
                          onClick={() => {
                            setSelected(p.avatar);
                            setSrc("");
                          }}
                        >
                          <Face p={p} size={64} rounded />
                          <span>{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {tab === "monogram" && (
            <div className="admPresetSection">
              <small>Color monogram for “{initials(name)}”</small>
              <div className="admPresetGrid mono">
                {Object.entries(AVATAR_GRADIENTS).map(([key, grad]) => {
                  const preset = "preset:" + key;
                  const active = selected === preset;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={"admPresetCard " + (active ? "active" : "")}
                      onClick={() => {
                        setSelected(preset);
                        setSrc("");
                      }}
                    >
                      <div
                        className="face"
                        style={{
                          width: 64,
                          height: 64,
                          borderRadius: 14,
                          background: grad,
                          fontSize: 22,
                        }}
                      >
                        {initials(name)}
                      </div>
                      <span>{key.replace("grad-", "")}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {err && (
            <p className="admErr" role="alert">
              {err}
            </p>
          )}
        </div>

        <div className="admModalFoot">
          <button
            type="button"
            className="admGhostBtn"
            onClick={() => {
              onApply("");
              onClose();
            }}
          >
            <Trash2 size={14} /> Use default
          </button>
          <div className="row" style={{ gap: 8 }}>
            <button type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              disabled={tab === "upload" && !!src && !natural}
              onClick={handleSave}
            >
              <Check size={15} /> Apply avatar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
