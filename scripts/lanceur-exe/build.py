import struct,subprocess
r=lambda *a:subprocess.check_output(a,text=True)
r('as','--64','l.s','-o','l.o')
r('ld','-Ttext=0x401000','-Tdata=0x402000','-e','_start','-z','noexecstack','l.o','-o','l.elf')
sy={l.split()[2]:int(l.split()[0],16) for l in r('nm','l.elf').splitlines() if len(l.split())==3}
for s,o in (('.text','t.bin'),('.data','d.bin')): r('objcopy','-O','binary','-j',s,'l.elf',o)
t=open('t.bin','rb').read(); d=open('d.bin','rb').read()
A=lambda n,a:(n+a-1)//a*a
tr,dr=A(len(t),512),A(len(d),512)
assert len(t)<=0x1000
img=0x2000+A(len(d),0x1000)
dos=b'MZ'+bytes(58)+struct.pack('<I',64)
coff=b'PE\0\0'+struct.pack('<HHIIIHH',0x8664,2,0,0,0,240,0x23)
opt=struct.pack('<HBBIIIII',0x20b,2,42,tr,dr,0,sy['_start']-0x400000,0x1000)
opt+=struct.pack('<QIIHHHHHHIIIIHHQQQQII',0x400000,0x1000,512,6,0,0,0,6,0,0,img,512,0,2,0x8100,0x100000,0x1000,0x100000,0x1000,0,16)
dirs=[(0,0)]*16
dirs[1]=(sy['idt']-0x400000,80)
iats=sy['ilt_k']  # IAT répartie : le chargeur utilise FirstThunk de chaque DLL
opt+=b''.join(struct.pack('<II',*x) for x in dirs)
sec=lambda n,vs,va,rs,rp,fl:struct.pack('<8sIIIIIIHHI',n,vs,va,rs,rp,0,0,0,0,fl)
hdr=dos+coff+opt+sec(b'.text',len(t),0x1000,tr,512,0x60000020)+sec(b'.data',len(d),0x2000,dr,512+tr,0xC0000040)
pe=hdr.ljust(512,b'\0')+t.ljust(tr,b'\0')+d.ljust(dr,b'\0')
open('WebRTC_Call_Lanceur.exe','wb').write(pe)
print(len(opt),len(pe),hex(sy['_start']),{k:hex(v) for k,v in sy.items() if k.startswith('i_')})
