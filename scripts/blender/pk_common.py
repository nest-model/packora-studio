"""
Общие инструменты PACKORA для процедурного моделирования упаковки в Blender (bpy).

Единицы: геометрия задаётся в миллиметрах и переводится в метры (MM = 0.001),
поэтому GLB экспортируется в метрах согласно glTF 2.0.
"""
import json
import math
import os

import bmesh
import bpy
import numpy as np

MM = 0.001
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TEX = os.path.join(ROOT, "textures")
PATHS = {
    "blend": os.path.join(ROOT, "blender"),
    "models": os.path.join(ROOT, "models"),
    "renders": os.path.join(ROOT, "renders"),
    "templates": os.path.join(ROOT, "templates"),
}
for p in PATHS.values():
    os.makedirs(p, exist_ok=True)


# ----------------------------------------------------------------------------
# Сцена
# ----------------------------------------------------------------------------
def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    sc.unit_settings.scale_length = 1.0
    sc.unit_settings.length_unit = "MILLIMETERS"
    return sc


def link(obj, parent=None, collection=None):
    (collection or bpy.context.scene.collection).objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def empty(name, loc=(0, 0, 0), parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.02
    e.location = loc
    return link(e, parent)


# ----------------------------------------------------------------------------
# 2D-профили со скруглениями
# ----------------------------------------------------------------------------
def fillet_polyline(points, radii, seg=8):
    """Полилиния с дуговыми скруглениями углов.

    points: [(x, y)], radii: радиус для каждой точки (крайние игнорируются).
    Возвращает плотный список точек.
    """
    pts = [np.array(p, float) for p in points]
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = pts[i - 1], pts[i], pts[i + 1]
        r = radii[i] if i < len(radii) else 0
        d1 = p0 - p1
        d2 = p2 - p1
        l1, l2 = np.linalg.norm(d1), np.linalg.norm(d2)
        if r <= 0 or l1 < 1e-9 or l2 < 1e-9:
            out.append(p1)
            continue
        d1 /= l1
        d2 /= l2
        ang = math.acos(max(-1.0, min(1.0, float(np.dot(d1, d2)))))
        if ang < 1e-3 or abs(ang - math.pi) < 1e-3:
            out.append(p1)
            continue
        t = r / math.tan(ang / 2)
        t = min(t, l1 * 0.49, l2 * 0.49)
        r_eff = t * math.tan(ang / 2)
        a = p1 + d1 * t
        b = p1 + d2 * t
        bis = d1 + d2
        bis /= np.linalg.norm(bis)
        c = p1 + bis * (r_eff / math.sin(ang / 2))
        a0 = math.atan2(a[1] - c[1], a[0] - c[0])
        a1 = math.atan2(b[1] - c[1], b[0] - c[0])
        da = (a1 - a0 + math.pi) % (2 * math.pi) - math.pi
        for k in range(seg + 1):
            tt = a0 + da * k / seg
            out.append(c + r_eff * np.array([math.cos(tt), math.sin(tt)]))
    out.append(pts[-1])
    return np.array(out)


def resample(poly, step):
    """Равномерная передискретизация полилинии по длине дуги, сохраняя изломы-плотность."""
    poly = np.asarray(poly, float)
    seg = np.linalg.norm(np.diff(poly, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(math.ceil(s[-1] / step)) + 1)
    ss = np.linspace(0, s[-1], n)
    # объединяем исходные узлы (для сохранения формы скруглений) и равномерную сетку
    ss = np.unique(np.concatenate([ss, s]))
    keep = [0]
    for i in range(1, len(ss)):
        if ss[i] - ss[keep[-1]] > step * 0.25:
            keep.append(i)
    ss = ss[keep]
    x = np.interp(ss, s, poly[:, 0])
    y = np.interp(ss, s, poly[:, 1])
    return np.stack([x, y], 1), ss


def arc_length(poly):
    poly = np.asarray(poly, float)
    return np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))])


# ----------------------------------------------------------------------------
# Меши
# ----------------------------------------------------------------------------
def grid_mesh(name, P, UV=None, closed_u=False, flip=False, smooth=True, parent=None, uv_name="UVMap"):
    """Сетка из массива точек P[nv, nu, 3] (мм). Столбцы u, строки v.

    closed_u: склеить первый и последний столбцы (UV остаётся разрывным).
    flip: инвертировать ориентацию граней (направление нормалей).
    """
    P = np.asarray(P, float) * MM
    nv, nu, _ = P.shape
    verts = P.reshape(-1, 3)
    idx = np.arange(nv * nu).reshape(nv, nu)
    a = idx[:-1, :-1].ravel()
    b = idx[:-1, 1:].ravel()
    c = idx[1:, 1:].ravel()
    d = idx[1:, :-1].ravel()
    faces = np.stack([a, b, c, d], 1)
    if flip:
        faces = faces[:, ::-1]
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(verts))
    me.vertices.foreach_set("co", verts.ravel())
    nf = len(faces)
    me.loops.add(nf * 4)
    me.loops.foreach_set("vertex_index", faces.ravel())
    me.polygons.add(nf)
    me.polygons.foreach_set("loop_start", np.arange(0, nf * 4, 4))
    me.polygons.foreach_set("loop_total", np.full(nf, 4))
    if UV is not None:
        UV = np.asarray(UV, float).reshape(-1, 2)
        uvl = me.uv_layers.new(name=uv_name)
        uvl.data.foreach_set("uv", UV[faces.ravel()].ravel())
    me.update(calc_edges=True)
    me.validate()
    me.polygons.foreach_set("use_smooth", np.full(nf, smooth))
    obj = bpy.data.objects.new(name, me)
    link(obj, parent)
    if closed_u:
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.verts.ensure_lookup_table()
        col = [bm.verts[i] for i in np.concatenate([idx[:, 0], idx[:, -1]])]
        bmesh.ops.remove_doubles(bm, verts=col, dist=1e-7)
        bm.to_mesh(me)
        bm.free()
    return obj


def cap_axis(obj, max_r_mm=2.0):
    """Закрыть отверстие у оси n-угольником (вместо вырожденных граней в точке)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    lim = max_r_mm * MM
    edges = [e for e in bm.edges if e.is_boundary and all((v.co.x ** 2 + v.co.y ** 2) ** 0.5 < lim for v in e.verts)]
    if edges:
        bmesh.ops.holes_fill(bm, edges=edges, sides=0)
    bm.to_mesh(obj.data)
    bm.free()
    for p in obj.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return obj


def lathe(profile_rz, n_theta, theta0=0.0, theta1=2 * math.pi, closed=True):
    """Тело вращения: profile_rz [(r, z)] → P[nv, nu, 3]; ось Z, θ отсчитывается от +X."""
    prof = np.asarray(profile_rz, float)
    th = np.linspace(theta0, theta1, n_theta + 1)
    r = prof[:, 0][:, None]
    z = prof[:, 1][:, None]
    X = r * np.cos(th)[None, :]
    Y = r * np.sin(th)[None, :]
    Z = np.repeat(z, len(th), 1)
    return np.stack([X, Y, Z], -1), th


def box_mesh(name, verts, faces, uvs=None, parent=None, smooth=False):
    """Произвольный полигональный меш (мм). uvs — список UV на каждый угол грани."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(np.asarray(v) * MM) for v in verts], [], faces)
    if uvs is not None:
        uvl = me.uv_layers.new(name="UVMap")
        k = 0
        for poly in me.polygons:
            for li in poly.loop_indices:
                uvl.data[li].uv = uvs[k]
                k += 1
    me.update()
    me.polygons.foreach_set("use_smooth", np.full(len(me.polygons), smooth))
    obj = bpy.data.objects.new(name, me)
    return link(obj, parent)


def set_material(obj, mat):
    obj.data.materials.clear()
    obj.data.materials.append(mat)


def apply_modifiers(obj):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev)
    old = obj.data
    obj.modifiers.clear()
    obj.data = me
    bpy.data.meshes.remove(old)


def stats(objs):
    v = f = 0
    for o in objs:
        if o.type == "MESH":
            v += len(o.data.vertices)
            f += len(o.data.polygons)
    return v, f


# ----------------------------------------------------------------------------
# Материалы
# ----------------------------------------------------------------------------
def _nodes(mat):
    try:
        mat.use_nodes = True
    except Exception:
        pass
    return mat.node_tree.nodes, mat.node_tree.links


def load_image(path, colorspace="sRGB"):
    name = os.path.basename(path)
    img = bpy.data.images.get(name)
    if img is None:
        img = bpy.data.images.load(path)
    img.colorspace_settings.name = colorspace
    return img


def tex_node(nodes, links, path, colorspace, scale=(1, 1), loc=(-600, 0), uv_map=None):
    t = nodes.new("ShaderNodeTexImage")
    t.image = load_image(path, colorspace)
    t.location = loc
    if scale != (1, 1) or uv_map:
        m = nodes.new("ShaderNodeMapping")
        m.location = (loc[0] - 200, loc[1])
        m.inputs["Scale"].default_value = (scale[0], scale[1], 1)
        uv = nodes.new("ShaderNodeUVMap") if uv_map else nodes.new("ShaderNodeTexCoord")
        uv.location = (loc[0] - 400, loc[1])
        if uv_map:
            uv.uv_map = uv_map
            links.new(uv.outputs["UV"], m.inputs["Vector"])
        else:
            links.new(uv.outputs["UV"], m.inputs["Vector"])
        links.new(m.outputs["Vector"], t.inputs["Vector"])
    return t


def principled(name, color=(0.9, 0.9, 0.9, 1), roughness=0.5, metallic=0.0,
               normal=None, normal_strength=0.5, normal_scale=(1, 1),
               base_tex=None, base_scale=(1, 1), rough_tex=None, coat=0.0,
               transmission=0.0, ior=1.45, alpha=1.0, specular=0.5):
    """PBR-материал, совместимый с экспортом glTF (Principled + Image Texture + Normal Map)."""
    mat = bpy.data.materials.new(name)
    nodes, links = _nodes(mat)
    bsdf = nodes.get("Principled BSDF") or nodes.new("ShaderNodeBsdfPrincipled")
    out = nodes.get("Material Output") or nodes.new("ShaderNodeOutputMaterial")
    if not bsdf.outputs["BSDF"].links:
        links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Base Color"].default_value = color
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    try:
        bsdf.inputs["Specular IOR Level"].default_value = specular
    except KeyError:
        pass
    bsdf.inputs["IOR"].default_value = ior
    if coat:
        bsdf.inputs["Coat Weight"].default_value = coat
        bsdf.inputs["Coat Roughness"].default_value = 0.08
    if transmission:
        bsdf.inputs["Transmission Weight"].default_value = transmission
    if alpha < 1:
        bsdf.inputs["Alpha"].default_value = alpha
        try:
            mat.surface_render_method = "BLENDED"
        except Exception:
            pass
    if base_tex:
        t = tex_node(nodes, links, base_tex, "sRGB", base_scale, (-600, 300))
        links.new(t.outputs["Color"], bsdf.inputs["Base Color"])
    if rough_tex:
        t = tex_node(nodes, links, rough_tex, "Non-Color", normal_scale, (-600, 0))
        links.new(t.outputs["Color"], bsdf.inputs["Roughness"])
    if normal:
        t = tex_node(nodes, links, normal, "Non-Color", normal_scale, (-600, -300))
        nm = nodes.new("ShaderNodeNormalMap")
        nm.location = (-250, -300)
        nm.inputs["Strength"].default_value = normal_strength
        links.new(t.outputs["Color"], nm.inputs["Color"])
        links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    mat["pk_bsdf"] = bsdf.name
    return mat


def print_material(name, design_png=None, paper="white", finish="matte", repeat=(4, 4),
                   paper_color=(0.93, 0.93, 0.92, 1)):
    """Печатный материал для рендеров: бумага-основа + дизайн по UV поверх (альфа-смешивание).

    paper: white | kraft | color. finish: matte | gloss.
    """
    mat = bpy.data.materials.new(name)
    nodes, links = _nodes(mat)
    bsdf = nodes.get("Principled BSDF") or nodes.new("ShaderNodeBsdfPrincipled")
    out = nodes.get("Material Output") or nodes.new("ShaderNodeOutputMaterial")
    if not bsdf.outputs["BSDF"].links:
        links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    if paper == "kraft":
        base = tex_node(nodes, links, os.path.join(TEX, "kraft_color.png"), "sRGB", repeat, (-900, 400))
        base_out = base.outputs["Color"]
        nrm_path = os.path.join(TEX, "kraft_normal.png")
        rough = 0.88
    else:
        rgb = nodes.new("ShaderNodeRGB")
        rgb.location = (-900, 400)
        rgb.outputs[0].default_value = paper_color
        base_out = rgb.outputs[0]
        nrm_path = os.path.join(TEX, "paper_normal.png")
        rough = 0.72
    col_out = base_out
    if design_png:
        d = nodes.new("ShaderNodeTexImage")
        d.location = (-900, 100)
        d.image = load_image(design_png, "sRGB")
        d.interpolation = "Cubic"
        d.extension = "CLIP"
        mix = nodes.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY" if paper == "kraft" else "MIX"
        mix.location = (-500, 300)
        links.new(d.outputs["Alpha"], mix.inputs["Factor"])
        links.new(base_out, mix.inputs[6])
        links.new(d.outputs["Color"], mix.inputs[7])
        col_out = mix.outputs[2]
    links.new(col_out, bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = rough if finish == "matte" else 0.22
    if finish == "gloss":
        bsdf.inputs["Coat Weight"].default_value = 0.6
        bsdf.inputs["Coat Roughness"].default_value = 0.12
    t = tex_node(nodes, links, nrm_path, "Non-Color", repeat, (-900, -300))
    nm = nodes.new("ShaderNodeNormalMap")
    nm.location = (-300, -300)
    nm.inputs["Strength"].default_value = 0.35 if paper != "kraft" else 0.5
    links.new(t.outputs["Color"], nm.inputs["Color"])
    links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    return mat


# ----------------------------------------------------------------------------
# Студия и рендер
# ----------------------------------------------------------------------------
def setup_cycles(samples=192, res=(1600, 1600), gpu=True):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    used = "CPU"
    if gpu:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        for backend in ("OPTIX", "CUDA"):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type == backend]
                if devs:
                    for d in prefs.devices:
                        d.use = d.type == backend
                    sc.cycles.device = "GPU"
                    used = backend
                    break
            except Exception:
                continue
    sc.cycles.samples = samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = "OPTIX" if used == "OPTIX" else "OPENIMAGEDENOISE"
    except Exception:
        pass
    sc.cycles.max_bounces = 10
    sc.cycles.transparent_max_bounces = 16
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = "PNG"
    sc.render.film_transparent = False
    try:
        sc.view_settings.view_transform = "AgX"
        sc.view_settings.look = "AgX - Medium High Contrast"
        # студийный свет даёт запас по яркости; без компенсации AgX высветляет тёмные
        # печатные цвета (белая бумага при этом всё равно остаётся белой)
        sc.view_settings.exposure = -1.0
    except Exception:
        try:
            sc.view_settings.look = "None"
        except Exception:
            pass
    print("RENDER DEVICE:", used)
    return used


def studio(backdrop_color=(0.62, 0.62, 0.61, 1), size=1.2, key=1.0, warm=False, dark=False):
    """Циклорама + мягкий ключевой, заполняющий и контровой свет (схема предметной съёмки)."""
    col = bpy.data.collections.new("Studio")
    bpy.context.scene.collection.children.link(col)
    # Циклорама: плоский пол, плавно переходящий в стену
    prof = fillet_polyline([(-size, 0), (size * 0.55, 0), (size * 0.55, size)], [0, size * 0.35, 0], seg=24)
    prof, _ = resample(prof, 0.02)
    xs = np.linspace(-size * 1.5, size * 1.5, 3)
    P = np.zeros((len(prof), len(xs), 3))
    for i, (y, z) in enumerate(prof):
        P[i, :, 0] = xs
        P[i, :, 1] = y
        P[i, :, 2] = z
    bd = grid_mesh("Backdrop", P / MM, flip=True)
    bpy.context.scene.collection.objects.unlink(bd)
    col.objects.link(bd)
    if dark:
        backdrop_color = (0.035, 0.035, 0.038, 1)
    m = principled("M_Backdrop", backdrop_color, roughness=0.9)
    set_material(bd, m)

    def area(name, loc, size_xy, energy, color=(1, 1, 1)):
        ld = bpy.data.lights.new(name, "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = size_xy
        ld.energy = energy
        ld.color = color
        o = bpy.data.objects.new(name, ld)
        o.location = loc
        col.objects.link(o)
        direction = -np.array(loc) + np.array([0, 0, 0.06])
        o.rotation_mode = "QUATERNION"
        from mathutils import Vector
        o.rotation_quaternion = Vector(direction).to_track_quat("-Z", "Y")
        return o

    kc = (1.0, 0.93, 0.84) if warm else (1, 0.98, 0.96)
    area("Key", (-0.55, -0.5, 0.55), (0.6, 0.6), 16 * key, kc)
    area("Fill", (0.7, -0.45, 0.25), (0.8, 0.8), 6 * key, (0.95, 0.97, 1.0))
    area("Rim", (0.25, 0.55, 0.6), (0.4, 0.6), 12 * key)
    area("Top", (0, 0, 0.9), (0.6, 0.6), 4 * key)
    w = bpy.data.worlds.new("World")
    bpy.context.scene.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    bg = w.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.6, 0.6, 0.62, 1) if not dark else (0.02, 0.02, 0.022, 1)
    bg.inputs["Strength"].default_value = 0.35 if not dark else 0.15
    return col


def camera(name="Cam", target=(0, 0, 0.06), dist=0.42, yaw_deg=-30, pitch_deg=14, lens=85):
    from mathutils import Vector
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.clip_start = 0.01
    cam = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(cam)
    place_camera(cam, target, dist, yaw_deg, pitch_deg)
    bpy.context.scene.camera = cam
    return cam


def place_camera(cam, target, dist, yaw_deg, pitch_deg):
    """yaw 0 = спереди (со стороны -Y), положительный yaw — поворот камеры вправо (к +X)."""
    from mathutils import Vector
    yaw, pitch = math.radians(yaw_deg), math.radians(pitch_deg)
    t = Vector(target)
    pos = t + Vector((math.sin(yaw) * math.cos(pitch), -math.cos(yaw) * math.cos(pitch), math.sin(pitch))) * dist
    cam.location = pos
    cam.rotation_mode = "QUATERNION"
    cam.rotation_quaternion = (t - pos).to_track_quat("-Z", "Y")


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("RENDERED", path)


# ----------------------------------------------------------------------------
# Экспорт
# ----------------------------------------------------------------------------
def export_glb(path, objects, images="JPEG"):
    """Экспорт выбранных объектов в GLB (Y-up, метры).

    images: JPEG/WEBP — с текстурами; NONE — без изображений (веб-версия, материалы
    подставляются из общей библиотеки сайта).
    """
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    kw = dict(filepath=path, export_format="GLB", use_selection=True, export_yup=True,
              export_apply=True, export_texcoords=True, export_normals=True,
              export_materials="EXPORT", export_extras=True, export_cameras=False,
              export_lights=False, export_animations=False)
    try:
        bpy.ops.export_scene.gltf(**kw, export_image_format=images, export_jpeg_quality=88)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)
    print("EXPORTED", path, os.path.getsize(path) // 1024, "KB")


def save_blend(path):
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)
    print("SAVED", path)


def write_json(path, data):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print("WROTE", path)
