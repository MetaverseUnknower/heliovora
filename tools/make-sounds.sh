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
# the fighter (playtest: "sound effects for the fighter")
# boost: an afterburner lighting: a low thump, then a roaring rising rumble
make fx_boost 1.4 '0.55*sin(2*PI*(45+60*t)*t)*min(1,t*12)*exp(-0.9*t)+0.45*(random(0)*2-1)*min(1,t*6)*exp(-1.1*t)' 'lowpass=f=1400,highpass=f=35'
# roll: lateral thrusters: two quick hissing puffs and a swish
make fx_roll 0.55 '0.6*(random(0)*2-1)*(exp(-25*t)+exp(-25*max(0,t-0.18))*gt(t,0.18))+0.25*(random(0)*2-1)*sin(PI*t/0.55)' 'bandpass=f=2200:width_type=h:w=1800,volume=2'
# U-turn: reverse thrust and a servo whine bending up and back
make fx_uturn 1.3 '0.4*(random(0)*2-1)*min(1,t*8)*exp(-1.6*t)+0.3*sin(2*PI*(300+500*sin(PI*t/1.3))*t)*sin(PI*t/1.3)' 'lowpass=f=3000,highpass=f=60'
# hit: a shot striking the crust: a short hard knock
make fx_hit 0.18 '0.7*sin(2*PI*(420-300*t)*t)*exp(-28*t)+0.4*(random(0)*2-1)*exp(-45*t)' 'lowpass=f=4000'
# critical hit: into the open rift: a crunch and a bright two-note chime
make fx_crit 0.5 '0.45*sin(2*PI*(260-200*t)*t)*exp(-16*t)+0.3*(random(0)*2-1)*exp(-30*t)+0.25*sin(2*PI*1318*t)*exp(-7*t)+0.25*sin(2*PI*1975*t)*exp(-9*t)*gt(t,0.05)'
# hurt: something hit you: a dull clang through the hull
make fx_hurt 0.45 '0.6*sin(2*PI*140*t)*exp(-9*t)+0.35*sin(2*PI*377*t)*exp(-12*t)+0.4*(random(0)*2-1)*exp(-20*t)' 'lowpass=f=2000'
# too close to the star: a loop of crackling, sizzling burn
make fx_burn 3 '0.5*(random(0)*2-1)*(0.5+0.5*gt(random(1),0.93))*(0.7+0.3*sin(2*PI*7*t))' 'highpass=f=900,lowpass=f=6000'
# low hull: critical systems: a loop of a two-tone alarm beep
make fx_lowhp 1 '0.32*sin(2*PI*988*t)*lt(t,0.12)+0.32*sin(2*PI*740*t)*gt(t,0.18)*lt(t,0.3)'
# thrusters (playtest: "SFX for normal boosters firing in any direction"): loops for the main engines and the
# manoeuvring jets (their volume follows the thrust), and a puff when a jet kicks in
make fx_thrust 2 '0.5*(random(0)*2-1)*(0.85+0.15*sin(2*PI*3*t))+0.25*sin(2*PI*55*t)+0.15*sin(2*PI*82*t)' 'lowpass=f=420,highpass=f=30'
make fx_rcs 2 '0.6*(random(0)*2-1)*(0.9+0.1*sin(2*PI*5*t))' 'bandpass=f=3200:width_type=h:w=2600,volume=1.6'
make fx_puff 0.22 '0.8*(random(0)*2-1)*exp(-18*t)' 'bandpass=f=2400:width_type=h:w=2400,volume=1.8'
# the carrier (playtest: "that starship should be seen leaving after we deploy"): its engines swelling for six
# seconds, then the jump's boom; and jumping back in: a boom that sucks in
make fx_depart 6.8 '(0.45*(random(0)*2-1)*min(1,t/4)+0.5*sin(2*PI*(38+14*t)*t)*min(1,t/3))*lt(t,6)+0.95*(random(0)*2-1)*gt(t,5.95)*exp(-5*(t-5.95))' 'lowpass=f=900,highpass=f=25'
make fx_arrive 1.4 '0.9*(random(0)*2-1)*exp(-5*t)+0.5*sin(2*PI*(160-100*t)*t)*exp(-3*t)' 'lowpass=f=1200,highpass=f=25'
# a fighter flying into the star (playtest: "a dramatic explosion when a player hits the sun"): a crack, a deep boom,
# and a long rolling fire-roar dying away
make fx_explode 4.5 '0.9*(random(0)*2-1)*exp(-9*t)+0.8*sin(2*PI*(55-30*t)*t)*exp(-1.6*t)+0.5*(random(0)*2-1)*exp(-0.9*t)*(0.6+0.4*sin(2*PI*5*t))' 'lowpass=f=1800,highpass=f=25,volume=1.4'
