"""
Генерация тайлящихся PBR-текстур материалов (бумага, крафт, гофрокартон, плёнка).

Текстуры создаются спектральным синтезом шума (FFT), поэтому бесшовно тайлятся
и совместимы с glTF без запекания процедурных нод Blender.

Запуск:
  blender -b --factory-startup -P scripts/blender/gen_textures.py
"""
import os
import numpy as np
import bpy

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT = os.path.join(ROOT, "textures")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(42)


def spectral_noise(n, beta=2.0, aniso=(1.0, 1.0), seed=None):
    """Периодический шум 1/f^beta, нормированный в [0,1]."""
    r = np.random.default_rng(seed)
    white = r.standard_normal((n, n))
    f = np.fft.fft2(white)
    fy = np.fft.fftfreq(n)[:, None] * aniso[1]
    fx = np.fft.fftfreq(n)[None, :] * aniso[0]
    freq = np.sqrt(fx ** 2 + fy ** 2)
    freq[0, 0] = 1.0
    f = f / freq ** (beta / 2.0)
    f[0, 0] = 0
    out = np.real(np.fft.ifft2(f))
    out -= out.min()
    out /= out.max() + 1e-9
    return out


def fibers(n, count, length, seed, width=1.0):
    """Отдельные волокна бумаги: короткие отрезки со случайной ориентацией (с переносом по краям)."""
    r = np.random.default_rng(seed)
    img = np.zeros((n, n), np.float32)
    for _ in range(count):
        x, y = r.uniform(0, n, 2)
        a = r.uniform(0, np.pi)
        L = r.uniform(0.3, 1.0) * length
        steps = int(L * 2) + 2
        t = np.linspace(-L / 2, L / 2, steps)
        bend = r.normal(0, 0.08)
        xs = (x + t * np.cos(a) + bend * t ** 2 / max(L, 1) * np.sin(a)).astype(int) % n
        ys = (y + t * np.sin(a) - bend * t ** 2 / max(L, 1) * np.cos(a)).astype(int) % n
        val = r.uniform(0.4, 1.0)
        img[ys, xs] = np.maximum(img[ys, xs], val)
        if width > 1:
            img[(ys + 1) % n, xs] = np.maximum(img[(ys + 1) % n, xs], val * 0.5)
    return img


def blur(img, sigma):
    """Периодическое гауссово размытие через FFT."""
    n = img.shape[0]
    fy = np.fft.fftfreq(n)[:, None]
    fx = np.fft.fftfreq(img.shape[1])[None, :]
    g = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    return np.real(np.fft.ifft2(np.fft.fft2(img) * g))


def height_to_normal(h, strength):
    """Карта высот → нормаль в формате OpenGL (glTF: +Y вверх)."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    # строки изображения идут сверху вниз, поэтому знак dy инвертирован для OpenGL
    nx, ny, nz = -dx, dy, np.ones_like(h)
    ln = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    return np.stack([nx / ln * 0.5 + 0.5, ny / ln * 0.5 + 0.5, nz / ln * 0.5 + 0.5], -1)


def save(name, arr, colorspace="sRGB"):
    """Сохранить массив HxWx{1,3} (0..1, строка 0 = верх) в PNG через Blender."""
    if arr.ndim == 2:
        arr = np.stack([arr] * 3, -1)
    h, w = arr.shape[:2]
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., :3] = np.clip(arr, 0, 1)
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.flipud(rgba).ravel())  # Blender хранит снизу вверх
    img.filepath_raw = os.path.join(OUT, name + ".png")
    img.file_format = "PNG"
    img.save()
    print("saved", img.filepath_raw)


N = 1024

# --- Белая бумага: мелкая волокнистая структура ---
base = spectral_noise(N, 1.6, seed=1)
fib = blur(fibers(N, 12000, 16, seed=2), 1.0)
h_paper = 0.55 * base + 0.6 * fib + 0.25 * spectral_noise(N, 0.6, seed=3)
h_paper = (h_paper - h_paper.min()) / (h_paper.max() - h_paper.min())
save("paper_normal", height_to_normal(h_paper, 2.2), "Non-Color")
save("paper_roughness", 0.78 + 0.12 * (h_paper - 0.5), "Non-Color")
save("paper_white_color", np.stack([0.965 - 0.03 * base + 0.012 * fib,
                                     0.962 - 0.03 * base + 0.010 * fib,
                                     0.952 - 0.032 * base + 0.008 * fib], -1))

# --- Крафт: заметные тёмные волокна и пятнистость ---
mottle = spectral_noise(N, 2.6, seed=11)
fine = spectral_noise(N, 1.0, seed=12)
dark_fib = blur(fibers(N, 22000, 18, seed=13), 1.1)
light_fib = blur(fibers(N, 8000, 14, seed=14), 1.0)
k = np.array([0.69, 0.52, 0.35])  # sRGB крафт
col = (k[None, None, :] * (0.92 + 0.10 * mottle[..., None] + 0.05 * fine[..., None])
       - 0.075 * dark_fib[..., None] * np.array([1.0, 0.9, 0.8])
       + 0.05 * light_fib[..., None] * np.array([1.0, 0.95, 0.85]))
save("kraft_color", col)
h_kraft = 0.5 * mottle + 0.7 * dark_fib + 0.3 * light_fib + 0.3 * fine
h_kraft = (h_kraft - h_kraft.min()) / (h_kraft.max() - h_kraft.min())
save("kraft_normal", height_to_normal(h_kraft, 3.0), "Non-Color")
save("kraft_roughness", 0.86 + 0.08 * (h_kraft - 0.5), "Non-Color")

# --- Гофрокартон: срез с волнами гофры (для торцов) и лёгкая полосатость лайнера ---
y = np.arange(N)[:, None] / N
x = np.arange(N)[None, :] / N
flutes = 0.5 + 0.5 * np.sin(2 * np.pi * 32 * x)  # 32 волны на тайл
liner = 0.35 * flutes + 0.65 * h_kraft
save("corrugated_normal", height_to_normal(0.25 * flutes + 0.75 * h_kraft, 2.4), "Non-Color")
# торец гофры: два лайнера + синусоида
edge = np.zeros((256, N, 3), np.float32)
edge[:] = np.array([0.42, 0.30, 0.19])
yy = np.arange(256)[:, None] / 256
wave = 0.5 + 0.38 * np.sin(2 * np.pi * 16 * x)
line = np.abs(yy - wave) < 0.06
edge[line[..., None].repeat(3, -1)] = 0.55
edge[(yy < 0.1).repeat(N, 1)] = np.array([0.56, 0.41, 0.27])
edge[(yy > 0.9).repeat(N, 1)] = np.array([0.56, 0.41, 0.27])
save("corrugated_edge_color", edge)

# --- Плёнка дой-пака: мягкая анизотропная рябь ---
film = spectral_noise(N, 3.0, aniso=(0.4, 1.0), seed=21)
save("film_normal", height_to_normal(film, 6.0), "Non-Color")

# --- Пластик крышки: едва заметная литьевая текстура ---
plast = spectral_noise(512, 1.2, seed=31)
save("plastic_normal", height_to_normal(plast, 0.6), "Non-Color")

# --- Кручёный шнур ручки: диагональные пряди ---
M = 256
u = np.arange(M)[None, :] / M
v = np.arange(M)[:, None] / M
strand = 0.5 + 0.5 * np.cos(2 * np.pi * (u * 3 + v * 6))
strand = strand ** 0.6 + 0.2 * spectral_noise(M, 1.2, seed=41)
save("rope_normal", height_to_normal(strand, 5.0), "Non-Color")


# --- Веб-версии: JPEG 1024 px для сайта (textures/web) ---
WEB = os.path.join(OUT, "web")
os.makedirs(WEB, exist_ok=True)
bpy.context.scene.render.image_settings.file_format = "JPEG"
bpy.context.scene.render.image_settings.quality = 86
bpy.context.scene.view_settings.view_transform = "Standard"
for f in sorted(os.listdir(OUT)):
    if not f.endswith(".png"):
        continue
    img = bpy.data.images.load(os.path.join(OUT, f))
    if "normal" in f or "roughness" in f:
        img.colorspace_settings.name = "Non-Color"
    img.save_render(os.path.join(WEB, f.replace(".png", ".jpg")), scene=bpy.context.scene)
    print("web", f)
print("DONE textures")
