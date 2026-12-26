# Evens out the paint on a photo texture: keeps thin dark lines (door gaps, handles, trim) and drops the broad patches of light, shadow and reflection caught in the original pictures.
# Run once after photo_shell.py: photo_clean.py <in dir> <out dir> <car> [strength]
import sys, numpy as np; from PIL import Image; from scipy import ndimage as nd
src, out, k = sys.argv[1:4]; f = float(sys.argv[4]) if len(sys.argv) > 4 else .85
im = np.asarray(Image.open(f'{src}/{k}.jpg')).astype(float) / 255; p = np.asarray(Image.open(f'{out}/{k}_m.png')).astype(float)[..., 0] / 255
lin = im ** 2.2; s = lin[..., 1] * 2; on = p > .5; fill = np.where(on, s, 0)
n = max(5, round(im.shape[1] / 110)) | 1; top = nd.grey_closing(np.where(on, s, 1), size=(n, n)); line = np.clip(1 - s / np.maximum(top, .05), 0, 1); line = np.where(line > .10, line, 0)
w = nd.gaussian_filter(on.astype(float), n * .5); broad = nd.gaussian_filter(np.where(on, np.clip(s, .5, 1.15), 0), n * .5) / np.maximum(w, .02)   # what is left of the wide shading, softened
new = (1 + (broad - 1) * (1 - f)) * (1 - np.clip(line * 1.05, 0, .92)); m = p[..., None]
o = lin * (1 - m) + np.clip(new * .5, 0, 1)[..., None] * m; o = np.where(on[..., None], o, lin)
ma = np.asarray(Image.open(f'{out}/{k}_m.png')).copy(); xx = np.mgrid[:im.shape[0], :im.shape[1]][1]; g = lin[..., 0] * .25 + lin[..., 1] * .6 + lin[..., 2] * .15; sat = (lin.max(-1) - lin.min(-1)) / (lin.max(-1) + 1e-4)
back = (ma[..., 2] > 60) & (xx > im.shape[1] * .5) & (sat < .5); 
if k in ('forester', 'forester00'): o = np.where(back[..., None], np.clip(g, 0, .5)[..., None] * [.42, .05, .045] + [.02, .002, .002], o)
else: o = np.where(back[..., None], .5, o); ma[..., 0][back] = 248; ma[..., 1][back] = ma[..., 2][back] = 0; Image.fromarray(ma).save(f'{out}/{k}_m.png', optimize=True)
#   # the scanned car's own pale paint inside the tail lamp outline becomes red lens
blue = (lin[..., 2] > lin[..., 0] * 1.08) & (ma[..., 2] < 60) & (ma[..., 1] < 60) & (g > .03) & (p < .9)   # bluish sky light on bumpers
if k == 'outback98': o = np.where(blue[..., None], g[..., None] * .8, o)
Image.fromarray((np.clip(o, 0, 1) ** (1 / 2.2) * 255 + .5).astype('uint8')).save(f'{out}/{k}.jpg', quality=86, subsampling=0); print(k, im.shape, n)
