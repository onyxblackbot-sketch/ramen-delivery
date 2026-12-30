export class Sound {
  muted=false
  init() {
    if(!this.ctx){
      this.ctx=new AudioContext()
      const c=this.ctx
      this.out=c.createGain();this.out.gain.value=this.muted?0:.28;this.out.connect(c.destination)
      this.motor=c.createOscillator();this.motor.type='triangle';this.gas=c.createGain()
      this.gas.gain.value=0;this.motor.connect(this.gas).connect(this.out);this.motor.start()
      this.noise=c.createBuffer(1,c.sampleRate,c.sampleRate)
      const data=this.noise.getChannelData(0)
      for(let i=0;i<data.length;i++) data[i]=Math.random()*2-1
    }
    if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{})
  }
  mute(){this.muted=!this.muted;if(this.out)this.out.gain.setTargetAtTime(this.muted?0:.28,this.ctx.currentTime,.02)}
  engine(speed){if(!this.ctx)return;const t=this.ctx.currentTime;this.motor.frequency.setTargetAtTime(33+speed*2.6,t,.08);this.gas.gain.setTargetAtTime(speed?.11:0,t,.08)}
  note(from,to,len,vol=.3,wave='sine',delay=0){
    if(!this.ctx)return
    const c=this.ctx,t=c.currentTime+delay,g=c.createGain()
    let src
    if(wave==='noise'){
      src=c.createBufferSource();src.buffer=this.noise
      const f=c.createBiquadFilter();f.type='bandpass';f.frequency.setValueAtTime(from,t);f.frequency.exponentialRampToValueAtTime(to,t+len);src.connect(f).connect(g);src.onended=()=>{f.disconnect();g.disconnect()}
    }else{
      src=c.createOscillator();src.type=wave;src.frequency.setValueAtTime(from,t);src.frequency.exponentialRampToValueAtTime(to,t+len);src.connect(g);src.onended=()=>g.disconnect()
    }
    g.connect(this.out);g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.001,t+len);src.start(t);src.stop(t+len+.02)
  }
  play(id){
    const [type,detail]=id.split(':')
    if(type==='slosh'){this.note(1500,380,.22,.33,'noise');this.note(560,260,.11,.12)}
    if(type==='bump')this.note(110,32,.2,.8,'triangle')
    if(type==='near')this.note(530,3200,.23,.55,'noise')
    if(type==='crash'){this.note(1700,55,.45,1,'noise');this.note(110,22,.35,.7,'sawtooth')}
    if(type==='pick'){this.note(660,830,.13);this.note(990,1320,.23,.3,'sine',.08)}
    if(type==='warn'){const f=detail==='shark'?147:detail==='ufo'?570:220;this.note(f,f*1.33,.17,.24,'triangle');this.note(f,f*1.5,.22,.2,'triangle',.19)}
    if(type==='beam')this.note(350,1400,.42,.2,'sawtooth')
    if(type==='jump')this.note(185,770,.28,.34,'triangle')
    if(type==='duck')this.note(1700,260,.25,.35,'noise')
    if(type==='honk'){this.note(423,326,.16,.45,'sawtooth');this.note(391,311,.21,.36,'sawtooth',.18)}
    if(type==='tap'||type==='grab')this.note(230,90,.09,.43,'square')
    if(type==='stomp')this.note(72,23,.21,.85,'triangle')
    if(type==='land'||type==='splashdown')this.note(250,72,.13,.36,'noise')
    if(type==='splat'){this.note(1800,85,.66,.91,'noise');this.note(210,42,.7,.65,'sawtooth')}
    if(['vault','under','escaped','repelled','recovered'].includes(type)){
      this.note(659,784,.12,.35);this.note(988,1319,.18,.4,'triangle',.09)
    }
    if(type==='arrival')[523,659,784,1046].forEach((f,i)=>this.note(f,f,.36,.33,'sine',i*.12))
  }
}
