"""Read every clock cell of a 4K or 8K export. Writes a JSON summary to stdout."""
import argparse
import json
from pathlib import Path
import subprocess as sp

def decode(values):
    lo,hi=values[16:18]
    if hi-lo<85:
        return None
    n=0
    for value in values[:16]:
        level=(value-lo)/(hi-lo)
        if .32<level<.68:
            return None
        n=2*n+int(level>.5)
    return n

def audit(path):
    info=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0',
        '-show_entries','stream=width,height',
        '-of','json',path]))
    video=info['streams'][0]
    width=video['width']
    fps={(3840,2160):60,(7680,4320):120}.get((width,video['height']))
    if not fps:
        raise ValueError('4K60 または 8K120 の書き出し動画を選択してください。')
    # show_packets retains dropped/duplicated presentation times, even with B-frames.
    packets=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0',
        '-show_entries','packet=pts_time','-of','json',path]))['packets']
    pts=sorted(float(x['pts_time']) for x in packets if 'pts_time' in x)
    errors=sum(abs((t-pts[0])*fps-i)>.15 for i,t in enumerate(pts))
    result={'fps':fps,'expected':110*fps,'decoded':0,'timestamps':len(pts),'ptsErrors':errors,
        'matched':0,'unreadable':0,'repeated':0,'skippedIds':0,'backward':0,'examples':[]}
    args=['ffmpeg','-xerror','-v','error','-threads','4','-i',path,'-map','0:v:0','-an',
        '-vf',f'crop=576:16:{width//2}:40,scale=18:1:flags=area,format=gray',
        '-fps_mode','passthrough','-f','rawvideo','-']
    with sp.Popen(args,stdout=sp.PIPE) as proc:
        prev=None
        while True:
            row=proc.stdout.read(18)
            if not row:
                break
            if len(row)!=18:
                raise ValueError('Incomplete frame')
            idx=result['decoded']
            result['decoded']+=1
            n=decode(row)
            if n is None:
                result['unreadable']+=1
            elif n==idx:
                result['matched']+=1
            if n is not None and prev is not None:
                result['repeated']+=int(n==prev)
                result['skippedIds']+=max(0,n-prev-1)
                result['backward']+=int(n<prev)
            if n!=idx and len(result['examples'])<20:
                result['examples'].append({'position':idx,'clock':n})
            prev=n
        if proc.wait():
            raise RuntimeError('FFmpeg decoding failed')
    result['pass']=result['expected']==result['decoded']==result['matched']==len(pts) and not errors
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export',type=Path)
    summary=audit(str(parser.parse_args().export.resolve()))
    print(json.dumps(summary,indent=2))
    raise SystemExit(0 if summary['pass'] else 1)
