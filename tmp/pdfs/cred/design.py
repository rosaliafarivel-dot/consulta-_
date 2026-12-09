from pathlib import Path
from PIL import Image
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import simpleSplit
from pypdf import PdfReader
D=Path("tmp/pdfs/cred")
src=PdfReader("C:/Users/Raisu/Downloads/771dbc94-61f6-42a1-b551-617f87c02080.pdf")
W,H=map(float,[src.pages[0].mediabox.width,src.pages[0].mediabox.height])
u=W/86
for k,f in [('R','segoeui'),('B','segoeuib')]:
    pdfmetrics.registerFont(TTFont(k,'C:/Windows/Fonts/'+f+'.ttf'))
c=Canvas('output/pdf/credencial-asegurado.pdf',pagesize=(W,H))
c.setTitle('Carnet de asegurado | Caja de Salud de Caminos y R.A.')
ink='#18313D'; muted='#485E66'; line='#C5D1D1'; accent='#E58E35'; white='#FFFFFF'; light='#EFF4F3'
def box(x,y,w,h,color):
    c.setFillColor(HexColor(color));c.rect(x*u,H-(y+h)*u,w*u,h*u,stroke=0,fill=1)
def t(x,y,s,size=7,font='R',color=ink):
    c.setFillColor(HexColor(color));c.setFont(font,size);c.drawString(x*u,H-y*u,s)
def label(x,y,s):t(x,y,s,5.1,'B',muted)
def field(x,y,l,v):
    label(x,y,l);t(x,y+3.65,v,8,'B')
def rule(x,y,w):box(x,y,w,.18,line)
box(0,0,86,.95,accent)
c.drawImage('frontend/src/assets/login/simbolo-caja.png',3.6*u,H-10.3*u,6.4*u,6.4*u,mask='auto')
t(12,6.5,'CAJA DE SALUD',6.6,'B');t(12,9.5,'DE CAMINOS Y R.A.',6.2)
t(55,7.9,'CARNET DE ASEGURADO',6.8,'B')
rule(3.6,12,78.8)
label(3.6,16.4,'TITULAR');t(3.6,21.9,'VANESA 0LIVERA ZUÑAGUA',11.9,'B')
field(3.6,27,'DOCUMENTO DE IDENTIDAD','6871191');field(33,27,'MATRÍCULA','98-5311-0ZV')
field(3.6,36.1,'N.º PATRONAL','011-01266');field(33,36.1,'REGIONAL','La Paz')
box(65,15,17.4,25.7,light);t(69.6,29.2,'Sin foto',6.9,'R',muted)
box(0,44,86,10,ink)
for x,l,v in [(3.6,'EMISIÓN','08/12/2026'),(32,'VÁLIDO HASTA','08/12/2031'),(62,'N.º DE CARNET','2026-000001')]:
    t(x,47.65,l,4.9,'B','#C9DAD9');t(x,51.6,v,8,'B',white)
c.showPage()
box(0,0,86,.95,accent)
t(3.6,6,'Datos de afiliación',9,'B');t(61,5.8,'TITULAR  /  2026-000001',5.6,'B',muted)
rule(3.6,7.6,78.8)
# Read each original QR module at its center and draw it as a vector square.
im=Image.open(D/'original-2.png').convert('L')
xs=[x for x in range(35,274) if im.getpixel((x,114))<90]
start=xs[0]; run=next(x-start for x in range(start,275) if im.getpixel((x,114))>150)
extent=xs[-1]+1-start
n=min(range(21,100,4),key=lambda k:abs(extent/k-run/7))
ys=[y for y in range(101,338) if im.getpixel((start+2,y))<90]
side=20.2
for j in range(n):
    for i in range(n):
        if im.getpixel((int(start+(i+.5)*extent/n),int(ys[0]+(j+.5)*(ys[-1]+1-ys[0])/n)))<128:
            box(4.4+i*side/n,10+j*side/n,side/n+.002,side/n+.002,'#000000')
t(5.7,33.1,'98-5311-0ZV',7.5,'B')
x=28
t(x,11,'VANESA 0LIVERA ZUÑAGUA',8.1,'B')
t(x,14.4,'Empresa Boliviana de Almendras y Derivados',6.9)
t(x,17.7,'Dirección  C/1 N° 155 Z/CHAPUMA',6.5)
t(x,21,'Tel.  68108379     ·     Grupo sanguíneo  —',6.5)
t(x,24.3,'Fecha de baja  —     ·     Fecha de cesantía  —',6.5)
rule(x,26.2,54.4)
t(x,29.8,'Celina Montaño Iturri',7,'B')
t(x,32.9,'Encargada de Afiliaciones  ·  CI 4890158 LP',6.3)
box(0,35.4,86,18.6,light)
t(3.6,39,'Señor Asegurado',6.1,'B');t(61,39,'Número fijo  3461111',6,'B')
legal=' '.join(src.pages[1].extract_text().split('Señor Asegurado: ')[1].split())
for j,s in enumerate(simpleSplit(legal,'R',5.65,78.8*u)):
    t(3.6,42.1+j*2.65,s,5.65)
c.save()
print('QR:',n,'modules')
