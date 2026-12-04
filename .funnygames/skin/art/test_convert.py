import tempfile
import unittest
from pathlib import Path
from convert import read_group, rasterize


class ConversionTest(unittest.TestCase):
    def test_material_group_and_fitting(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'toy.mtl').write_text('newmtl red\nKd 1 0 0\n')
            path = root / 'toy.obj'
            path.write_text('mtllib toy.mtl\ng body\nv 0 0 0\nv 1 0 0\nv 0 1 1\nusemtl red\nf 1 2 3\ng wheel\nf 3 2 1\n')
            triangles = read_group(path, 'body')
            self.assertEqual(len(triangles), 1)
            self.assertEqual(triangles[0][1], (255, 0, 0))
            samples = rasterize(triangles, (8, 8, 8), lambda rgb: 14)
            self.assertTrue(0 < sum(c != 0 for c in samples) < 512)
            self.assertEqual(samples, rasterize(triangles, (8,8,8), lambda rgb: 14))


if __name__ == '__main__':
    unittest.main()
