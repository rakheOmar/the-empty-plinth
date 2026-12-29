import argparse
import numpy as np
import subprocess
import pathlib
import re
import json
import wave

parser=argparse.ArgumentParser()
parser.add_argument('project', type=pathlib.Path)
args=parser.parse_args()
d=pathlib.Path(__file__).parent
project=args.project

def dec(p,sr=48000,channels=2):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-v','error','-i',str(p),'-f','f32le','-ac',str(channels),'-ar',str(sr),'-']),dtype=np.float32).reshape(-1,channels)

def db(a):
    return float(20*np.log10(max(a,1e-12)))

def metrics(a):
    return {'peak_dbfs':db(np.max(np.abs(a))),'rms_dbfs':db(np.sqrt(np.mean(a*a))),'seconds':len(a)/48000}

def loudness(p):
    r=subprocess.run(['ffmpeg','-hide_banner','-i',str(p),'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
    return float(re.findall(r'\bI:\s*([-\d.]+) LUFS',r)[-1])

wav=dec(d/'tension.wav',32000,1)[:,0]
mp3=dec(d/'tension.mp3',32000,1)[:,0]
assert wav.shape==mp3.shape
stats={'tension_duration_seconds':len(mp3)/32000,'bytes':(d/'tension.mp3').stat().st_size,
       'master_rms_dbfs':db(np.sqrt(np.mean(wav**2))), 'encoded_rms_dbfs':db(np.sqrt(np.mean(mp3**2))),
       'encoded_peak_dbfs':db(np.max(np.abs(mp3))), 'encoded_lufs_integrated':loudness(d/'tension.mp3'),
       'decoded_master_correlation':float(np.corrcoef(wav,mp3)[0,1]),
       'seam_delta':float(abs(mp3[0]-mp3[-1])), 'interior_delta_p99_9':float(np.percentile(abs(np.diff(mp3)),99.9)),
       'first_last_100ms_rms_delta_db':db(np.sqrt(np.mean(mp3[:3200]**2)))-db(np.sqrt(np.mean(mp3[-3200:]**2)))}

ambient=dec(project/'public/audio/ambience.mp3')
score=dec(d/'tension.mp3')
t=np.arange(48000*12)/48000
roomgain=np.interp(t,[0,1.8,2,2.75,8.2,8.95,12],[.0001,.22,.22,.16,.16,.22,.22])
scoregain=np.interp(t,[0,2.8,4.2,8.2,9,12],[0,0,.095,.095,0,0])
base=ambient[:len(t)]*roomgain[:,None]
scoremix=np.zeros_like(base)
shift=int(2.8*48000)
scoremix[shift:]=score[:len(t)-shift]*scoregain[shift:,None]
for cue,at,level in [('send',2,.26),('reply',8.2,.24)]:
    a=dec(project/'public/audio'/f'{cue}.mp3')
    i=int(at*48000)
    base[i:i+len(a)]+=a*level
mixed=base+scoremix
for name,a in [('scene-room-only',base),('scene-with-original-tension',mixed)]:
    target=d/f'{name}.wav'
    with wave.open(str(target),'wb') as f:
        f.setnchannels(2); f.setsampwidth(2); f.setframerate(48000); f.writeframes(np.round(a*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(target),'-codec:a','libmp3lame','-b:a','112k',str(d/f'{name}.mp3')],check=True)
    stats[name]={**metrics(a),'lufs_integrated':loudness(d/f'{name}.mp3')}
    target.unlink()
wait=slice(5*48000,7*48000)
stats['steady_wait_room_only']=metrics(base[wait])
stats['steady_wait_score_only']=metrics(scoremix[wait])
stats['steady_wait_with_score']=metrics(mixed[wait])
(d/'MEASUREMENTS.json').write_text(json.dumps(stats,indent=2)+'\n')
print(json.dumps(stats,indent=2))
