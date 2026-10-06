from PIL import Image,ImageDraw,ImageFont
from pathlib import Path
import math,textwrap
OUT=Path('deliverables/BuildWise_Sprint2/docs/diagrams')
F='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'; B='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
INK='#18343b'; GREEN='#e7f0dc'; LINE='#668076'
def canvas(title,w=1600,h=1100):
 im=Image.new('RGB',(w,h),'white');d=ImageDraw.Draw(im);d.text((55,30),title,font=ImageFont.truetype(B,32),fill=INK);return im,d
def text(d,xy,s,size=24,center=True,bold=False):
 f=ImageFont.truetype(B if bold else F,size)
 if center:d.multiline_text(xy,s,font=f,fill=INK,anchor='mm',align='center',spacing=8)
 else:d.multiline_text(xy,s,font=f,fill=INK,spacing=8)
def box(d,b,s,fill=GREEN,size=24):
 d.rounded_rectangle(b,12,fill=fill,outline=LINE,width=3);text(d,((b[0]+b[2])/2,(b[1]+b[3])/2),s,size)
def arrow(d,a,b,label='',dash=False):
 if dash:
  length=math.dist(a,b);n=max(1,int(length/14))
  for i in range(0,n,2):d.line((a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,a[0]+(b[0]-a[0])*min(i+1,n)/n,a[1]+(b[1]-a[1])*min(i+1,n)/n),fill=LINE,width=3)
 else:d.line((a,b),fill=LINE,width=3)
 ang=math.atan2(b[1]-a[1],b[0]-a[0]);d.polygon([b,(b[0]-17*math.cos(ang-.4),b[1]-17*math.sin(ang-.4)),(b[0]-17*math.cos(ang+.4),b[1]-17*math.sin(ang+.4))],fill=LINE)
 if label:text(d,((a[0]+b[0])/2,(a[1]+b[1])/2-18),label,19)
def actor(d,x,y,label):
 d.ellipse((x-19,y-58,x+19,y-20),outline=INK,width=3);d.line((x,y-20,x,y+38),fill=INK,width=3);d.line((x-38,y+2,x+38,y+2),fill=INK,width=3);d.line((x,y+38,x-32,y+78),fill=INK,width=3);d.line((x,y+38,x+32,y+78),fill=INK,width=3);text(d,(x,y+115),label,23)
def oval(d,b,s):d.ellipse(b,fill=GREEN,outline=LINE,width=3);text(d,((b[0]+b[2])/2,(b[1]+b[3])/2),s,22)
def save(im,n):im.save(OUT/n)
im,d=canvas('Figure 1 · BuildWise context diagram',1600,1150)
box(d,(590,390,1010,700),'BuildWise\nPC parts application',size=30)
actors=[((60,130,405,260),'Customer / user','account data, searches,\nparts, reviews, purchases','results, saved builds,\nalerts, order status'),((60,480,405,610),'Administrator','catalog changes,\nmanagement requests','inventory, users,\nmanagement status'),((60,850,405,980),'Payment provider*','payment confirmation','payment request'),((1195,130,1540,260),'AI service*','generated suggestions','search / build prompt'),((1195,480,1540,610),'External product source*','prices, specs, availability','product lookup request'),((1195,850,1540,980),'Email provider*','delivery result','notification request')]
for b,title,inp,out in actors:
 box(d,b,title,'#f2f5f3',23);cy=(b[1]+b[3])/2
 if b[0]<500:
  yy=max(420,min(670,cy));arrow(d,(405,cy-15),(590,yy-15));arrow(d,(590,yy+15),(405,cy+15));text(d,(465,(cy+yy)/2-55),inp,17);text(d,(470,(cy+yy)/2+55),out,17)
 else:
  yy=max(420,min(670,cy));arrow(d,(1195,cy-15),(1010,yy-15));arrow(d,(1010,yy+15),(1195,cy+15));text(d,(1115,(cy+yy)/2-55),inp,17);text(d,(1115,(cy+yy)/2+55),out,17)
text(d,(800,1080),'* Planned external integrations; not connected in the Sprint 2 prototype.',23);save(im,'context.png')
# Activity diagrams with decision branches and explicit failure paths.
im,d=canvas('Figure 2 · Registration and session activity',1300,1420)
d.ellipse((638,100,662,124),fill=INK);arrow(d,(650,124),(650,170));box(d,(430,170,870,255),'Enter registration details')
arrow(d,(650,255),(650,300));box(d,(430,300,870,385),'Validate name, email, password')
arrow(d,(650,385),(650,445));d.polygon([(650,445),(775,515),(650,585),(525,515)],fill='#f6f3e7',outline=LINE,width=3);text(d,(650,515),'Valid and unique?',20)
arrow(d,(775,515),(1000,515),'No');box(d,(1000,465,1260,565),'Display validation error',size=19);arrow(d,(1130,465),(1130,212));arrow(d,(1130,212),(870,212),'Correct details')
arrow(d,(650,585),(650,650),'Yes');box(d,(430,650,870,735),'Hash password and store customer')
arrow(d,(650,735),(650,795));box(d,(430,795,870,880),'Rotate session; set secure attributes')
arrow(d,(650,880),(650,940));box(d,(430,940,870,1025),'Open customer catalog')
arrow(d,(650,1025),(650,1085));box(d,(430,1085,870,1170),'Log out or session expires')
arrow(d,(650,1170),(650,1230));box(d,(430,1230,870,1315),'Deny access to private data')
arrow(d,(650,1315),(650,1350));d.ellipse((633,1350,667,1384),outline=INK,width=3);d.ellipse((640,1357,660,1377),fill=INK);save(im,'activity_auth.png')
im,d=canvas('Figure 3 · Save a PC build activity',1300,1320)
d.ellipse((638,100,662,124),fill=INK);arrow(d,(650,124),(650,170));box(d,(430,170,870,255),'Sign in and open PC builder')
arrow(d,(650,255),(650,305));box(d,(430,305,870,390),'Select parts and name build')
arrow(d,(650,390),(650,440));box(d,(430,440,870,525),'Check CPU socket and memory type')
arrow(d,(650,525),(650,565));d.polygon([(650,565),(775,635),(650,705),(525,635)],fill='#f6f3e7',outline=LINE,width=3);text(d,(650,635),'Conflict or invalid?',20)
arrow(d,(775,635),(1000,635),'Yes');box(d,(1000,585,1260,685),'Show error; do not save',size=19);arrow(d,(1130,585),(1130,347));arrow(d,(1130,347),(870,347),'Revise parts')
arrow(d,(650,705),(650,760),'No');box(d,(430,760,870,845),'Submit with session and CSRF token')
arrow(d,(650,845),(650,895));box(d,(430,895,870,980),'Revalidate; store build and items')
arrow(d,(650,980),(650,1030));box(d,(430,1030,870,1115),'Display saved build and parts total')
arrow(d,(650,1115),(650,1175));d.ellipse((633,1175,667,1209),outline=INK,width=3);d.ellipse((640,1182,660,1202),fill=INK);text(d,(650,1260),'Only the authenticated owner may view or delete the saved build.',21);save(im,'activity_build.png')
# UML use-case diagrams, one per selected use case.
def uc(n,title,role,main,sub,extra=None):
 im,d=canvas(title,1400,760);d.rectangle((340,105,1340,660),outline=LINE,width=3);text(d,(830,140),'BuildWise system boundary',24,bold=True);actor(d,140,345,role)
 oval(d,(430,245,805,390),main);d.line((180,345,430,315),fill=LINE,width=3)
 oval(d,(930,245,1285,390),sub);arrow(d,(805,315),(930,315),'<<include>>',True)
 if extra:
  oval(d,(560,465,970,590),extra);arrow(d,(765,465),(650,390),'<<extend>>',True);text(d,(1085,520),'Condition:\noptional action',18)
 save(im,n)
uc('uc_user.png','Figure 4 · UC-01 user management','Customer / admin','Log in','Validate credentials','Register new account')
# Register does not extend login semantically; replace diagram with independent registration and logout and one include.
im,d=canvas('Figure 4 · UC-01 user management',1400,840);d.rectangle((340,105,1340,735),outline=LINE,width=3);text(d,(830,140),'BuildWise system boundary',24,bold=True);actor(d,140,360,'Customer / admin')
for b,t in [((420,200,810,335),'Register account'),((420,395,810,530),'Log in'),((420,585,810,705),'Log out'),((930,395,1285,530),'Validate credentials')]:oval(d,b,t)
for y in [265,462,645]:d.line((180,360,420,y),fill=LINE,width=3)
arrow(d,(810,462),(930,462),'<<include>>',True);save(im,'uc_user.png')
uc('uc_catalog.png','Figure 5 · UC-02 browse and search catalog','Visitor / customer','Browse catalog','Retrieve active products','Filter by category')
uc('uc_build.png','Figure 6 · UC-03 PC build planning','Customer','Save PC build','Check compatibility','Delete saved build')
# Delete is independent, not an extension. use optional name change preview instead.
im,d=canvas('Figure 6 · UC-03 PC build planning',1400,760);d.rectangle((340,105,1340,660),outline=LINE,width=3);text(d,(830,140),'BuildWise system boundary',24,bold=True);actor(d,140,345,'Customer');oval(d,(430,245,805,390),'Save PC build');oval(d,(930,245,1285,390),'Check compatibility');d.line((180,345,430,315),fill=LINE,width=3);arrow(d,(805,315),(930,315),'<<include>>',True);oval(d,(430,475,805,610),'Delete saved build');d.line((180,345,430,540),fill=LINE,width=3);save(im,'uc_build.png')
uc('uc_admin.png','Figure 7 · UC-07 administer products','Administrator','Manage product','Validate product fields','Edit existing product')
# Entity relationship with exact cardinalities.
im,d=canvas('Figure 8 · Implemented database relationships',1600,1080)
entities=[((60,120,480,340),'users\nPK id\nemail UNIQUE; role; password_hash'),((590,120,1010,340),'sessions\nPK token_hash\nFK user_id (nullable); csrf; expiry'),((1120,120,1540,340),'products\nPK id\ncategory; price_cents; stock'),((60,660,480,885),'builds\nPK id\nFK user_id; name; created_at'),((590,660,1010,885),'build_items\nPK (build_id, category)\nFK build_id; FK product_id'),((1120,660,1540,885),'cart_items\nPK (user_id, product_id)\nFK user_id; FK product_id; quantity')]
for b,s in entities:box(d,b,s,size=21)
arrow(d,(480,210),(590,210),'1 → 0..*')
arrow(d,(270,340),(270,660),'1 → 0..*')
arrow(d,(480,770),(590,770),'1 → 1..7')
arrow(d,(1230,340),(930,660),'1 → 0..*')
arrow(d,(1330,340),(1330,660),'1 → 0..*')
d.line([(480,290),(535,290),(535,540),(1500,540),(1500,660)],fill=LINE,width=3);text(d,(1030,505),'users 1 → cart_items 0..*',21)
text(d,(800,1000),'Foreign keys enabled on every connection · Owner-scoped queries · Cascading user/build deletion',22);save(im,'database.png')
im,d=canvas('Figure 9 · Implementation class / module design',1600,1030)
box(d,(60,130,510,370),'Browser UI (index.html)\n+ auth(), catalog(), builder()\n+ builds(), cart(), admin()\n+ api(), session(), nav()',size=23)
box(d,(590,130,1040,370),'Handler : BaseHTTPRequestHandler\n+ do_GET(), do_POST()\n+ session(), new_session()\n+ respond()',size=22)
box(d,(1120,130,1540,370),'ThreadingHTTPServer\nCreates request handlers\n127.0.0.1 : 8000',size=22)
arrow(d,(510,245),(590,245),'JSON / HTTP');arrow(d,(1120,245),(1040,245),'creates')
box(d,(590,610,1040,855),'Database module (sqlite3)\n+ connection(), initialize()\n+ parameterized SQL\n+ transaction context',size=23)
box(d,(60,610,510,855),'Authentication helpers\n+ password_hash()\n+ password_ok()\nPBKDF2 / session token hash',size=22)
box(d,(1120,610,1540,855),'Compatibility helper\n+ compatibility(items)\nCPU socket / RAM type',size=22)
arrow(d,(810,370),(810,610),'uses');arrow(d,(590,670),(510,670),'uses');arrow(d,(1040,670),(1120,670),'uses')
text(d,(800,950),'This diagram describes the actual Python implementation; it does not imply an ORM.',22);save(im,'classes.png')
