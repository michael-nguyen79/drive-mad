"""Read-only inventory of the supplied Drive Mad content; never writes a game file.
Layout cross-check: BitcoderCZ/Fancade_Loader_Lib tree 28e0ab01099a49c68a6070f9621c2666c9defebb.
This is an analysis script, not a qualified FCG writer/editor.
"""
from pathlib import Path
import struct,zlib,json,collections,re
import sys
if len(sys.argv)!=3: raise SystemExit('Usage: inspect-content.py extracted-compressed-game new-output-directory')
root=Path(sys.argv[2]);root.mkdir(parents=True,exist_ok=True)
b=zlib.decompress(Path(sys.argv[1]).read_bytes());at=0

def read(n):
 global at
 assert 0<=n<=len(b)-at,(at,n,len(b))
 val=b[at:at+n];at+=n;return val

def u8():return read(1)[0]
def u16():return struct.unpack('<H',read(2))[0]
def string():return read(u8()).decode('ascii')

version=u16();title=string();author=string();description=string();offset=u16();count=u16();rows=[]
for i in range(count):
 start=at;h0=u8();h1=u8();type_byte=u8() if h1&16 else 0
 name=string() if h1&8 else 'New Block'
 d1=u8() if h1&4 else None
 d2=struct.unpack('<I',read(4))[0] if h1&2 else None
 bg=u8() if h1&1 else None
 collider=u8() if h0&32 else None
 group_id=u16() if h0&16 else None
 group_pos=list(read(3)) if h0&16 else None
 voxel_at=at if h0&8 else None;voxels=read(3072) if h0&8 else b''
 dims=struct.unpack('<HHH',read(6)) if h0&4 else (0,0,0)
 nblocks=dims[0]*dims[1]*dims[2];read(nblocks*2)
 ns=u16() if h0&2 else 0
 for _ in range(ns):
  index=u8();kind=u8();read(6)
  if kind in [1,2,3,4,5]:read({1:1,2:2,3:4,4:4,5:12}[kind])
  else:string()
 nc=u16() if h0&1 else 0;read(nc*24)
 rows.append({'index':i,'id':offset+i,'name':name,'start':start,'end':at,'type':type_byte,'header':[h0,h1],'data1':d1,'data2':d2,'backgroundColor':bg,'colliderByte':collider,'groupId':group_id,'groupPosition':group_pos,'voxelOffset':voxel_at,'voxelBytes':len(voxels),'voxelValues':dict(collections.Counter(voxels)),'blockDimensions':dims,'settings':ns,'connections':nc})
assert at==len(b),('Unconsumed bytes',at,len(b))
result={'version':version,'title':title,'author':author,'description':description,'idOffset':offset,'prefabCount':count,'decodedBytes':len(b),'consumedBytes':at,'prefabs':rows}
(root/'game-content.json').write_text(json.dumps(result,indent=2)+'\n')
print({k:v for k,v in result.items() if k not in ['description','prefabs']})
print('voxel prefabs:',sum(bool(r['voxelBytes']) for r in rows),'block grids:',sum(bool(r['blockDimensions'][0]) for r in rows),'connections',sum(r['connections'] for r in rows))
print('TYPE COUNTS',dict(collections.Counter(r['type'] for r in rows)))
print('CAR/TERRAIN NAME CANDIDATES (names are labels, not proven runtime ownership)')
for r in rows:
 if re.search('car|truck|body|wheel|tire|road|grass|bridge|snow|chassis',r['name'],re.I):print(r['id'],r['name'],'voxels',r['voxelBytes'],'grid',r['blockDimensions'],'settings',r['settings'],'connections',r['connections'])
print('FIRST 12:',[(r['id'],r['name'],r['type']) for r in rows[:12]])
