"""
Студийный рендер модели PACKORA (Cycles, GPU OptiX → CUDA → CPU).

Запуск:
  blender -b --factory-startup -P scripts/blender/render_model.py -- <model_id> <variant> [views] [samples] [res]

variant: white | kraft | brand | uvtest | gloss | dark
views:   front,back,threequarter,closeup,open,top,bottom (через запятую)
Дизайн для вариантов brand/uvtest берётся из templates/<model_id>/<surface>_<variant>.png
"""
import json
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(__file__))
import pk_common as pk  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
MODEL = argv[0] if argv else "cup_350"
VARIANT = argv[1] if len(argv) > 1 else "white"
VIEWS = (argv[2] if len(argv) > 2 else "threequarter").split(",")
SAMPLES = int(argv[3]) if len(argv) > 3 else 160
RES = int(argv[4]) if len(argv) > 4 else 1400

meta = json.load(open(os.path.join(pk.PATHS["models"], f"{MODEL}.json"), encoding="utf-8"))
bpy.ops.wm.open_mainfile(filepath=os.path.join(pk.PATHS["blend"], f"{MODEL}.blend"))
sc = bpy.context.scene
dark = VARIANT == "dark"
pk.studio(dark=dark, warm=VARIANT == "kraft")
pk.setup_cycles(SAMPLES, (RES, RES))

# --- материалы под вариант ----------------------------------------------------
surfaces = {s["material"]: s for s in meta["surfaces"]}
for mat_name, surf in surfaces.items():
    mat = bpy.data.materials.get(mat_name)
    if mat is None:
        continue
    design = None
    variant_file = {"brand": "brand", "uvtest": "uvtest", "dark": "brand", "gloss": "brand"}.get(VARIANT)
    if variant_file:
        p = os.path.join(pk.PATHS["templates"], MODEL, f"{surf['id']}_{variant_file}.png")
        if os.path.exists(p):
            design = p
    paper = "kraft" if VARIANT == "kraft" or (surf.get("defaultPaper") == "kraft" and VARIANT not in ("uvtest",)) else "white"
    if VARIANT == "brand" and surf.get("brandPaper"):
        paper = surf["brandPaper"]
    finish = "gloss" if VARIANT == "gloss" else "matte"
    rep = (surf["canvas"]["width"] / surf.get("tileMM", 70), surf["canvas"]["height"] / surf.get("tileMM", 70))
    newm = pk.print_material(mat_name + "_R", design, paper, finish, rep)
    for o in bpy.data.objects:
        if o.type == "MESH":
            for slot in o.material_slots:
                if slot.material == mat:
                    slot.material = newm

# Варианты крышки/деталей
if VARIANT in ("kraft",):
    for o in bpy.data.objects:
        if o.name.startswith("Lid") and o.type == "MESH":
            pass
parts = meta.get("parts", {})
show_sleeve = VARIANT in ("kraft", "brand", "dark") and "sleeve" in parts
if "sleeve" in parts:
    node = bpy.data.objects.get(parts["sleeve"]["node"])
    for o in [node] + list(node.children_recursive):
        o.hide_render = not show_sleeve

# --- ракурсы -------------------------------------------------------------------
cam_meta = meta.get("camera", {})
tgt = cam_meta.get("target", [0, 0.06, 0])
target = (tgt[0], -tgt[2], tgt[1])  # glTF (Y-up) → Blender (Z-up)
dist = cam_meta.get("distance", 0.4) * 1.15
cam = pk.camera(target=target, dist=dist)
views = {
    "front": (0, 8), "back": (180, 8), "threequarter": (-32, 16), "right": (90, 8), "left": (-90, 8),
    "top": (-20, 58), "closeup": (-18, 6), "open": (-28, 26), "bottom": (-25, -35),
}
out_dir = os.path.join(pk.PATHS["renders"], MODEL)
os.makedirs(out_dir, exist_ok=True)


LID_HOME = {}


def set_open(state):
    # съёмные детали (крышка стакана): поднимаем и наклоняем
    for pid, p in (meta.get("parts") or {}).items():
        off = p.get("removeOffset")
        o = bpy.data.objects.get(p.get("node", ""))
        if not off or o is None:
            continue
        if pid not in LID_HOME:
            LID_HOME[pid] = (tuple(o.location), tuple(o.rotation_euler))
        loc, rot = LID_HOME[pid]
        if state:
            # glTF (x, y, z) -> Blender (x, -z, y)
            o.location = (loc[0] + off[0], loc[1] - off[2] - 0.035, loc[2] + off[1] * 0.55)
            o.rotation_euler = (rot[0] + math.radians(p.get("removeTilt", 0)) * -1.4, rot[1], rot[2])
        else:
            o.location, o.rotation_euler = loc, rot
    anim = meta.get("open")
    if not anim:
        return
    for j in anim.get("joints", []):
        o = bpy.data.objects.get(j["node"])
        if o is None:
            continue
        ang = math.radians(j["openAngle"] if state else j.get("closedAngle", 0))
        axis = j["axisBlender"]
        o.rotation_mode = "XYZ"
        rot = [0, 0, 0]
        rot["xyz".index(axis)] = ang
        o.rotation_euler = rot


# Студия (циклорама и свет) вращается вместе с камерой: свет и фон одинаковы на всех ракурсах
_pivot = bpy.data.objects.new("StudioPivot", None)
bpy.context.scene.collection.objects.link(_pivot)
_studio = bpy.data.collections.get("Studio")
if _studio:
    for _o in list(_studio.objects):
        if _o.parent is None:
            _o.parent = _pivot

for v in VIEWS:
    yaw, pitch = views[v]
    _pivot.rotation_euler = (0, 0, math.radians(yaw))
    d = dist * (0.55 if v == "closeup" else 1.3 if v == "open" else 1.0)
    t = target
    if v == "closeup":
        t = (target[0], target[1], target[2] * 1.35)
    elif v == "open" and meta.get("parts"):
        t = (target[0], target[1], target[2] * 1.45)
    pk.place_camera(cam, t, d, yaw, pitch)
    set_open(v == "open")
    bd = bpy.data.objects.get("Backdrop")
    if bd:
        bd.hide_render = v == "bottom"
    lid = bpy.data.objects.get(parts.get("lid", {}).get("node", "")) if parts.get("lid") else None
    if lid is not None:
        lid.hide_render = False
        for ch in lid.children_recursive:
            ch.hide_render = False
    pk.render(os.path.join(out_dir, f"{VARIANT}_{v}.png"))
