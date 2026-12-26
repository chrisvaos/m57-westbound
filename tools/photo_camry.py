# The Camry scan has clean shape but rough paint. Start from even paint and draw its real shut lines, handles, mouldings back in where the scan shows them.
import sys, numpy as np; from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1:3]; S = 4; im = np.asarray(Image.open(src + '/camry.jpg')).astype(float) / 255; M = Image.open(out + '/camry_m.png'); ma = np.asarray(M).copy(); N = 1024
L = Image.new('L', (N * S, N * S), 0); H = Image.new('L', (N * S, N * S), 0); d, h = ImageDraw.Draw(L), ImageDraw.Draw(H)
c = lambda x, y: (280 + x / 2, 640 + y / 2)   # points were read off a doubled crop of the left side
def line(pts, w, g, dr=d):
    for f in (lambda y: y, lambda y: 1021 - y): dr.line([(x * S, f(y) * S) for x, y in pts], fill=g, width=round(w * S), joint='curve')
line([c(*q) for q in [(112, 135), (100, 165), (96, 200), (100, 300), (112, 383)]], 1.5, 235); line([c(*q) for q in [(553, 125), (543, 200), (541, 250), (550, 380)]], 1.5, 235)
line([c(*q) for q in [(985, 100), (990, 150), (975, 190), (930, 222), (872, 268), (848, 310), (828, 352), (790, 380)]], 1.5, 235); line([c(*q) for q in [(112, 385), (550, 380), (790, 380)]], 1.5, 210)
line([c(118, 270), c(835, 245)], 1.3, 150); line([c(118, 258), c(835, 233)], 1.0, 70); line([(190, 731), (250, 712), (305, 690)], 1.3, 220)
for x, y in [(482, 170), (912, 150)]:
    a, b = c(x, y); 
    for f in (lambda v: v, lambda v: 1021 - v): d.ellipse([(a - 17) * S, (f(b) - 5) * S, (a + 17) * S, (f(b) + 5) * S], fill=90); h.rounded_rectangle([(a - 15) * S, (f(b) - 2) * S, (a + 17) * S, (f(b) + 1.6) * S], 2 * S, fill=255)
line_ = np.asarray(L.resize((N, N), Image.LANCZOS)).astype(float) / 255; hand = np.asarray(H.resize((N, N), Image.LANCZOS)).astype(float) / 255
p = ma[..., 0].astype(float) / 255; lin = im ** 2.2; yy, xx = np.mgrid[:N, :N]; tail = (xx > 840) & (xx < 868) & ((np.abs(yy - 712) < 16) | (np.abs(yy - 309) < 16)) & (lin[..., 2] > lin[..., 0]); p[tail] = 1; ma[..., 0][tail] = 248; ma[..., 1][tail] = ma[..., 2][tail] = 0
v = np.clip(.5 * (1 - line_ * .93 * (1 - hand) + hand * .12), 0, 1); o = lin * (1 - p[..., None]) + v[..., None] * p[..., None]
lamp = (ma[..., 2] > 120) & (xx < 300); g = lin @ [.25, .6, .15]; am = (lin[..., 0] > lin[..., 2] * 1.5); o = np.where((lamp & ~am)[..., None], (g ** 1.35 * .62)[..., None] * [1, 1, 1.02], o)
Image.fromarray((np.clip(o, 0, 1) ** (1 / 2.2) * 255 + .5).astype('uint8')).save(out + '/camry.jpg', quality=88, subsampling=0); Image.fromarray(ma).save(out + '/camry_m.png', optimize=True)
