"""Check the entire MP4 presentation timeline and optionally every embedded frame ID."""
import subprocess as sp, json, sys, glob, hashlib
def verify(path,w,fps,clock):
    probe=json.loads(sp.check_output(['ffprobe','-v','error','-select_streams','v:0','-show_streams','-show_entries','packet=pts_time,duration_time','-of','json',path]))
    stream=probe['streams'][0]
    timeline=sorted(float(x['pts_time']) for x in probe['packets'])
    drift=max(abs(t-i/fps) for i,t in enumerate(timeline))
    assert (stream['width'],stream['height'])==(w,w*9//16)
    assert stream['avg_frame_rate']==f'{fps}/1' and len(timeline)==fps*110 and drift<.000002
    print(path,len(timeline),'PTS OK',hashlib.sha256(open(path,'rb').read()).hexdigest(),flush=True)
    if clock:
        proc=sp.Popen(['ffmpeg','-xerror','-v','error','-threads','5','-i',path,'-vf',f'crop=512:2:{w//2}:48,extractplanes=y','-fps_mode','passthrough','-f','rawvideo','-'],stdout=sp.PIPE)
        for i in range(len(timeline)):
            row=proc.stdout.read(1024)
            got=sum((v>128)<<(15-j) for j,v in enumerate(row[16:512:32]))
            assert len(row)==1024 and got==i,(i,got)
            if i%1000==0:print(i,flush=True)
        assert proc.wait()==0
        print('All clock IDs OK',flush=True)
if __name__=='__main__':
    for tag,w,fps in [('Universal',1920,30),('2160',3840,60),('4320',7680,120)]:
        verify(glob.glob('VEBL_'+tag+'*.mp4')[0],w,fps,fps>30 and '--clock' in sys.argv)
