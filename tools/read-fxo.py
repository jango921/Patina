import struct,sys,re
OPS={0:'nop',1:'mov',2:'add',3:'sub',4:'mad',5:'mul',6:'rcp',7:'rsq',8:'dp3',9:'dp4',10:'min',11:'max',12:'slt',13:'sge',14:'exp',15:'log',16:'lit',17:'dst',18:'lrp',19:'frc',20:'m4x4',21:'m4x3',22:'m3x4',23:'m3x3',24:'m3x2',25:'call',26:'callnz',27:'loop',28:'ret',29:'endloop',30:'label',31:'dcl',32:'pow',33:'crs',34:'sgn',35:'abs',36:'nrm',37:'sincos',38:'rep',39:'endrep',40:'if',41:'ifc',42:'else',43:'endif',44:'break',45:'breakc',46:'mova',47:'defb',48:'defi',64:'texcoord',65:'texkill',66:'tex',81:'def',88:'cmp',90:'dp2add',91:'dsx',92:'dsy',93:'texldd',94:'setp',95:'texldl',96:'breakp'}
RT={0:'r',1:'v',2:'c',3:'t',4:'oR',5:'oD',6:'o',7:'i',8:'oC',9:'oDepth',10:'s',14:'b',15:'aL',17:'vMisc',19:'p'}
def reg(t): return ((t>>28)&7)|((t>>8)&0x18), t&0x7ff
def shader(d,o):
  v,=struct.unpack_from('<I',d,o); kind='ps' if v>>16==0xffff else 'vs'; out=[f'{kind}_{(v>>8)&255}_{v&255} @{o:x}']; p=o+4; names={}
  while p+4<=len(d):
    t,=struct.unpack_from('<I',d,p); p+=4; op=t&0xffff
    if op==0xffff: break
    if op==0xfffe:
      n=(t>>16)&0x7fff; b=d[p:p+4*n]; p+=4*n
      if b[:4]==b'CTAB':
        c=b[4:]; sz,cr,ver,cnt,ci=struct.unpack_from('<5I',c,0)
        for i in range(cnt):
          nm,rs,ri,rc,_,ti,dv=struct.unpack_from('<IHHHHII',c,ci+20*i); s=c[nm:c.index(b'\0',nm)].decode(); out.append(f'  // {s}: {"bics"[rs]}{ri} x{rc}')
          for k in range(rc): names[(rs,ri+k)]=s+(f'[{k}]' if rc>1 else '')
      continue
    n=0
    if v&0xff00==0x100:
      while p+4*n+4<=len(d) and struct.unpack_from("<I",d,p+4*n)[0]>>31: n+=1
      if op==81: n=5
    else: n=(t>>24)&15
    a=struct.unpack_from(f'<{n}I',d,p); p+=4*n
    if len(a)<n or (n==0 and op in(81,31,47,48)): return out,o+4
    nm=OPS.get(op,f'op{op}')
    if op==81 and n<5: return out,o+4
    if op==81:
      out.append(f'  def c{a[0]&0x7ff} = '+', '.join(f'{x:.5g}' for x in struct.unpack('<4f',struct.pack('<4I',*a[1:5])))); continue
    if op in(47,48): out.append(f'  {nm} {a[0]&0x7ff} {a[1:]}'); continue
    if op==31:
      if len(a)<2: return out,p
      r=reg(a[1]); out.append(f'  dcl usage{a[0]&15}.{(a[0]>>16)&15} {RT.get(r[0])}{r[1]}'); continue
    if op in(41,45,94): nm+='_'+['','gt','eq','ge','lt','ne','le'][(t>>16)&7]
    s=[]; i=0
    while i<n:
      x=a[i]; r,num=reg(x); nme=RT.get(r,f'?{r}_')+str(num); rn=names.get((2 if r==2 else 3 if r==10 else 0 if r==14 else 1 if r==7 else 9,num)); nme=nme+(f'<{rn}>' if rn else '')
      if x&0x2000: i+=1; nme+='[rel]'
      if i==0 and op not in(27,38,40,41,45,28,43,65) :
        m=(x>>16)&15; q='' if m==15 else '.'+''.join('xyzw'[k] for k in range(4) if m>>k&1); s.append(nme+q); 
        if (x>>20)&1: nm+='_sat'
      else:
        w=(x>>16)&255; q=''.join('xyzw'[(w>>2*k)&3] for k in range(4)); q='' if q=='xyzw' else '.'+(q[0] if len(set(q))==1 else q); md=(x>>24)&15; e=nme+q; e={0:e,1:'-'+e,11:f'abs({e})',12:f'-abs({e})',13:'!'+e}.get(md,f'm{md}({e})'); s.append(e)
      i+=1
    out.append('  '+nm+' '+', '.join(s))
  return out,p
for f in sys.argv[1:]:
  d=open(f,'rb').read(); print('=====',f,len(d),d[:4].hex()); seen=0
  o=0
  while o+4<=len(d):
    v,=struct.unpack_from('<I',d,o)
    if v>>16 in(0xffff,0xfffe) and 1<=(v>>8)&255<=3 and v&255<=4 and o+8<=len(d) and (struct.unpack_from('<I',d,o+4)[0]&0xffff) in (0xfffe,81,31,1,48):
      l,e=shader(d,o); print('\n'.join(l)); o=e; seen+=1
    else: o+=4 if o%4==0 else 1
