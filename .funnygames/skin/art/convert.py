"""Offline OBJ/MTL to sparse, six-face-independent palette stamps. Requires Pillow."""
import hashlib
import json
import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent


def materials(path):
    result = {}
    for line in path.read_text().splitlines():
        fields = line.split()
        if not fields:
            continue
        if fields[0] == 'newmtl':
            group = result[fields[1]] = {}
        elif fields[0] == 'Kd':
            group['rgb'] = tuple(round(float(v) * 255) for v in fields[1:4])
        elif fields[0] == 'map_Kd':
            group['image'] = Image.open(path.parent / fields[1]).convert('RGB')
    return result


def read_group(path, wanted):
    vertices, uvs, triangles = [], [], []
    group = None
    for line in path.read_text().splitlines():
        f = line.split()
        if not f:
            continue
        if f[0] == 'mtllib':
            library = materials(path.parent / f[1])
        elif f[0] in ('g', 'o'):
            group = f[1]
        elif f[0] == 'usemtl':
            material = library[f[1]]
        elif f[0] == 'v':
            x, y, z = map(float, f[1:4])
            vertices.append((-z, y, x))  # Native truck nose +X, height +Y, axle +Z.
        elif f[0] == 'vt':
            uvs.append(tuple(map(float, f[1:3])))
        elif f[0] == 'f' and group == wanted:
            corners = [face.split('/') for face in f[1:]]
            for i in range(1, len(corners)-1):
                face = [corners[0], corners[i], corners[i+1]]
                rgb = material['rgb']
                if 'image' in material:
                    image = material['image']
                    uv = [uvs[int(c[1])-1] for c in face]
                    u, v = (sum(a)/3 for a in zip(*uv))
                    rgb = image.getpixel((min(image.width-1, int(u*image.width)),
                                          min(image.height-1, int((1-v)*image.height))))
                triangles.append(([vertices[int(c[0])-1] for c in face], rgb))
    if not triangles:
        raise ValueError(f'No faces for {wanted} in {path}')
    return triangles


def rasterize(triangles, shape, quantize):
    """Sample actual triangle surfaces densely; the nearest surface to each cell center wins."""
    axes = list(zip(*(p for triangle, _ in triangles for p in triangle)))
    limits = [(min(axis), max(axis)) for axis in axes]
    w, h, d = shape
    cells = [0] * (w*h*d)
    distances = [math.inf] * len(cells)
    for triangle, rgb in triangles:
        points = [[(v-low)/max(high-low, 1e-9)*(size-0.001) for v,(low,high),size in zip(p,limits,shape)] for p in triangle]
        a, b, c = points
        steps = max(1, math.ceil(4 * max(math.dist(a,b), math.dist(b,c), math.dist(c,a))))
        for i in range(steps+1):
            for j in range(steps+1-i):
                p = [aa+(bb-aa)*i/steps+(cc-aa)*j/steps for aa,bb,cc in zip(a,b,c)]
                x,y,z = (max(0,min(n-1,math.floor(v))) for v,n in zip(p,shape))
                index = x+w*(y+h*z)
                distance = sum((v-(t+.5))**2 for v,t in zip(p,(x,y,z)))
                if distance < distances[index]:
                    cells[index] = quantize(rgb)
                    distances[index] = distance
    return cells


def truck(rgb):
    r,g,b = rgb
    if b > r*1.2 and r > g*1.12:
        return 16 if r < 110 else 17
    if b > r*1.24 and g > r*1.10:
        return 27
    if min(rgb) > 180:
        return 6
    return 3 if r < 110 else 4


def main():
    for pack in json.loads((ROOT/'sources.json').read_text()):
        for file, digest in pack['files'].items():
            assert hashlib.sha256((ROOT/file).read_bytes()).hexdigest() == digest
    car = ROOT/'toy-car-kit/vehicle-monster-truck.obj'
    specs = [('body', car, 'body', (24,8,8), truck),
             ('wheel', car, 'wheel-fr', (8,8,6), lambda rgb: 5 if min(rgb)>150 else 2)]
    specs += [
        ('flatbed',ROOT/'toy-car-kit/vehicle-truck.obj','vehicle-truck',(24,8,8),truck),
        ('suv',ROOT/'toy-car-kit/vehicle-suv.obj','vehicle-suv',(24,8,8),truck),
        ('crate',ROOT/'toy-car-kit/item-box.obj','item-box',(6,6,6),truck),
        ('flower',ROOT/'nature-kit/flower_redA.obj','flower_redA',(5,5,5),lambda c:14 if c[0]>c[1] else 22),
        ('shrub',ROOT/'nature-kit/plant_bushSmall.obj','plant_bushSmall',(6,6,6),lambda c:23),
    ]
    models = {}
    for name,path,group,shape,colors in specs:
        cells = rasterize(read_group(path, group), shape, colors)
        models[name] = {'file':str(path.relative_to(ROOT)), 'group':group, 'shape':shape, 'cells':bytes(cells).hex()}
    (ROOT/'models.json').write_text(json.dumps(models, indent=2)+'\n')


if __name__ == '__main__':
    main()
