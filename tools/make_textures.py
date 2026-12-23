# Makes every surface texture in assets/textures from maths (no photos, nothing downloaded).
# Run once:  python3 tools/make_textures.py      Needs: numpy, scipy, opencv
import numpy as np, cv2, os
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'textures')
rs = np.random.RandomState(7)

def fft_noise(n, beta, lo=1, hi=None, seed=0, aniso=(1, 1)):
    """Tileable noise: random phases, power ~ 1/f^beta, only frequencies lo..hi (cycles per tile)."""
    r = np.random.RandomState(seed)
    fy, fx = np.meshgrid(np.fft.fftfreq(n) * n, np.fft.rfftfreq(n) * n, indexing='ij')
    f = np.hypot(fx * aniso[0], fy * aniso[1]); f[0, 0] = 1
    a = f ** (-beta / 2); a[(f < lo)] = 0
    if hi: a *= np.exp(-(f / hi) ** 4)
    a[0, 0] = 0
    s = a * np.exp(2j * np.pi * r.rand(*f.shape)) * r.rayleigh(size=f.shape)
    x = np.fft.irfft2(s, (n, n)); x -= x.mean(); x /= x.std()
    return x.astype(np.float32)
sig = lambda x: 1 / (1 + np.exp(-x))
def cells(n, count, seed, k=2, warp=0):
    """Tileable Voronoi distances."""
    r = np.random.RandomState(seed); p = r.rand(count, 2)
    q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.meshgrid((np.arange(n) + .5) / n, (np.arange(n) + .5) / n, indexing='ij')
    if warp:
        x = x + warp * fft_noise(n, 3, 2, 40, seed + 1); y = y + warp * fft_noise(n, 3, 2, 40, seed + 2)
    d, _ = cKDTree(q).query(np.stack([x, y], -1).reshape(-1, 2), k=k, workers=-1)
    return (d.reshape(n, n, k) * np.sqrt(count)).astype(np.float32)
def save(name, img): cv2.imwrite(os.path.join(OUT, name), np.clip(img * 255 + .5, 0, 255).astype(np.uint8), [cv2.IMWRITE_PNG_COMPRESSION, 6])
def normal(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5
bgr = lambda *c: np.stack(c[::-1], -1)

# ---- Foam: R = lace threshold map (0..1 evenly spread, so "coverage" works directly), G = fine bubbles, B = soft patches
n = 1024
web = 0
for cnt, w, s in ((60, 1.0, 11), (260, .75, 12), (1100, .5, 13), (5200, .3, 14)):
    d = cells(n, cnt, s, 2, .012); edge = d[..., 1] - d[..., 0]
    web = web + w * np.exp(-(edge / .26) ** 1.2)
web = web / web.std() + .38 * fft_noise(n, 2.0, 5, 80, 21) + .25 * fft_noise(n, 1.2, 40, 400, 22)
rank = web.ravel().argsort().argsort().reshape(n, n) / (n * n - 1)          # even histogram
b = cells(n, 42000, 31, 2); bubbles = np.clip(1.15 - (b[..., 1] - b[..., 0]) * 1.1, 0, 1) * (.75 + .25 * sig(fft_noise(n, 1, 8, 300, 32)))
soft = fft_noise(n, 2.6, 2, 30, 33); soft = soft.ravel().argsort().argsort().reshape(n, n) / (n * n - 1)
save('foam.png', bgr(rank, bubbles, soft))

# ---- Steel wear: R = grime clouds, G = rust spots mask, B = scratches / scuffs, A = roller-painted surface (fine)
grime = sig(1.1 * fft_noise(n, 2.4, 2, 200, 41))
spots = fft_noise(n, 1.7, 4, 500, 42) + .9 * fft_noise(n, 2.8, 1, 12, 43)
rust = np.clip((spots - 1.35) * 1.4, 0, 1)
scr = np.zeros((n, n), np.float32)
for i in range(520):
    x, y = rs.randint(0, n, 2); a = rs.normal(0, .5) + (0 if rs.rand() < .7 else np.pi / 2); L = rs.gamma(2, 34)
    layer = np.zeros((n * 2, n * 2), np.uint8) if False else None
    p2 = (int(x + L * np.cos(a)), int(y + L * np.sin(a)))
    for ox in (0, -n, n):
        for oy in (0, -n, n): cv2.line(scr, (x + ox, y + oy), (p2[0] + ox, p2[1] + oy), float(rs.uniform(.15, .8)), 1, cv2.LINE_AA)
scr = cv2.GaussianBlur(scr, (0, 0), .7)
fine = .5 + .16 * fft_noise(n, .8, 60, 420, 44)
save('steel_wear.png', np.dstack([bgr(grime, rust, np.clip(scr, 0, 1)), np.clip(fine, 0, 1)]))
# height of the same surface: roller texture + dents, paint edges at the rust
h = .10 * fft_noise(n, .8, 60, 420, 44) + .9 * fft_noise(n, 3.2, 1, 14, 45) - 1.2 * cv2.GaussianBlur(rust.astype(np.float32), (0, 0), 1.5) - .5 * scr
save('steel_normal.png', normal(h, 1.1)[..., ::-1])

# ---- Vertical runs (rust and dirt streaks): tall thin noise; R = fine runs, G = broad runs
f1 = fft_noise(n, 1.6, 3, 300, 51, (1, 14)); f2 = fft_noise(n, 1.8, 2, 70, 52, (1, 8))
save('streaks.png', bgr(sig(1.6 * f1 - .6), sig(1.4 * f2 - .5), sig(1.2 * fft_noise(n, 2, 2, 60, 53))))

# ---- Wooden cargo deck: planks along V. colour, normal, roughness
W = 1024; planks = 8; pw = W // planks
col = np.zeros((W, W, 3), np.float32); H = np.zeros((W, W), np.float32); R = np.zeros((W, W), np.float32)
grain = fft_noise(W, 1.5, 4, 480, 61, (1, 22)); knots = fft_noise(W, 2.4, 2, 40, 62)
oil = np.clip(fft_noise(W, 3.0, 1, 14, 63) - .7, 0, 1.3) / 1.3; wear = sig(fft_noise(W, 2.4, 1, 40, 64) * 1.3)
for i in range(planks):
    a, b_ = i * pw, (i + 1) * pw
    off = rs.randint(0, W); g = np.roll(grain, off, 0)[:, a:b_]; tone = rs.uniform(-.09, .09); warm = rs.uniform(-.02, .03)
    base = np.stack([.345 + tone + warm, .285 + tone, .225 + tone - warm], -1)
    c = base[None, None] * (1 + .17 * g[..., None]) * (1 + .1 * np.roll(knots, off, 0)[:, a:b_, None])
    grey = c.mean(-1, keepdims=True) * np.array([1.12, 1.1, 1.05]); c = c * (1 - .55 * wear[:, a:b_, None]) + grey * .55 * wear[:, a:b_, None]
    x = np.arange(pw); e = np.minimum(x, pw - 1 - x); gap = np.clip(1 - e / 3.2, 0, 1)
    joint = rs.randint(0, W); yy = np.abs((np.arange(W) - joint + W // 2) % W - W // 2); j = np.clip(1 - yy / 3., 0, 1)
    gp = np.maximum(gap[None, :], j[:, None]).astype(np.float32)
    H[:, a:b_] = .35 * g + 2.0 * tone * 5 - 5 * gp + .8 * np.clip(1 - e / 10, 0, 1)[None] * -1
    c *= (1 - .85 * gp[..., None]); R[:, a:b_] = .82 + .06 * g - .1 * gp
    for by in (joint + 22, joint - 22):
        for bx in (pw * .22, pw * .78):
            cy, cx = by % W, int(a + bx); Y, X = np.ogrid[:W, :W]; dd = np.hypot(X - cx, Y - cy)
            H -= 3 * (dd < 7) * 1.0
            col_mask = (dd < 7)[:, a:b_]; c[col_mask] = np.array([.16, .13, .11]); halo = np.exp(-(dd / 18) ** 2)[:, a:b_, None]; c = c * (1 - .4 * halo) + np.array([.22, .12, .07]) * .4 * halo
    col[:, a:b_] = c
col *= (1 - .62 * oil[..., None]); R -= .35 * oil
save('deck_color.png', np.clip(col, 0, 1)[..., ::-1]); save('deck_normal.png', normal(H.astype(np.float32), .55)[..., ::-1]); save('deck_rough.png', np.clip(R, .2, 1))
for f in sorted(os.listdir(OUT)): print(f, os.path.getsize(os.path.join(OUT, f)) // 1024, 'KB')
