#!/usr/bin/env bash
# Synthesised sounds for the fight (pattern from The Wait). Never overwrites an existing file, so real recordings win
# (delete a file to regenerate it). Run: npm run sounds
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p assets/sounds
make() { # name seconds expression [filter]
  local out="assets/sounds/$1.mp3"
  if [[ -f "$out" ]]; then echo "skip $out"; return; fi
  ffmpeg -loglevel error -f lavfi -i "aevalsrc='$3':d=$2:s=44100" -af "${4:-anull}" -ac 1 -b:a 96k "$out"
  echo "made $out"
}
# beds: the void (a cold low wind while it sleeps), the star awake (a violet drone that loops), and the star reborn
make void 12 '0.25*(random(0)*2-1)*(0.6+0.4*sin(2*PI*t/6))' 'lowpass=f=260,highpass=f=40'
make star_bed 12 '0.32*sin(2*PI*41.25*t)+0.2*sin(2*PI*55*t+sin(2*PI*0.25*t))+0.1*sin(2*PI*82.5*t)*sin(2*PI*0.5*t)+0.06*(random(0)*2-1)' 'lowpass=f=700'
make star_gold 12 '0.16*sin(2*PI*220*t)+0.13*sin(2*PI*277.18*t)+0.12*sin(2*PI*329.63*t)+0.08*sin(2*PI*440*t)*(0.6+0.4*sin(2*PI*0.5*t))' 'lowpass=f=3000'
# waking and temper
make wake 2.5 '0.7*sin(2*PI*(30+40*t)*t)*min(1,t*3)*exp(-0.6*t)+0.25*(random(0)*2-1)*exp(-2*t)' 'lowpass=f=900'
make roar 2 '0.6*sin(2*PI*(55+25*sin(2*PI*3*t))*t)*min(1,t*5)*exp(-0.8*t)+0.35*(random(0)*2-1)*exp(-1.5*t)' 'lowpass=f=1100'
# its attacks
make telegraph 1.2 '0.45*sin(2*PI*(90+160*t)*t)*min(1,t*4)' 'tremolo=f=11:d=0.7,afade=t=out:st=1.0:d=0.2'
make grab 0.8 '0.7*sin(2*PI*(120-80*t)*t)*exp(-3*t)+0.4*(random(0)*2-1)*exp(-6*t)' 'lowpass=f=1500'
make snap 0.5 '0.7*(random(0)*2-1)*exp(-14*t)+0.4*sin(2*PI*900*t)*exp(-10*t)' 'highpass=f=300'
make inhale 3.5 '0.5*(random(0)*2-1)*min(1,t/2.5)*(1-max(0,t-3)/0.5)' 'lowpass=f=600,highpass=f=80'
make flare 0.9 '0.5*(random(0)*2-1)*exp(-4*t)+0.4*sin(2*PI*(600-400*t)*t)*exp(-5*t)' 'lowpass=f=2500'
make blind 1.6 '0.5*(random(0)*2-1)*sin(PI*t/1.6)+0.3*sin(2*PI*1800*t)*exp(-2*t)' 'highpass=f=1200'
# the rift and your guns
make core_open 1 '0.5*sin(2*PI*(200+300*t)*t)*exp(-2*t)+0.3*sin(2*PI*(300+450*t)*t)*exp(-2*t)'
make core_hit 0.25 '0.8*sin(2*PI*(700-500*t)*t)*exp(-14*t)+0.3*(random(0)*2-1)*exp(-30*t)'
make bounce 0.2 '0.35*sin(2*PI*1500*t)*exp(-25*t)+0.2*sin(2*PI*2300*t)*exp(-30*t)'
make warn 0.6 '0.3*sin(2*PI*880*t)*lt(t,0.15)+0.3*sin(2*PI*880*t)*gt(t,0.3)*lt(t,0.45)'
make launch 3 '0.4*(random(0)*2-1)*min(1,t)*exp(-0.6*t)+0.3*sin(2*PI*(80+120*t)*t)*min(1,t*2)*exp(-0.5*t)' 'lowpass=f=1800'
make won 4 '0.25*sin(2*PI*261.63*t)*min(1,t*4)+0.22*sin(2*PI*329.63*t)*min(1,max(0,t-0.4)*4)+0.2*sin(2*PI*392*t)*min(1,max(0,t-0.8)*4)+0.18*sin(2*PI*523.25*t)*min(1,max(0,t-1.2)*4)' 'afade=t=out:st=3:d=1'
