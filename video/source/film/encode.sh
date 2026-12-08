#!/bin/bash
# encode.sh <master.mkv> <soundtrack.wav> <out.mp4> [crf]: the delivery file.
# The master holds BT.601 YUV (ffmpeg's default from RGB); delivery is BT.709, tagged, with an sRGB transfer.
set -e
ffmpeg -v error -y -i "$1" -i "$2" -map 0:v -map 1:a \
  -vf "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf "${4:-18}" -profile:v high -r 60 -g 120 -bf 2 \
  -x264-params colorprim=bt709:transfer=iec61966-2-1:colormatrix=bt709:range=tv:aq-mode=3 -colorspace bt709 -color_primaries bt709 -color_range tv \
  -af "apad=whole_dur=20,atrim=0:20" -c:a aac_at -b:a 256k -ar 48000 -movflags +faststart -t 20 "$3"
ffprobe -v error -show_entries format=duration,size,bit_rate:stream=codec_name,duration,color_primaries,width,height,r_frame_rate,nb_frames,pix_fmt,color_space,color_transfer,sample_rate,channels -of default=nw=1 "$3"
