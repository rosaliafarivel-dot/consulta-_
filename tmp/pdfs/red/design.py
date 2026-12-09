from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.utils import ImageReader
from PIL import Image
from pathlib import Path
from pypdf import PdfReader
from reportlab.lib.utils import simpleSplit
from reportlab.lib.units import mm
root=Path('tmp/pdfs/red')
src=PdfReader('C:/Users/Raisu/Downloads/771dbc94-61f6-42a1-b551-617f87c02080.pdf')
qr=Image.new('RGB',(241,241),'white')
qr.paste(Image.open(root/'orig-2.png').crop((45,106,250,311)),(18,18))
logo=Image.open(root/'large.png').crop((1467,32,1655,219))
for k,file in [('R','segoeui'),('B','segoeuib')]: pdfmetrics.registerFont(TTFont(k,'C:/Windows/Fonts/'+file+'.ttf'))
c=Canvas('output/pdf/credencial-redisenada.pdf',pagesize=(86*mm,54*mm))
c.setTitle('Carnet de asegurado | Caja de Salud de Caminos y R.A.')
ink='#21242A'; muted='#525762'; rust='#AE400F'; orange='#F78B25'; pale='#FFF2DF'; navy='#28395E'
def rect(x,y,w,h,col):
 c.setFillColor(HexColor(col));c.rect(x,270-y-h,w,h,fill=1,stroke=0)
def t(x,y,s,size=10,font='R',col=ink):
 c.setFillColor(HexColor(col));c.setFont(font,size);c.drawString(x,270-y,s)
def img(im,x,y,w,h):c.drawImage(ImageReader(im),x,270-y-h,w,h,mask='auto')
def start():
 c.scale(mm/5,mm/5)
 rect(0,0,430,270,'#FFFFFF')
def line(x,y,w):rect(x,y,w,.6,'#D7D6D2')
def fld(x,y,label,value):
 t(x,y,label,8,'R',muted);t(x,y+14,value,12,'B')
def stripe():
 for x,w,col in [(0,279,orange),(279,101,'#FFB52C'),(380,50,'#E65A1C')]:rect(x,265,w,5,col)
start()
img(logo,17,12,32,32)
t(58,24,'CAJA DE SALUD',10,'B');t(58,38,'DE CAMINOS Y R.A.',10,'B')
rect(300,18,114,20,pale);t(309,31,'TITULAR  ·  2026-000001',8.2,'B',rust)
line(17,52,397)
t(17,74,'CARNET DE ASEGURADO',10,'B',rust)
t(17,110,'VANESA',26,'B');t(17,138,'0LIVERA ZUÑAGUA',24,'B')
rect(325,65,89,101,'#F5F4F1')
for x,y,dx,dy in [(330,70,1,1),(409,70,-1,1),(330,161,1,-1),(409,161,-1,-1)]:
 rect(min(x,x+dx*7),y,7,.8,'#C6BAB0');rect(x,min(y,y+dy*7),.8,7,'#C6BAB0')
t(347,119,'SIN FOTO',10,'B',muted)
fld(17,161,'Documento de identidad','6871191')
fld(171,161,'N.º patronal','011-01266')
rect(0,193,430,72,pale)
t(17,215,'MATRÍCULA DEL AFILIADO',8.5,'B',rust);t(17,245,'98-5311-0ZV',21,'B')
fld(228,219,'Fecha de baja','—');fld(319,219,'Fecha de cesantía','—')
stripe();c.showPage();start()
rect(0,0,430,35,pale);t(15,22,'DATOS DEL TITULAR',11,'B',rust);t(309,22,'TITULAR  ·  2026-000001',8.5,'B',rust)
t(15,54,'VANESA 0LIVERA ZUÑAGUA',14,'B')
t(15,69,'Matrícula del titular   98-5311-0ZV',9,'B',navy)
line(15,78,289)
t(15,91,'Empresa',8,'R',muted);t(15,104,'EMPRESA BOLIVIANA DE ALMENDRAS Y DERIVADOS',9,'B')
t(15,119,'Dirección',8,'R',muted);t(15,132,'C/1 Nº 155 Z/CHAPUMA',10,'B')
img(qr,317,38,99,99)
for x,label,value in [(15,'Regional','La Paz'),(85,'Sangre','—'),(141,'Teléfono','68108379'),(231,'Número fijo','3461111')]:
 t(x,147,label,8,'R',muted);t(x,160,value,10,'B')
line(15,169,400)
t(15,183,'Emisión',8,'R',muted);t(15,196,'08/12/2026',10,'B')
t(96,183,'Válido hasta',8,'R',muted);t(96,196,'08/12/2031',10,'B')
t(234,182,'Celina Montaño Iturri',10,'B',navy);t(234,196,'Encargada de Afiliaciones · CI 4890158 LP',8,'R',navy)
rect(0,205,430,60,'#FAF6F0');t(15,218,'Señor Asegurado',8.5,'B',rust)
msg=src.pages[1].extract_text().split('Señor Asegurado: ')[1].replace('\n',' ').strip()
for j,row in enumerate(simpleSplit(msg,'R',8.25,400)): t(15,230+j*10,row,8.25)
stripe();c.showPage();c.save()

