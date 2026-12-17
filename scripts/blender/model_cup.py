"""
PACKORA — бумажный стаканчик 350 мл (12 oz) с крышкой и съёмным гофро-держателем.

Ориентировочные размеры: верх Ø90 мм (по ободку), низ Ø59 мм, высота 110 мм.
Печатная зона развёрнута в кольцевой сектор (точная развёртка усечённого конуса),
поэтому дизайн на 2D-холсте ложится на 3D без искажений.

Запуск:
  blender -b --factory-startup -P scripts/blender/model_cup.py
Результат:
  blender/cup_350.blend, models/cup_350.glb, models/cup_350.web.glb, models/cup_350.json
"""
import math
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(__file__))
import pk_common as pk  # noqa: E402

ID = "cup_350"

# --- Параметры (мм) -------------------------------------------------------------
T = 0.35            # толщина бумаги (картон 280 г/м² + ПЭ)
H = 110.0           # полная высота стакана (до верха ободка)
RC = 1.45           # радиус завальцованного ободка
CZ = H - RC         # высота центра ободка
R_BOT = 29.5        # наружный радиус стенки у дна (Ø59)
R_TOP = 42.85       # наружный радиус стенки под ободком → Ø ободка ≈ 90.8
FOLD = 0.45         # радиус загиба бумаги у дна
SKIRT = 7.0         # высота юбки (углубления дна)
ZD = 7.6            # высота верхней поверхности донышка
OVERLAP = 6.0       # ширина нахлёста продольного шва, мм
N_THETA = 256

SLANT = math.hypot(CZ, R_TOP - R_BOT)
K = (R_TOP - R_BOT) / SLANT          # sin угла конуса = коэффициент развёртки
DELTA = OVERLAP / ((R_TOP + R_BOT) / 2)  # угловая ширина нахлёста на стакане
THETA_FRONT = -math.pi / 2           # лицевая сторона смотрит на -Y (вид спереди)
THETA0 = THETA_FRONT - math.pi - DELTA


def rcone(z):
    return R_BOT + (R_TOP - R_BOT) * z / CZ


def dist(z):
    """Расстояние вдоль образующей от вершины конуса (радиус в развёртке)."""
    return rcone(z) / K


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# --- Профиль печатной стороны: юбка → загиб → коническая стенка ----------------
def print_profile():
    pts = []
    for z in np.linspace(SKIRT, FOLD, 6):            # юбка, обращена к оси
        pts.append((rcone(z) - 2 * FOLD, z))
    c = (rcone(0) - FOLD, FOLD)
    for a in np.linspace(math.pi, 2 * math.pi, 12)[1:]:  # загиб у дна
        pts.append((c[0] + FOLD * math.cos(a), c[1] + FOLD * math.sin(a)))
    for z in np.linspace(FOLD, CZ, 28)[1:]:           # стенка
        pts.append((rcone(z), z))
    return np.array(pts)


def inside_profile():
    """Внутренняя сторона: донышко → скругление → стенка → ободок (наружу)."""
    rin = lambda z: rcone(z) - T  # noqa: E731
    pts = [(1.0, ZD)]
    for r in np.linspace(4, rin(ZD) - 1.2, 6):
        pts.append((r, ZD))
    fil = pk.fillet_polyline([(rin(ZD) - 1.2, ZD), (rin(ZD), ZD), (rin(ZD + 6), ZD + 6)], [0, 1.0, 0], seg=6)
    pts += [tuple(p) for p in fil[1:-1]]
    for z in np.linspace(ZD + 1.0, CZ, 26):
        pts.append((rin(z), z))
    cx = rin(CZ) + RC
    for a in np.linspace(math.pi, math.radians(-140), 34)[1:]:  # завальцовка наружу
        pts.append((cx + RC * math.cos(a), CZ + RC * math.sin(a)))
    return np.array(pts), cx


# --- Развёртка: сектор кольца ---------------------------------------------------
PROF_A = print_profile()
S_A = pk.arc_length(PROF_A)
RHO_TOP = dist(CZ)
RHO_A = RHO_TOP - (S_A[-1] - S_A)            # радиус развёртки для каждой строки профиля
CURL_LEN = math.radians(320) * RC
RHO_MIN, RHO_MAX = RHO_A[0], RHO_TOP + CURL_LEN
PHI_HI = math.pi * K
PHI_LO = -math.pi * K - DELTA * K            # слева — зона склейки (нахлёст)
BLEED = 2.0
MARGIN = 4.0


def sector_xy(rho, phi):
    return rho * np.sin(phi), -rho * np.cos(phi)


# Габариты холста с учётом вылетов
_phis = np.linspace(PHI_LO - BLEED / RHO_MIN, PHI_HI + BLEED / RHO_MIN, 200)
_xs, _ys = [], []
for rho in (RHO_MIN - BLEED, RHO_MAX + BLEED):
    x, y = sector_xy(rho, _phis)
    _xs += list(x)
    _ys += list(y)
MINX, MAXX = min(_xs) - MARGIN, max(_xs) + MARGIN
MINY, MAXY = min(_ys) - MARGIN, max(_ys) + MARGIN
CANVAS_W, CANVAS_H = MAXX - MINX, MAXY - MINY
CX, CY = -MINX, -MINY  # центр сектора (вершина конуса) в координатах холста


def canvas_xy(rho, phi):
    x, y = sector_xy(rho, phi)
    return x + CX, y + CY


def to_uv(x, y, w, h):
    return np.stack([x / w, 1.0 - y / h], -1)  # glTF-экспорт перевернёт V → верх холста = v 0


def build_cup(root):
    # Столбцы τ с уплотнением возле шва
    tau = np.linspace(DELTA, 2 * math.pi + DELTA, N_THETA + 1)
    eps = 0.45 / R_TOP
    extra = 2 * math.pi + np.linspace(-3 * eps, 3 * eps, 13)
    tau = np.unique(np.concatenate([tau, extra]))
    theta = THETA0 + tau
    phi = (tau - DELTA - math.pi) * K
    step = T * smoothstep(2 * math.pi - eps, 2 * math.pi + eps, tau)  # нахлёст шва

    r, z = PROF_A[:, 0], PROF_A[:, 1]
    # на юбке слой нахлёста лежит внутрь (к оси), на стенке — наружу
    sign = np.where(np.arange(len(r)) < 6, -1.0, 1.0)[:, None]
    R = r[:, None] + sign * step[None, :]
    P = np.stack([R * np.cos(theta)[None, :], R * np.sin(theta)[None, :], np.repeat(z[:, None], len(tau), 1)], -1)
    x, y = canvas_xy(RHO_A[:, None], phi[None, :])
    UV = to_uv(x, y, CANVAS_W, CANVAS_H)
    cup_print = pk.grid_mesh("Cup_Print", P, UV, flip=True, parent=root)

    # Торец нахлёста (видимая кромка шва)
    edge = np.stack([P[:, -1], P[:, 0]], 1)
    seam = pk.grid_mesh("Cup_SeamEdge", edge, flip=True, smooth=False, parent=root)

    # Внутренняя поверхность и ободок
    prof_b, cx = inside_profile()
    PB, th = pk.lathe(prof_b, N_THETA, THETA0, THETA0 + 2 * math.pi)
    inside = pk.grid_mesh("Cup_Inside", PB, closed_u=True, flip=False, parent=root)
    pk.cap_axis(inside, 1.5)

    # Нижняя сторона донышка (видна снизу в углублении)
    rs = rcone(SKIRT) - 2 * FOLD
    prof_c = [(1.0, ZD - 0.3)] + [(rr, ZD - 0.3) for rr in np.linspace(6, rs - 0.4, 5)] + \
             [(rs, ZD - 0.45), (rs, SKIRT)]
    PC, _ = pk.lathe(prof_c, N_THETA, THETA0, THETA0 + 2 * math.pi)
    bottom = pk.grid_mesh("Cup_Bottom", PC, closed_u=True, flip=True, parent=root)
    pk.cap_axis(bottom, 1.5)
    return cup_print, seam, inside, bottom, cx


def build_lid(cx_bead):
    """Крышка с питьевым отверстием. Профиль собственной разработки PACKORA (sip-lid)."""
    lid_root = pk.empty("Lid", (0, 0, CZ * pk.MM))
    c = CZ
    pts = [(47.0, c - 5.0), (46.7, c - 4.1), (46.25, c - 2.6), (45.5, c - 2.0), (46.25, c - 0.2),
           (46.05, c + 2.0), (44.0, c + 2.45), (42.3, c + 1.6), (41.5, c - 2.9), (40.3, c - 3.1),
           (39.6, c + 1.0), (38.9, c + 8.4), (38.0, c + 9.6), (32.4, c + 9.6), (31.4, c + 7.3), (1.0, c + 7.3)]
    radii = [0, 1.2, 0.9, 0.7, 1.1, 1.0, 1.0, 0.8, 0.6, 0.6, 0.9, 1.0, 0.7, 0.7, 0.9, 0]
    prof = pk.fillet_polyline(pts, radii, seg=7)
    prof, _ = pk.resample(prof, 1.6)
    n = 192
    P, th = pk.lathe(prof, n, THETA_FRONT - math.pi, THETA_FRONT + math.pi)
    # Платформа для питья: приподнятый сектор спереди
    dth = (th - THETA_FRONT + math.pi) % (2 * math.pi) - math.pi
    g = np.clip(1 - (np.abs(dth) - math.radians(18)) / math.radians(20), 0, 1)
    g = g * g * (3 - 2 * g)
    r, z = prof[:, 0], prof[:, 1]
    w_wall = np.clip((z - (c + 1.0)) / 7.4, 0, 1)
    w_center = np.where(r < 31.5, smoothstep(19, 31.4, r), 1.0)
    w = np.where(z > c + 0.5, w_wall * w_center, 0.0)
    w = np.where(r < 31.5, w_center, w)
    P[..., 2] += 2.8 * w[:, None] * g[None, :]
    P[..., 2] -= c  # локальные координаты относительно ободка
    lid = pk.grid_mesh("Lid_Shell", P, closed_u=True, flip=True, parent=lid_root)
    pk.cap_axis(lid, 1.5)
    sol = lid.modifiers.new("Thickness", "SOLIDIFY")
    sol.thickness = 0.45 * pk.MM
    sol.offset = -1
    sol.use_even_offset = True
    pk.apply_modifiers(lid)

    # Отверстие для питья (стадион 9×3.4 мм) и вентиляционное отверстие
    def stadium(name, cxy, length, width, angle):
        import bmesh
        bm = bmesh.new()
        seg = 16
        pts2 = []
        for i in range(seg + 1):
            a = -math.pi / 2 + math.pi * i / seg
            pts2.append((length / 2 - width / 2 + width / 2 * math.cos(a), width / 2 * math.sin(a)))
        for i in range(seg + 1):
            a = math.pi / 2 + math.pi * i / seg
            pts2.append((-length / 2 + width / 2 + width / 2 * math.cos(a), width / 2 * math.sin(a)))
        ca, sa = math.cos(angle), math.sin(angle)
        bot = [bm.verts.new(((cxy[0] + px * ca - py * sa) * pk.MM, (cxy[1] + px * sa + py * ca) * pk.MM, (CZ + 5) * pk.MM)) for px, py in pts2]
        f = bm.faces.new(bot)
        ext = bmesh.ops.extrude_face_region(bm, geom=[f])
        top = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, verts=top, vec=(0, 0, 12 * pk.MM))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        o = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(o)
        return o

    hole_r = 35.2
    hole = stadium("Cut_Sip", (hole_r * math.cos(THETA_FRONT), hole_r * math.sin(THETA_FRONT)), 8.6, 3.0, THETA_FRONT + math.pi / 2)
    vent = stadium("Cut_Vent", (35.2 * math.cos(-THETA_FRONT), 35.2 * math.sin(-THETA_FRONT)), 1.6, 1.6, 0)
    for cutter in (hole, vent):
        b = lid.modifiers.new("Hole", "BOOLEAN")
        b.operation = "DIFFERENCE"
        b.solver = "EXACT"
        b.object = cutter
        pk.apply_modifiers(lid)
        bpy.data.objects.remove(cutter, do_unlink=True)
    lid.name = "Lid_Shell"
    lid.data.name = "Lid_Shell"
    # сглаживание по углу: мягкие изгибы + чёткие кромки отверстия
    for poly in lid.data.polygons:
        poly.use_smooth = True
    try:
        lid.data.set_sharp_from_angle(angle=math.radians(50))
    except Exception:
        pass
    return lid_root, lid


def build_sleeve():
    """Съёмный гофрированный держатель (sleeve): печатный лайнер снаружи, гофра внутри."""
    z0, z1 = 30.0, 84.0
    root = pk.empty("Sleeve")
    gap, thick, flute_n, flute_a = 0.08, 1.7, 150, 0.55
    n = 600
    tau = np.linspace(0, 2 * math.pi, n + 1)
    theta = THETA_FRONT - math.pi + tau
    phi = (tau - math.pi) * K
    zs = np.linspace(z0, z1, 14)
    # нормаль к образующей конуса: смещение по радиусу компенсируем cos угла
    cosA = CZ / SLANT
    r_out = rcone(zs) + (gap + thick) / cosA
    z_out = zs - (gap + thick) * K
    rho = r_out / K
    P = np.stack([r_out[:, None] * np.cos(theta)[None, :], r_out[:, None] * np.sin(theta)[None, :],
                  np.repeat(z_out[:, None], len(tau), 1)], -1)
    x_raw, y_raw = sector_xy(rho[:, None], phi[None, :])
    s_rho0, s_rho1 = rho.min(), rho.max()
    s_phis = np.linspace(-math.pi * K - 0.03, math.pi * K + 0.03, 100)
    bx, by = [], []
    for rr in (s_rho0 - BLEED, s_rho1 + BLEED):
        xx, yy = sector_xy(rr, s_phis)
        bx += list(xx)
        by += list(yy)
    sminx, smaxx = min(bx) - MARGIN, max(bx) + MARGIN
    sminy, smaxy = min(by) - MARGIN, max(by) + MARGIN
    sw, sh = smaxx - sminx, smaxy - sminy
    UV = to_uv(x_raw - sminx, y_raw - sminy, sw, sh)
    outer = pk.grid_mesh("Sleeve_Print", P, UV, closed_u=True, flip=True, parent=root)
    # Внутренняя гофра
    flute = flute_a * (0.5 + 0.5 * np.cos(flute_n * tau))
    r_in = rcone(zs)[:, None] + gap / cosA + flute[None, :] * 0.9
    Pin = np.stack([r_in * np.cos(theta)[None, :], r_in * np.sin(theta)[None, :],
                    np.repeat((zs - gap * K)[:, None], len(tau), 1)], -1)
    inner = pk.grid_mesh("Sleeve_Inner", Pin, closed_u=True, flip=False, parent=root)
    # Торцы с видимой гофрой
    edges = []
    for name, zi, flip in (("Sleeve_EdgeTop", -1, True), ("Sleeve_EdgeBottom", 0, False)):
        Pe = np.stack([Pin[zi], P[zi]], 0)
        uv_e = np.stack([np.stack([tau / (2 * math.pi) * flute_n / 16, np.zeros_like(tau)], -1),
                         np.stack([tau / (2 * math.pi) * flute_n / 16, np.ones_like(tau)], -1)], 0)
        edges.append(pk.grid_mesh(name, Pe, uv_e, closed_u=True, flip=flip, smooth=False, parent=root))
    meta = {"rho0": float(s_rho0), "rho1": float(s_rho1), "minx": float(sminx), "miny": float(sminy),
            "w": float(sw), "h": float(sh), "z0": z0, "z1": z1}
    return root, outer, inner, edges, meta


# --- Пути развёртки для 2D-редактора (SVG, мм) ----------------------------------
def sector_path(rho0, rho1, phi0, phi1, ox=CX, oy=CY):
    def p(r, a):
        return (ox + r * math.sin(a), oy - r * math.cos(a))
    a = p(rho1, phi0); b = p(rho1, phi1); c = p(rho0, phi1); d = p(rho0, phi0)
    large = 1 if (phi1 - phi0) > math.pi else 0
    return (f"M{a[0]:.3f},{a[1]:.3f} A{rho1:.3f},{rho1:.3f} 0 {large} 1 {b[0]:.3f},{b[1]:.3f} "
            f"L{c[0]:.3f},{c[1]:.3f} A{rho0:.3f},{rho0:.3f} 0 {large} 0 {d[0]:.3f},{d[1]:.3f} Z")


def arc_path(rho, phi0, phi1, ox=CX, oy=CY):
    a = (ox + rho * math.sin(phi0), oy - rho * math.cos(phi0))
    b = (ox + rho * math.sin(phi1), oy - rho * math.cos(phi1))
    return f"M{a[0]:.3f},{a[1]:.3f} A{rho:.3f},{rho:.3f} 0 0 1 {b[0]:.3f},{b[1]:.3f}"


def line_path(rho0, rho1, phi, ox=CX, oy=CY):
    a = (ox + rho0 * math.sin(phi), oy - rho0 * math.cos(phi))
    b = (ox + rho1 * math.sin(phi), oy - rho1 * math.cos(phi))
    return f"M{a[0]:.3f},{a[1]:.3f} L{b[0]:.3f},{b[1]:.3f}"


def main():
    pk.reset_scene()
    root = pk.empty("Cup")
    cup_print, seam, inside, bottom, cx_bead = build_cup(root)
    lid_root, lid = build_lid(cx_bead)
    sleeve_root, s_out, s_in, s_edges, sm = build_sleeve()

    rep = (CANVAS_W / 70.0, CANVAS_H / 70.0)
    m_print = pk.principled("M_Print", (0.93, 0.93, 0.92, 1), 0.72, normal=os.path.join(pk.TEX, "paper_normal.png"),
                            normal_strength=0.35, normal_scale=rep)
    m_inside = pk.principled("M_Inside", (0.95, 0.95, 0.94, 1), 0.42, normal=os.path.join(pk.TEX, "paper_normal.png"),
                             normal_strength=0.25, normal_scale=(4, 4))
    m_bottom = pk.principled("M_Bottom", (0.9, 0.9, 0.89, 1), 0.6)
    m_lid = pk.principled("M_Lid", (0.018, 0.018, 0.02, 1), 0.32, normal=os.path.join(pk.TEX, "plastic_normal.png"),
                          normal_strength=0.15, normal_scale=(6, 6), specular=0.6)
    srep = (sm["w"] / 70.0, sm["h"] / 70.0)
    m_sleeve = pk.principled("M_SleevePrint", (1, 1, 1, 1), 0.85, base_tex=os.path.join(pk.TEX, "kraft_color.png"),
                             base_scale=srep, normal=os.path.join(pk.TEX, "kraft_normal.png"),
                             normal_strength=0.45, normal_scale=srep)
    m_sleeve_in = pk.principled("M_SleeveInner", (1, 1, 1, 1), 0.9, base_tex=os.path.join(pk.TEX, "kraft_color.png"),
                                base_scale=(6, 2))
    m_sleeve_edge = pk.principled("M_SleeveEdge", (1, 1, 1, 1), 0.95,
                                  base_tex=os.path.join(pk.TEX, "corrugated_edge_color.png"))
    pk.set_material(cup_print, m_print)
    pk.set_material(seam, m_inside)
    pk.set_material(inside, m_inside)
    pk.set_material(bottom, m_bottom)
    pk.set_material(lid, m_lid)
    pk.set_material(s_out, m_sleeve)
    pk.set_material(s_in, m_sleeve_in)
    for e in s_edges:
        pk.set_material(e, m_sleeve_edge)
    for m in (m_inside, m_bottom, m_sleeve_edge, m_lid):
        m.use_backface_culling = False

    # Метаданные для редактора
    objs = [o for o in bpy.data.objects if o.type == "MESH"]
    v, f = pk.stats(objs)
    phi_vis0 = -math.pi * K
    safe_in = 3.0
    rho_fold = dist(FOLD)
    rho_vis_top = dist(CZ - RC)  # ободок перекрывает верх стенки
    zones = []
    for zid, name, a in (("front", "Перед", 0.0), ("right", "Справа", math.pi / 2 * K),
                         ("back", "Сзади (шов)", math.pi * K - 0.001), ("left", "Слева", -math.pi / 2 * K)):
        rmid = (rho_fold + rho_vis_top) / 2
        x, y = canvas_xy(rmid, a)
        zones.append({"id": zid, "name": name, "center": [round(float(x), 3), round(float(y), 3)],
                      "rotation": round(math.degrees(a), 3)})
    meta = {
        "id": ID,
        "name": "Бумажный стакан 350 мл",
        "category": ["coffee", "restaurants"],
        "units": "mm",
        "dimensions": {"topDiameter": round(2 * (cx_bead + RC), 1), "bottomDiameter": 2 * R_BOT, "height": H,
                       "volumeMl": 350, "paperThickness": T},
        "note": "Ориентировочные размеры конкретного типа стакана. Не является производственной спецификацией.",
        "files": {"glb": f"{ID}.glb", "web": f"{ID}.web.glb", "blend": f"blender/{ID}.blend"},
        "stats": {"vertices": v, "faces": f},
        "materials": {
            "M_Print": {"role": "print", "surface": "cup"},
            "M_Inside": {"role": "inside"},
            "M_Bottom": {"role": "inside"},
            "M_Lid": {"role": "lid"},
            "M_SleevePrint": {"role": "print", "surface": "sleeve"},
            "M_SleeveInner": {"role": "corrugated"},
            "M_SleeveEdge": {"role": "corrugatedEdge"},
        },
        "parts": {
            "lid": {"node": "Lid", "label": "Крышка", "default": True, "removeOffset": [0, 0.06, 0.0], "removeTilt": -18},
            "sleeve": {"node": "Sleeve", "label": "Держатель", "default": False},
        },
        "surfaces": [
            {
                "id": "cup", "name": "Стакан", "material": "M_Print",
                "canvas": {"width": round(CANVAS_W, 3), "height": round(CANVAS_H, 3)},
                "tileMM": 70,
                "wrap": {"type": "cone", "cx": round(CX, 4), "cy": round(CY, 4), "k": K,
                         "rho0": round(float(RHO_MIN), 3), "rho1": round(float(RHO_MAX), 3),
                         "phi0": round(PHI_LO, 6), "phi1": round(PHI_HI, 6)},
                "dieline": {
                    "cut": [sector_path(RHO_MIN, RHO_MAX, PHI_LO, PHI_HI)],
                    "bleed": [sector_path(RHO_MIN - BLEED, RHO_MAX + BLEED, PHI_LO - BLEED / RHO_MIN, PHI_HI + BLEED / RHO_MIN)],
                    "fold": [arc_path(rho_fold, PHI_LO, PHI_HI), arc_path(RHO_TOP, PHI_LO, PHI_HI)],
                    "safe": [sector_path(rho_fold + 4, rho_vis_top - 4, phi_vis0 + safe_in / RHO_TOP, PHI_HI - safe_in / RHO_TOP)],
                    "glue": [sector_path(RHO_MIN, RHO_MAX, PHI_LO, phi_vis0)],
                    "hidden": [sector_path(RHO_TOP - RC, RHO_MAX, PHI_LO, PHI_HI), sector_path(RHO_MIN, rho_fold, PHI_LO, PHI_HI)],
                    "labels": [
                        {"text": "Зона склейки", "at": list(map(float, canvas_xy((RHO_MIN + RHO_MAX) / 2, (PHI_LO + phi_vis0) / 2))), "rotate": math.degrees((PHI_LO + phi_vis0) / 2) - 90},
                        {"text": "Завальцовка ободка", "at": list(map(float, canvas_xy(RHO_TOP + 2.2, 0))), "rotate": 0},
                        {"text": "Загиб дна", "at": list(map(float, canvas_xy((RHO_MIN + rho_fold) / 2 - 0.6, 0))), "rotate": 0},
                    ],
                },
                "zones": zones,
            },
            {
                "id": "sleeve", "name": "Держатель", "material": "M_SleevePrint", "part": "sleeve",
                "canvas": {"width": round(sm["w"], 3), "height": round(sm["h"], 3)},
                "tileMM": 70, "defaultPaper": "kraft",
                "wrap": {"type": "cone", "cx": round(-sm["minx"], 4), "cy": round(-sm["miny"], 4), "k": K,
                         "rho0": sm["rho0"], "rho1": sm["rho1"], "phi0": -math.pi * K, "phi1": math.pi * K},
                "dieline": {
                    "cut": [sector_path(sm["rho0"], sm["rho1"], -math.pi * K, math.pi * K, -sm["minx"], -sm["miny"])],
                    "bleed": [sector_path(sm["rho0"] - BLEED, sm["rho1"] + BLEED, -math.pi * K - 0.008, math.pi * K + 0.008, -sm["minx"], -sm["miny"])],
                    "fold": [],
                    "safe": [sector_path(sm["rho0"] + 3, sm["rho1"] - 3, -math.pi * K + 0.012, math.pi * K - 0.012, -sm["minx"], -sm["miny"])],
                    "glue": [line_path(sm["rho0"], sm["rho1"], -math.pi * K + 0.0001, -sm["minx"], -sm["miny"])],
                    "hidden": [],
                    "labels": [],
                },
                "zones": [{"id": "front", "name": "Перед", "center": [round(-sm["minx"], 3), round(-sm["miny"] - (sm["rho0"] + sm["rho1"]) / 2, 3)], "rotation": 0}],
            },
        ],
        "camera": {"target": [0, 0.058, 0], "distance": 0.34, "fov": 30},
    }
    pk.write_json(os.path.join(pk.PATHS["models"], f"{ID}.json"), meta)

    pk.save_blend(os.path.join(pk.PATHS["blend"], f"{ID}.blend"))
    export_objs = [o for o in bpy.data.objects]
    pk.export_glb(os.path.join(pk.PATHS["models"], f"{ID}.glb"), export_objs, images="JPEG")
    pk.export_glb(os.path.join(pk.PATHS["models"], f"{ID}.web.glb"), export_objs, images="NONE")
    print("STATS vertices", v, "faces", f)


if __name__ == "__main__":
    main()
