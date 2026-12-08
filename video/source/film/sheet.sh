#!/bin/bash
# sheet.sh <name> <from> <to> <step> [cols] [w] [h] [samples]: stills tiled with their times
name=$1; from=$2; to=$3; step=$4; cols=${5:-6}; w=${6:-640}; h=${7:-360}; samples=${8:-1}
dir=out/$name; rm -rf $dir; mkdir -p $dir
times=$(python3 -c "import numpy as np;print(','.join('%.4f'%x for x in np.arange($from,$to+1e-9,$step)))")
node render.mjs still $dir $w $h $samples $times 2>&1 | grep -v -E "^gpu|wrote" 
python3 - "$dir" "$cols" <<'PY'
import sys,glob,os
from PIL import Image,ImageDraw,ImageFont
d,cols=sys.argv[1],int(sys.argv[2])
fs=sorted(glob.glob(d+'/t*.png'))
ims=[Image.open(f).convert('RGB') for f in fs]
w,h=ims[0].size; rows=(len(ims)+cols-1)//cols
sheet=Image.new('RGB',(cols*w,rows*h),(0,0,0))
font=ImageFont.truetype('/System/Library/Fonts/SFNSMono.ttf',max(14,h//18))
dr=ImageDraw.Draw(sheet)
for i,(f,im) in enumerate(zip(fs,ims)):
    x,y=(i%cols)*w,(i//cols)*h; sheet.paste(im,(x,y))
    t=float(os.path.basename(f)[1:-4]); lab='%.2fs b%.2f'%(t,t/(60/129.998))
    dr.rectangle([x,y,x+len(lab)*font.size*0.62+8,y+font.size+6],fill=(0,0,0)); dr.text((x+4,y+2),lab,fill=(255,230,90),font=font)
sheet.save(d+'.jpg',quality=88)
print(d+'.jpg',sheet.size)
PY
