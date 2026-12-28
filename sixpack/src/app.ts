import { LitElement, html, nothing } from 'lit';
import QRCode from 'qrcode';
import { avatars, colors, games, isPlayableCard, maxTargetHits, runtimeCards, tally, targetSeconds, timelineSlots, type Card, type Entry, type GameState, type Player } from './engine';
import { demo } from './demo';
import { activateTv, connect, fetchCatalog } from './transport';
import { clipResult, clipSteps, type ClipGuess } from './clips';
import { LocalFilmProvider } from './film';
import { LocalMusicProvider, matchesMusicCategory, musicCategories } from './music';
import { ShowSound } from './sound';
import './style.css';

const params = new URLSearchParams(location.search);
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), x => x.toString(16).padStart(2, '0')).join('');
const roomCode = () => token().slice(0, 9).toUpperCase();
const urlFor = (mode: string, room: string) => {
  const url = new URL(location.pathname, location.origin);
  url.searchParams.set(mode, room);
  return url.href;
};
const shuffle = <T>(values: T[]): T[] => values.map(value => ({ value, order: Math.random() })).sort((a,b) => a.order-b.order).map(x => x.value);
const isConfigured = !!(import.meta.env.VITE_SUPABASE_URL && (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || import.meta.env.VITE_SUPABASE_ANON_KEY));
const initial = (): GameState => ({phase:'lobby',players:[],lead:'',round:0,until:0,starts:0,showUntil:0,duration:120,mode:'mix',teams:'solo',teamPoints:[0,0],submitted:[],choices:[],available:[]});
const playerFrom = (id: string, name: string, avatar: string, color: string): Player => ({id,name,avatar,color,points:0,team:0,joker:true});
type Message = Record<string, any>;

class Sixpack extends LitElement {
  protected createRenderRoot() { return this; }
  private screen = params.has('activate') ? 'activate' : params.has('join') ? 'phone' : params.has('simulate') ? 'sim' : params.has('solo') ? 'solo' : params.has('host') ? 'host' : params.has('tv') ? 'tv' : 'home';
  private code = (params.get('activate') || params.get('join') || params.get('host') || params.get('tv') || (['sim','solo'].includes(this.screen) ? 'SIM' + roomCode().slice(0,7) : '')).toUpperCase();
  private soloDevice = this.screen === 'solo';
  private mobileHost = this.screen === 'host' || this.soloDevice;
  private tv = this.mobileHost || this.screen === 'tv' || this.screen === 'sim';
  private local = this.code.startsWith('SIM');
  private playerId = '';
  private secret = '';
  private state = initial();
  private session?: ReturnType<typeof connect>;
  private catalog: Card[] = this.local ? demo : [];
  private used = new Set<string>();
  private current?: Card;
  private entries: Record<string, Entry> = {};
  private firstEntries: Record<string, Entry> = {};
  private voteAuthors: string[] = [];
  private privateWord = '';
  private hiddenActor = '';
  private ownBallot = -1;
  private previous = '';
  private qr = '';
  private connected = false;
  private keyRequired = false;
  private organizerKey = '';
  private activationLink = '';
  private activationQr = '';
  private activating = false;
  private bots = false;
  private autoSimulation = false;
  private get stepByStep() { return this.bots && !this.autoSimulation; }
  private wantsJoin = false;
  private name = '';
  private avatar = avatars[0];
  private color = colors[0];
  private selected: number[] = [];
  private boost = false;
  private stake = 25;
  private pace = 1;
  private lastTick = 0;
  private stopAt = 0;
  private targets?: {round:number; until:number; index:number; hits:number};
  private targetTimer = 0;
  private clock = window.setInterval(() => this.tick(), 200);
  private sound = this.tv ? new ShowSound() : undefined;
  private music = this.tv ? new LocalMusicProvider() : undefined;
  private musicLog = '';
  private films = this.tv ? new LocalFilmProvider() : undefined;
  private filmLog = '';
  private clipError = '';
  private clipOffsets: Record<string,number> = {};
  private clipGuesses: Record<string,ClipGuess[]> = {};
  private musicCategory = '';
  private trackIds: string[] = [];
  private message = '';
  private settings = { duration:120, mode:'', teams:'solo' };
  private voice = false;
  private lastHello = 0;
  private lastBotKey = '';
  private partyCards: Card[] = [];
  private wakeLock?: WakeLockSentinel;
  private visibilityChanged = () => { if (!document.hidden) void this.keepHostAwake(); };

  connectedCallback() {
    super.connectedCallback();
    if (!this.code || this.screen==='activate') return;
    if (this.tv && !this.local && !sessionStorage.getItem('six-tv-ready-'+this.code)) this.keyRequired=true;
    if (this.mobileHost) document.addEventListener('visibilitychange',this.visibilityChanged);
    this.openSession();
  }
  private async keepHostAwake() {
    if (!this.mobileHost || document.hidden || !navigator.wakeLock || (this.wakeLock && !this.wakeLock.released)) return;
    if (this.state.phase==='lobby' || this.state.phase==='final') return;
    try { this.wakeLock=await navigator.wakeLock.request('screen'); } catch { /* continue on browsers without screen wake permission */ }
  }
  private openSession() {
    this.session?.close();
    if (this.tv && this.local) this.refreshAvailable();
    if (this.tv) {
      this.secret = sessionStorage.getItem('six-tv-'+this.code) || token();
      sessionStorage.setItem('six-tv-'+this.code,this.secret);
      if (!this.local && !this.mobileHost && !this.activationLink) void this.prepareActivation();
      if (!this.local) {
        try {
          const saved = JSON.parse(sessionStorage.getItem('six-save-'+this.code) || 'null');
          if (saved) {
            this.state = saved.state; this.current = saved.current; this.entries = saved.entries || {};
            this.firstEntries = saved.firstEntries || {}; this.used = new Set(saved.used); this.voteAuthors = saved.voteAuthors || [];this.hiddenActor=saved.hiddenActor || '';this.partyCards=saved.partyCards || [];this.clipGuesses=saved.clipGuesses || {};
          }
        } catch { /* start with an empty room if browser storage was cleared */ }
      }
      if (!this.soloDevice) void QRCode.toDataURL(urlFor('join', this.code), { width:280,margin:2 }).then(qr => {this.qr=qr;this.requestUpdate();});
    } else {
      this.secret = sessionStorage.getItem('six-token-'+this.code) || token();
      sessionStorage.setItem('six-token-'+this.code,this.secret);
    }
    if (this.mobileHost || !this.tv) this.loadPlayerProfile();
    if (this.soloDevice) {
      this.state.players=[playerFrom(this.playerId,'Du',avatars.includes(this.avatar)?this.avatar:avatars[0],colors.includes(this.color)?this.color:colors[0])];
      this.state.lead=this.playerId;
    }
    this.session = connect(this.code,this.secret,m => this.receive(m), online => {
      this.connected=online;
      if (online && this.tv) {
        this.keyRequired=false;this.organizerKey='';
        if (!this.local) sessionStorage.setItem('six-tv-ready-'+this.code,'1');
        this.publish();if (!this.local) void this.loadCatalog();
      }
      if (online && !this.tv && this.wantsJoin) this.hello();
      this.requestUpdate();
    },this.tv,this.organizerKey);
    if (this.screen === 'sim') {
      this.bots = true;
      ['Mika','Jule','Sam','Alex','Kim','Robin'].forEach((name,i) => this.state.players.push(playerFrom('bot'+i,name,avatars[i],colors[i])));
      this.state.lead='bot0';
      this.refreshAvailable();
      this.publish();
    }
  }
  private loadPlayerProfile() {
    const key=(this.mobileHost ? 'six-host-id-' : 'six-id-')+this.code;
    this.playerId=sessionStorage.getItem(key) || token().slice(0,24);
    sessionStorage.setItem(key,this.playerId);
    const profile=localStorage.getItem('six-profile');
    if (profile) {
      try { const p=JSON.parse(profile); this.name=p.name;this.avatar=p.avatar;this.color=p.color; } catch { /* ignore stale profile */ }
    }
    this.wantsJoin=sessionStorage.getItem('six-joined-'+this.code)==='1';
  }
  private async prepareActivation() {
    if (!crypto.subtle) return;
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(this.secret));
    const hash=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
    this.activationLink=urlFor('activate',this.code)+'#tv='+hash;
    this.activationQr=await QRCode.toDataURL(this.activationLink,{width:320,margin:4});
    this.requestUpdate();
  }
  private readOrganizer(event: SubmitEvent): string | undefined {
    event.preventDefault();
    const key=String(new FormData(event.currentTarget as HTMLFormElement).get('organizer')).replace(/\s/g,'').toLowerCase();
    if (/^[a-f0-9]{64}$/.test(key)) return key;
    this.message='Füge den vollständigen Veranstalterschlüssel ein.';
    this.requestUpdate();
  }
  private async activateFromPhone(event: SubmitEvent) {
    const key=this.readOrganizer(event);
    if (!key || this.activating) return;
    const hash=new URLSearchParams(location.hash.slice(1)).get('tv') || '';
    if (!/^[a-f0-9]{64}$/.test(hash) || !/^[A-Z0-9]{4,12}$/.test(this.code)) {
      this.message='Der Freischaltlink ist ungültig. Scanne den QR-Code am Fernseher erneut.';
      this.requestUpdate();return;
    }
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),10000);
    this.activating=true;this.message='Fernseher wird freigeschaltet …';this.requestUpdate();
    try {
      await activateTv(this.code,hash,key,controller.signal);
      this.message='TV-Raum freigeschaltet. Auf dem Fernseher erscheint jetzt der QR-Code für die Gäste.';
    } catch (error) {
      this.message=error instanceof Error && error.name!=='AbortError' && error.message!=='Failed to fetch'
        ? error.message : 'Keine Verbindung zur Spielshow. Prüfe das Internet und versuche es erneut.';
    } finally {
      clearTimeout(timeout);this.activating=false;this.requestUpdate();
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this.clock);
    clearTimeout(this.targetTimer);
    this.session?.close();
    document.removeEventListener('visibilitychange',this.visibilityChanged);
    void this.wakeLock?.release();
  }
  private async loadCatalog() {
    try {
      this.catalog = (await fetchCatalog<Card>(this.code,this.secret)).map(card=>card.game==='vote' && /^wer (würde|könnte)/i.test(card.prompt) ? {...card,game:'likely'} : card);
      this.message = this.catalog.length ? '' : 'Der Fragenkatalog fehlt. Bitte zuerst den SQL-Seed importieren.';
      this.refreshAvailable(); this.publish();
    } catch { this.message='Fragenkatalog nicht erreichbar. Die App versucht es erneut.'; this.requestUpdate(); }
  }
  private refreshAvailable() {
    this.state.available = [...new Set([...this.catalog,...this.partyCards,...runtimeCards()].filter(c=>isPlayableCard(c) && !c.clip).map(c=>c.game))];
    const tracks = this.music?.remainingTracks.filter(track =>
      !this.musicCategory || matchesMusicCategory(track, this.musicCategory)) ?? [];
    const years = new Set(tracks.flatMap(track => track.year === undefined ? [] : [track.year]));
    if (tracks.length) this.state.available.push('music-buzz','clip-song');
    if (this.films?.remainingTracks.length) this.state.available.push('clip-film');
    if (tracks.some(track => track.artist)) this.state.available.push('music-title');
    this.state.musicCount=tracks.filter(track=>track.year!==undefined).length;
    if (this.state.musicCount >= (this.state.timeline?.length ? 1 : 2)) this.state.available.push('music-line');
    if (years.size) this.state.available.push('music-year');
    if (years.size >= 2) this.state.available.push('music-earlier');
    if (years.size >= 3) this.state.available.push('music-order');
  }
  private publish() {
    if (!this.tv) return;
    this.state.hostOnPhone=this.mobileHost;
    this.session?.send({type:'state',state:this.state});
    if (!this.local) {
      try { sessionStorage.setItem('six-save-'+this.code,JSON.stringify({state:this.state,current:this.current,entries:this.entries,firstEntries:this.firstEntries,used:[...this.used],voteAuthors:this.voteAuthors,hiddenActor:this.hiddenActor,partyCards:this.partyCards,clipGuesses:this.clipGuesses})); } catch { /* room continues if storage is full */ }
    }
    this.requestUpdate();
  }
  private unlock() {
    void this.sound?.enable();
    void this.music?.unlock().catch((error: Error) => {
      this.musicLog = error.message;
      this.requestUpdate();
    });
  }
  private hello() {
    this.lastHello=Date.now();
    this.session?.send({type:'hello',id:this.playerId,token:this.secret,name:this.name,avatar:this.avatar,color:this.color});
  }
  private receive(m: Message) {
    if (this.tv) {
      if (this.mobileHost && m.id===this.playerId) return;
      if (m.type==='transport-error') {
        if (this.keyRequired && !this.organizerKey && String(m.message).includes('Veranstalterschlüssel')) return;
        this.message=String(m.message || 'Raumverbindung unterbrochen.');
        if (!this.connected && !this.local) {
          this.keyRequired=true;
          sessionStorage.removeItem('six-tv-ready-'+this.code);
        }
        this.requestUpdate();return;
      }
      if (m.type==='hello' && typeof m.id==='string' && typeof m.name==='string' && m.name.trim()) {
        const profile = {name:m.name.trim().slice(0,24),avatar:avatars.includes(m.avatar)?m.avatar:avatars[0],color:colors.includes(m.color)?m.color:colors[0]};
        const existing = this.state.players.find(p=>p.id===m.id);
        if (!existing && this.state.phase==='lobby' && this.state.players.length<12) {
          this.state.players.push(playerFrom(m.id,profile.name,profile.avatar,profile.color));
          this.state.lead ||= m.id;
        }
        if (existing && this.state.phase==='lobby') Object.assign(existing,profile);
        if (!existing && !this.state.players.some(p=>p.id===m.id)) {
          this.session?.send({type:'private',id:m.id,notice:'Der Raum ist voll oder die Show läuft bereits.'});
        }
        this.publish(); this.sendWord(m.id);
      }
      if (m.type==='action') this.action(m.id,m.cmd,m);
      return;
    }
    if (m.type==='state') {
      const next = m.state as GameState;
      if (!next?.players) return;
      this.state=next;
      const key=this.state.round+':'+this.state.phase;
      if (key!==this.previous) {
        this.previous=key;
        this.selected=[]; this.boost=false; this.stake=25; this.stopAt=0; this.ownBallot=-1;
        if (next.phase==='ready' || next.phase==='reveal') this.privateWord='';
      }
    }
    if (m.type==='transport-error') this.message=String(m.message || 'Raumverbindung unterbrochen.');
    if (m.type==='private' && m.id===this.playerId) {
      if (m.round===this.state.round) { this.privateWord=m.word || '';this.ownBallot=m.ownBallot ?? -1; }
      this.message=m.notice || '';
    }
    this.requestUpdate();
  }
  private send(cmd: string, extra: Message={}) {
    if (this.tv) this.action(this.mobileHost ? this.playerId : this.state.lead,cmd,{...extra,round:this.state.round});
    else this.session?.send({type:'action',id:this.playerId,token:this.secret,cmd,...extra,round:this.state.round});
  }
  private sendWord(id: string) {
    if (this.state.phase==='vote') {
      const ownBallot=this.voteAuthors.indexOf(id);
      if (this.mobileHost && id===this.playerId) { this.ownBallot=ownBallot;this.requestUpdate(); }
      else this.session?.send({type:'private',id,round:this.state.round,ownBallot});
      return;
    }
    if (!this.current || this.state.phase!=='play') return;
    const input=games[this.current.game]?.[1];
    let word='';
    if (input==='stage' && id===this.state.actor) word=[this.current.prompt,...(this.current.options || []).map(x=>'Verboten: '+x)].join(' · ');
    if (this.current.game==='undercover') word=id===this.hiddenActor ? this.current.options?.[0] || '' : this.current.prompt;
    if (this.mobileHost && id===this.playerId) { this.privateWord=word;this.requestUpdate(); }
    else if (word) this.session?.send({type:'private',id,round:this.state.round,word});
  }
  private action(id: string, cmd: string, m: Message) {
    const p = this.state.players.find(p=>p.id===id);
    if (!p) return;
    if (cmd==='personal' && this.state.phase==='lobby') {
      const fields=[m.quote,m.truth1,m.truth2,m.lie].map(value=>typeof value==='string'?value.trim().slice(0,120):'');
      this.partyCards=this.partyCards.filter(card=>!card.id.endsWith('-'+id));
      if (fields[0]) this.partyCards.push({id:'quote-'+id,game:'quote',prompt:'„'+fields[0]+'“',answer:id});
      if (fields.slice(1).every(Boolean) && new Set(fields.slice(1)).size===3) {
        const options=shuffle(fields.slice(1));
        this.partyCards.push({id:'truths-'+id,game:'truths',prompt:'Welche Aussage von '+p.name+' ist erfunden?',options,answer:options.indexOf(fields[3])});
      }
      this.refreshAvailable();this.publish();return;
    }
    if (cmd==='favorite' && this.state.phase==='final' && !p.favorite && typeof m.value==='string' && m.value in games) {
      p.favorite=m.value; this.publish(); return;
    }
    if (cmd==='answer' && this.current?.clip && this.state.phase==='play') {
      const stage=this.state.clipStage;
      if (stage===undefined || stage!==m.stage || this.state.round!==m.round || (!this.stepByStep && Date.now()>this.state.until) || this.state.submitted.includes(id)) return;
      const text=typeof m.value==='string' ? m.value.trim().slice(0,180) : '';
      if (!text) return;
      (this.clipGuesses[id] ||= []).push({stage,text});
      this.state.submitted.push(id);
      if (this.state.mode==='solo' && clipResult([{stage,text}],this.current.clip.aliases).points>0) this.resolve();
      else this.publish();
      return;
    }
    if (cmd==='answer' && ['play','vote'].includes(this.state.phase) && m.round===this.state.round && !this.entries[id] && (this.stepByStep || Date.now()<=this.state.until)) {
      const input=games[this.current?.game || '']?.[1];
      const value=typeof m.value==='string' ? m.value.trim().slice(0,180) : '';
      if (!value) return;
      if (this.state.phase==='vote' && (!this.state.choices[Number(value)] || this.voteAuthors[Number(value)]===id)) return;
      if (this.state.phase==='play') {
        if (input==='stage') return;
        if (input==='target' && (!/^\d+$/.test(value) || Number(value)>maxTargetHits)) return;
        if (input==='person' && !this.state.players.some(p=>p.id===value)) return;
        if (input==='choice' && !this.state.card?.options?.[Number(value)]) return;
        if ((input==='number' || input==='stop') && (!Number.isFinite(Number(value)) || (input==='stop' && (Number(value)<0 || Number(value)>25000)))) return;
      }
      const requestedStake=[25,50,100].includes(Number(m.stake)) ? Number(m.stake) : 25;
      this.entries[id]={value,at:Date.now(),boost:!!m.boost && p.joker,stake:Math.min(p.points,requestedStake)};
      if (this.entries[id].boost) p.joker=false;
      this.state.submitted=Object.keys(this.entries); this.publish();
      if (this.state.submitted.length>=this.state.players.length && (this.state.mode==='solo' || !['reflex','stage'].includes(input))) this.resolve();
      return;
    }
    if (id!==this.state.lead) return;
    if (cmd==='next-solo-clue' && this.state.mode==='solo' && this.current?.clip && this.state.phase==='play' && m.round===this.state.round && m.stage===this.state.clipStage) {
      const stage=this.state.clipStage ?? 0;
      if (stage<clipSteps.length-1) this.startClipStep(stage+1);
      else this.resolve();
      return;
    }
    if (cmd==='skip-clip' && this.current?.clip && this.state.phase==='play' && m.round===this.state.round) this.resolve();
    if (cmd==='repeat-clip' && this.state.phase==='play' && m.round===this.state.round && this.state.replayClip && this.current?.game==='music-line') {
      this.state.replayClip=false;
      this.state.until=Math.max(this.state.until,Date.now()+20000);
      this.playTracks(this.current);
      this.publish();return;
    }
    if (cmd==='start' && this.state.phase==='lobby' && this.state.available.length) {
      const solo=m.mode==='solo';
      if (solo ? this.state.players.length!==1 : this.state.players.length<3) return;
      this.state.duration=[30,60,90,120].includes(Number(m.duration)) ? Number(m.duration) : 120;
      if (m.mode==='music' && !this.state.available.includes('music-line')) return;
      if (m.mode==='clips' && !this.state.available.some(game=>game.startsWith('clip-'))) return;
      this.state.mode=['solo','mix','free','music','clips','nostalgia','adult','family','trivia'].includes(m.mode) ? m.mode : 'mix';
      this.state.teams=!solo && ['fixed','rotate'].includes(m.teams) ? m.teams : 'solo';
      this.state.showUntil=Date.now()+this.state.duration*60000;
      this.state.players.forEach((p,i)=>p.team=i%2);
      this.next(m.game);
    }
    if (cmd==='next' && this.state.phase==='reveal') this.next(m.game);
    if (cmd==='judge' && this.state.phase==='play' && m.round===this.state.round && games[this.current?.game || '']?.[1]==='stage') this.resolve(String(m.value || ''));
    if (cmd==='finish' && this.state.phase==='reveal') this.finish();
    if (cmd==='replay' && this.state.phase==='final') {
      const { players,lead,available }=this.state;
      this.state={...initial(),players:players.map(p=>({...p,points:0,joker:true,favorite:undefined})),lead,available};
      this.used.clear();this.music?.resetHistory();this.films?.resetHistory();this.refreshAvailable();this.publish();
    }
  }
  private next(preferred?: string) {
    const s=this.state;
    const cards=[...this.catalog,...this.partyCards,...runtimeCards(s.round)];
    const eligible = cards.filter(c=>games[c.game] && !c.clip && isPlayableCard(c) && (!c.adult || s.mode==='adult'));
    const musicModes=s.available.filter(x=>x.startsWith('music-'));
    const partyMode=['mix','adult','family'].includes(s.mode);
    const partyRounds=[
      ['target'],
      ['charades'],
      ['likely','vote','personal'],
      ['reflex','stop','stroop','memory'],
      ['target'],
      ['draw','taboo','mission'],
      ['stop','stroop','memory'],
      ['undercover','quote','truths'],
      ['majority','dilemma'],
    ];
    const soloRounds=['target','reflex','stop','target','stroop','memory','target','stop'];
    if (s.mode==='solo' && s.round>=soloRounds.length) { this.finish(); return; }
    const partyGames=partyRounds.flat();
    const triviaGames=['quiz','estimate','boolean','higher','timeline','film','nostalgia','risk','image'];
    const types=partyMode ? partyGames
      : s.mode==='nostalgia' ? ['nostalgia','film','timeline']
      : s.mode==='trivia' ? triviaGames
      : undefined;
    const pool=types ? eligible.filter(c=>types.includes(c.game) && (!partyMode || c.game!=='truths' || c.id.startsWith('truths-'))) : eligible;
    const fresh=pool.filter(c=>!this.used.has(c.id));
    const selectable=fresh.filter(c=>c.game!==this.current?.game);
    const group=partyRounds[s.round%partyRounds.length];
    const byRound=selectable.filter(c=>group.includes(c.game));
    const curated=byRound.filter(c=>c.id.startsWith('party-night-'));
    const adults=curated.filter(c=>c.adult);
    const opening=s.round===2 ? curated.filter(c=>c.game==='likely') : [];
    const requested=s.mode==='free' ? pool.filter(c=>c.game===preferred) : [];
    const musicGame=s.mode==='music' ? 'music-line' : s.mode==='free' && musicModes.includes(preferred || '') ? preferred : '';
    const clipModes=s.available.filter(game=>game.startsWith('clip-'));
    const clipGame=s.mode==='clips' ? clipModes.find(game=>game!==this.current?.game) || clipModes[0]
      : s.mode==='free' && clipModes.includes(preferred || '') ? preferred : undefined;
    let card=clipGame ? this.pickClip(clipGame) : musicGame ? this.pickMusic(musicGame) : undefined;
    const mediaSlot=s.mode==='solo' ? [0,1,4,6].includes(s.round) : partyMode && [0,1,4,6].includes(s.round%partyRounds.length);
    if (mediaSlot) {
      const slot=s.mode==='solo' ? s.round : s.round%partyRounds.length;
      card=this.pickClip(slot===0 || slot===4 ? 'clip-song' : 'clip-film');
    }
    if (s.mode==='solo' && !card) card=cards.find(entry=>entry.game===soloRounds[s.round]);
    if ((s.mode==='clips' || s.mode==='solo') && !card) { this.finish(); return; }
    if (s.mode==='music' && !card) { this.finish(); return; }
    card ||= shuffle(requested.filter(c=>!this.used.has(c.id)))[0] || shuffle(requested)[0];
    if (!card && partyMode) {
      card=shuffle(s.mode==='adult' && adults.length ? adults : opening.length ? opening : curated)[0] || shuffle(byRound)[0];
    }
    const otherCards=selectable.filter(c=>!c.id.startsWith(c.game+'-') || !['target','reflex','stop','stroop','memory'].includes(c.game));
    card ||= shuffle(otherCards)[0] || shuffle(selectable)[0] || shuffle(fresh)[0] || shuffle(pool.filter(c=>c.game!==this.current?.game))[0] || shuffle(pool)[0];
    if (!card) { this.finish(); return; }
    this.current=card; this.used.add(card.id);
    this.entries={}; this.firstEntries={};this.voteAuthors=[];s.submitted=[];s.choices=[];
    this.clipGuesses={};this.clipError='';s.clipStage=undefined;s.clipHints=undefined;
    if (this.mobileHost || this.bots) window.scrollTo(0,0);
    if (this.mobileHost) {
      this.selected=[];this.boost=false;this.stake=25;this.stopAt=0;this.ownBallot=-1;this.privateWord='';
    }
    const {answer: _answer,accepted: _accepted,track: _track,clip: _clip,explanation: _explanation,image: _image,...publicCard}=card;
    const hidden=games[card.game][1]==='stage' || card.game==='undercover';
    s.card=hidden ? {...publicCard,prompt:games[card.game][0],options:undefined} : publicCard;
    this.hiddenActor=card.game==='undercover' ? shuffle(s.players)[0]?.id || '' : '';
    s.actor=games[card.game][1]==='stage' ? s.players[s.round%s.players.length]?.id : undefined;
    if (s.teams==='rotate' && s.round%3===0) shuffle(s.players).forEach((p,i)=>p.team=i%2);
    s.replayClip=card.game==='music-line';
    s.round++; s.phase='ready'; void this.keepHostAwake(); s.until=Date.now()+3500; s.starts=0; s.reveal=undefined;
    this.sound?.effect('start'); if (this.voice) this.sound?.speak(games[card.game][0]+'. '+games[card.game][2]);
    this.publish();
  }
  private pickClip(game: string): Card | undefined {
    const song=game==='clip-song' ? this.music?.pick(1,this.musicCategory || undefined)[0] : undefined;
    const film=game==='clip-film' ? this.films?.pick() : undefined;
    const track=song || film;
    if (!track) return;
    this.refreshAvailable();
    return {
      id:'clip-'+token(),game,prompt:song ? 'Welcher Song ist das?' : 'Welcher Film ist das?',
      answer:track.title,explanation:song?.artist,
      clip:{id:track.id,start:this.clipOffsets[game+':'+track.id] || 0,aliases:[track.title,...(film?.aliases || [])]},
    };
  }
  private async playClipStep(card: Card, stage: number) {
    if (!card.clip || !('id' in card.clip)) return;
    const options={start:card.clip.start,seconds:clipSteps[stage].seconds};
    try {
      await this.updateComplete;
      if (this.current?.id!==card.id || this.state.phase!=='play' || this.state.clipStage!==stage) return;
      if (card.game==='clip-film') {
        const video=this.querySelector<HTMLVideoElement>('video.film-clip');
        if (video) await this.films?.play(card.clip.id,video,options);
      } else {
        await this.music?.play(card.clip.id,options);
      }
    } catch (error) {
      if (this.current?.id!==card.id || this.state.clipStage!==stage || this.state.phase!=='play') return;
      this.clipError=error instanceof Error ? error.message : 'Ausschnitt konnte nicht abgespielt werden.';
      this.requestUpdate();
    }
  }
  private startClipStep(stage: number) {
    if (!this.current) return;
    this.state.clipStage=stage;
    if (this.current.clip && 'clues' in this.current.clip) this.state.clipHints=this.current.clip.clues.slice(0,stage+1);
    this.state.starts=Date.now();
    this.state.until=this.state.starts+1000*clipSteps[stage].window;
    this.state.submitted=[];
    this.publish();
    void this.playClipStep(this.current,stage);
  }
  private pickMusic(game: string): Card | undefined {
    if (!this.music) return;
    if (game==='music-line') return this.pickTimelineTrack();
    const count = game === 'music-order' ? 3 : game === 'music-earlier' ? 2 : 1;
    const tracks = this.music.pick(count, this.musicCategory || undefined, track => {
      if (game === 'music-title') return Boolean(track.artist);
      if (game === 'music-buzz') return true;
      return track.year !== undefined;
    }, count > 1 ? track => track.year : undefined);
    if (!tracks.length) return;
    this.trackIds = tracks.map(track => track.id);
    this.musicLog = '';
    this.refreshAvailable();
    const order=tracks.map((_,i)=>i).sort((a,b)=>Number(tracks[a].year)-Number(tracks[b].year));
    const label=tracks.map((t,i)=>String.fromCharCode(65+i)+' – '+t.artist+' · '+t.title+(t.year?' ('+t.year+')':'')).join(' / ');
    const answer=game==='music-year' ? Number(tracks[0].year) : game==='music-order' ? order.join(',') : game==='music-earlier' ? order[0] : game==='music-buzz' ? tracks[0].title : tracks[0].title+' '+tracks[0].artist;
    return {id:'music-'+token(),game,prompt:games[game][2],options:count>1?tracks.map((_,i)=>'Hörprobe '+String.fromCharCode(65+i)):undefined,answer,explanation:label,duration:count>1?60:40};
  }
  private pickTimelineTrack(): Card | undefined {
    const timeline=this.state.timeline || [];
    const picked=this.music?.pick(timeline.length ? 1 : 2,this.musicCategory || undefined,track=>track.year!==undefined);
    if (!picked?.length) return;
    const target=picked[picked.length-1];
    if (!timeline.length) {
      const anchor=picked[0];
      timeline.push({year:Number(anchor.year),artist:anchor.artist,title:anchor.title});
    }
    this.state.timeline=timeline;
    const track={year:Number(target.year),artist:target.artist,title:target.title};
    const {options,accepted}=timelineSlots(timeline,track.year);
    this.trackIds=[target.id];
    this.musicLog='';
    this.refreshAvailable();
    return {id:'music-'+token(),game:'music-line',prompt:'Wo gehört der Song hin?',options,accepted,track,duration:42};
  }
  private playTracks(card: Card) {
    this.trackIds.forEach((id,i)=>setTimeout(()=>{
      if (this.current?.id!==card.id || this.state.phase!=='play') return;
      void this.music?.play(id, {start: 0, seconds: card.game==='music-line' ? 18 : 10}).catch((error: Error) => {
        this.musicLog = error.message;
        this.requestUpdate();
      });
    },i*11500));
  }
  private play() {
    if (!this.current) return;
    this.state.phase='play';
    if (this.current.clip) { this.startClipStep(0); return; }
    this.state.starts=Date.now()+(this.current.game==='reflex'?2000+Math.random()*4500:0);
    this.state.until=Date.now()+1000*(this.current.duration || (games[this.current.game][1]==='stage'?60:Math.round(40*this.pace)));
    this.publish(); this.state.players.forEach(p=>this.sendWord(p.id));
    if (this.current.game.startsWith('music-')) this.playTracks(this.current);
  }
  private mediaSearchTerms(card: Card): string[] | undefined {
    if (card.game==='clip-film' && typeof card.answer==='string') {
      return [[card.answer,card.explanation,'offizieller Trailer'].filter(Boolean).join(' ')];
    }
    if (card.game==='clip-song' && typeof card.answer==='string') {
      return [[card.answer,card.explanation,'offizielles Musikvideo'].filter(Boolean).join(' ')];
    }
    if (card.track) return [[card.track.title,card.track.artist,'offizielles Musikvideo'].filter(Boolean).join(' ')];
    if (card.game.startsWith('music-')) {
      return this.trackIds.flatMap(id=>{
        const track=this.music?.tracks.find(item=>item.id===id);
        return track ? [[track.title,track.artist,'offizielles Musikvideo'].filter(Boolean).join(' ')] : [];
      });
    }
  }
  private resolve(judge?: string) {
    const c=this.current;
    if (!c) return;
    this.music?.stop();this.films?.stop();
    const s=this.state;
    if (s.phase==='play' && ['funny','bluff'].includes(c.game)) {
      this.firstEntries=this.entries;
      const values=Object.entries(this.entries).map(([id,e])=>({id,value:e.value}));
      if (c.game==='bluff' && c.answer) values.push({id:'',value:String(c.answer)});
      const choices=shuffle(values);
      if (choices.length>1) {
        this.voteAuthors=choices.map(x=>x.id); s.choices=choices.map(x=>x.value);
        this.entries={}; s.submitted=[];s.phase='vote';s.until=Date.now()+25000;this.publish();s.players.forEach(p=>this.sendWord(p.id));return;
      }
    }
    let scored=c;
    if (c.game==='undercover') scored={...c,answer:this.hiddenActor};
    if (c.game==='bluff') scored={...c,answer:this.voteAuthors.indexOf('')};
    const clip=c.clip;
    const clipResults=clip ? Object.entries(this.clipGuesses).map(([id,guesses])=>[id,clipResult(guesses,clip.aliases)] as const) : undefined;
    let awards=clipResults ? Object.fromEntries(clipResults.map(([id,result])=>[id,result.points])) : tally(scored,this.entries,s.starts,s.mode==='solo');
    if (s.phase==='vote' && c.game==='funny') {
      awards=Object.fromEntries(Object.entries(awards).filter(([,n])=>n>0).map(([voter])=>[this.voteAuthors[Number(this.entries[voter].value)],100]));
    }
    if (s.phase==='vote' && c.game==='bluff') {
      for (const e of Object.values(this.entries)) {
        const author=this.voteAuthors[Number(e.value)];
        if (author) awards[author]=(awards[author] || 0)+50;
      }
    }
    if (games[c.game][1]==='stage') awards=judge && s.players.some(p=>p.id===judge) ? Object.fromEntries([...new Set([judge,s.actor])].map(id=>[id,100])) : {};
    if (c.game==='dilemma') awards=Object.fromEntries(Object.keys(this.entries).map(id=>[id,25]));
    if (['quiz','film','nostalgia','boolean'].includes(c.game)) {
      const rate=Object.values(awards).filter(n=>n>0).length/Math.max(1,s.players.length);
      this.pace=rate>=.75 ? Math.max(.65,this.pace-.1) : rate<.35 ? Math.min(1.3,this.pace+.1) : this.pace;
    }
    const finale=s.mode!=='solo' && !this.stepByStep && s.showUntil-Date.now()<120000;
    if (finale && !clip) awards=Object.fromEntries(Object.entries(awards).map(([id,n])=>[id,n*2]));
    s.teamPoints ||= [0,0];
    for (const p of s.players) {
      const previous=p.points;
      p.points=Math.max(0,previous+(awards[p.id]||0));
      if (p.id in awards) {
        awards[p.id]=p.points-previous;
        if (s.teams!=='solo') s.teamPoints[p.team]=Math.max(0,s.teamPoints[p.team]+awards[p.id]);
      }
    }
    if (c.track) {
      this.state.timeline=[...(this.state.timeline || []),c.track].sort((a,b)=>a.year-b.year);
    }
    const winningLines=s.phase==='vote' && c.game==='funny'
      ? s.choices.filter((_,i)=>this.voteAuthors[i] && (awards[this.voteAuthors[i]] || 0)>0) : [];
    const answer=c.track ? c.track.title+' · '+c.track.year : winningLines.length ? winningLines.map(line=>'„'+line+'“').join(' / ')
      : games[c.game][1]==='stage' ? c.prompt
      : c.game==='undercover' ? s.players.find(p=>p.id===this.hiddenActor)?.name || ''
      : c.game==='quote' ? s.players.find(p=>p.id===c.answer)?.name || ''
      : c.game==='timeline' || c.game==='music-order' ? String(c.answer).split(',').map(i=>c.options?.[Number(i)]).join(' → ')
      : c.game==='target' ? 'Zieljagd beendet'
      : c.game==='stop' ? '10 Sekunden'
      : c.game==='reflex' ? 'Der schnellste gültige Start gewinnt.'
      : c.game==='estimate' || c.game==='music-year' ? String(c.answer)
      : c.options && typeof c.answer==='number' ? c.options[c.answer] : c.answer===undefined ? '' : String(c.answer);
    s.reveal={answer,mediaSearchTerms:this.mediaSearchTerms(c),explanation:c.track?.artist || c.explanation || (finale && !clip?'Finalrunde mit doppelten Punkten.':''),awards,responses:clipResults ? Object.fromEntries(clipResults.map(([id,result])=>[id,result.text])) : Object.fromEntries(Object.entries(this.entries).map(([id,e])=>[id,s.phase==='vote' ? s.choices[Number(e.value)] : c.game==='target' ? e.value+' Treffer' : c.game==='stop' ? (Number(e.value)/1000).toFixed(2)+' s' : c.game==='reflex' ? (e.at<s.starts?'Frühstart':(e.at-s.starts)+' ms') : c.options?.[Number(e.value)] ?? s.players.find(p=>p.id===e.value)?.name ?? e.value]))};
    s.phase='reveal';s.until=Date.now()+(c.game==='dilemma' ? 23000 : 12000); this.sound?.effect('reveal'); this.publish();
  }
  private finish() {
    this.state.phase='final';this.state.until=0;
    void this.wakeLock?.release();
    this.sound?.effect('finale'); if (this.voice) this.sound?.speak('Das war SIXPACK! Applaus für eure Runde.');
    try {
      const history=JSON.parse(localStorage.getItem('six-history') || '[]');
      localStorage.setItem('six-history',JSON.stringify([{at:Date.now(),rounds:this.state.round,players:this.state.players.map(({name,points})=>({name,points}))},...history].slice(0,20)));
    } catch { /* browser can block permanent storage */ }
    this.publish();
  }
  private tick() {
    const now=Date.now();
    if (this.tv) {
      const {phase,until,showUntil,mode}=this.state;
      if (this.bots && !this.stepByStep) this.botTick();
      const seconds=Math.ceil((until-now)/1000);
      if ((phase==='ready'||(phase==='play'&&!this.stepByStep)) && seconds>0 && seconds<=3 && this.lastTick!==seconds) this.sound?.effect('tick');
      this.lastTick=seconds;
      if (until && now>=until) {
        if (phase==='ready') this.play();
        if (this.stepByStep) { this.requestUpdate();return; }
        if (phase==='play' && this.current?.clip && (this.state.clipStage ?? 0)<clipSteps.length-1) this.startClipStep((this.state.clipStage ?? 0)+1);
        else if (phase==='play' || phase==='vote') this.resolve();
        if (phase==='reveal' && now>=showUntil) this.finish();
        else if (phase==='reveal' && mode!=='free') this.next();
      }
      if (!this.local && this.connected && !this.catalog.length && now-this.lastHello>10000) {this.lastHello=now;void this.loadCatalog();}
    } else if (this.wantsJoin && !this.state.players.some(p=>p.id===this.playerId) && now-this.lastHello>4000) this.hello();
    if (this.code) this.requestUpdate();
  }
  private advanceSimulation() {
    const {phase,clipStage}=this.state;
    if (!this.stepByStep || (phase!=='play' && phase!=='vote')) return;
    window.scrollTo(0,0);
    this.botTick(true);
    if (this.state.phase!==phase) return;
    if (phase==='play' && this.current?.clip && clipStage!==undefined && clipStage<clipSteps.length-1) {
      this.startClipStep(clipStage+1);
    } else {
      this.resolve();
    }
  }
  private botTick(force=false) {
    const s=this.state,c=this.current;
    if (!c || !['play','vote'].includes(s.phase)) return;
    const key=s.round+':'+s.phase+':'+s.clipStage;
    if (key===this.lastBotKey || (!force && Date.now()-s.starts < 850)) return;
    this.lastBotKey=key;
    const input=games[c.game][1];
    if (input==='stage') {
      this.action(s.lead,'judge',{round:s.round,value:s.players.find(p=>p.id!==s.actor)?.id});return;
    }
    s.players.forEach((p,i)=>{
      if (c.clip) {
        this.action(p.id,'answer',{round:s.round,stage:s.clipStage,value:i<=(s.clipStage || 0) ? c.answer : 'Mein Tipp'});
        return;
      }
      const value=s.phase==='vote' ? String(s.choices.findIndex((_,index)=>this.voteAuthors[index]!==p.id))
        : input==='person' ? s.players[(i+1)%s.players.length].id
        : input==='number' ? String(Number(c.answer)+i*3)
        : input==='target' ? String(4+i)
        : input==='stop' ? String(10000+i*43)
        : input==='choice' ? String(i%(s.card?.options?.length||1))
        : input==='sort' ? s.card?.options?.map((_,i)=>i).join(',') || '0'
        : input==='memory' ? c.prompt : input==='reflex' ? 'go' : ['Weltraumkeks','Ein UFO im Keller','Pausenbrot XXL','Eine Gurke','Käsealarm','Tanzpause'][i];
      this.action(p.id,'answer',{round:s.round,value});
    });
  }
  private badge(p: Player, points=false) {
    return html`<span class="person" style="--player:${p.color}"><b>${p.avatar}</b><span>${p.name}</span>${points ? html`<strong>${p.points}</strong>` : nothing}</span>`;
  }
  private home() {
    return html`<div class="landing"><div class="orb one"></div><div class="orb two"></div><section class="hero">
      <span class="kicker"><i></i> DIE SPIELSHOW FÜR EURE RUNDE</span>
      <h1 class="wordmark">SIX<span>PACK</span><em>.</em></h1>
      <p>Jagt leuchtende Felder, spielt Pantomime und erkennt eure eigenen Musik- und Filmclips.</p>
      <div class="actions">${isConfigured ? html`<a class="primary" href=${urlFor('tv',roomCode())}>Spielraum erstellen <span>↗</span></a>` : nothing}
      ${isConfigured ? html`<a class="secondary" href=${urlFor('host',roomCode())}>Ohne Fernseher spielen <span>↗</span></a>`:nothing}
      <a class=${isConfigured?'secondary':'primary'} href="?solo=1">Alleine spielen <span>↗</span></a>
      <a class="secondary" href="?simulate=1">Simulator starten <span>↗</span></a></div>
      ${isConfigured ? html`<form class="join-code" @submit=${(e:SubmitEvent)=>{e.preventDefault();const f=new FormData(e.target as HTMLFormElement);location.href=urlFor('join',String(f.get('code')).trim().toUpperCase());}}><label>Raumcode <input name="code" required pattern="[A-Za-z0-9]{5,12}" placeholder="Raumcode eingeben"></label><button>Beitreten</button></form>` : html`<p class="muted note">Der Simulator läuft mit sechs Bots. Online-Räume benötigen eine verbundene Supabase-Instanz.</p>`}
      ${this.historyView()}
      </section><div class="hero-art"  aria-hidden="true"><div class="orbit o1"></div><div class="orbit o2"></div><div class="orbit o3"></div><div class="bolt">ϟ</div></div>
      <footer><span>SOLO ODER 3–12 SPIELER</span><span>30–120 MINUTEN</span><span>TV + SMARTPHONES</span></footer></div>`;
  }
  private historyView() {
    try {
      const history=JSON.parse(localStorage.getItem('six-history') || '[]') as {at:number;rounds:number;players:{name:string;points:number}[]}[];
      if (!history.length) return nothing;
      return html`<details class="personal"><summary>Vergangene Spielabende auf diesem Gerät</summary>
        ${history.slice(0,5).map(show=>html`<p>${new Date(show.at).toLocaleDateString('de-DE')} · ${show.rounds} Runden · ${[...show.players].sort((a,b)=>b.points-a.points).map(p=>p.name+' '+p.points).join(' · ')}</p>`)}
        </details>`;
    } catch { return nothing; }
  }
  private header() {
    return html`<header><a class="brand" href="./">SIX<span>PACK</span><em>.</em></a><span class="status"><i class=${this.connected?'online':''}></i>${this.soloDevice?'SOLO':this.screen==='sim'?'SIMULATOR':this.connected?this.code:'VERBINDET …'}</span></header>`;
  }
  private settingsForm() {
    if (this.state.players.length===1) return html`<div class="setup">
      <button class="primary" ?disabled=${!this.state.available.length} @click=${()=>{
        this.unlock();this.send('start',{mode:'solo',duration:120});
      }}>Solo starten <span>→</span></button>
    </div>`;
    const s=this.settings;
    const musicReady=this.state.available.includes('music-line');
    const clipsReady=this.state.available.some(game=>game.startsWith('clip-'));
    const mode=s.mode || 'mix';
    return html`<div class="setup">
      ${this.bots ? html`<label>Simulation <select .value=${this.autoSimulation?'auto':'step'} @change=${(e:Event)=>{this.autoSimulation=(e.target as HTMLSelectElement).value==='auto';this.requestUpdate();}}>
        <option value="step">Schritt für Schritt</option><option value="auto">Automatisch</option></select></label>`:nothing}
      ${!this.stepByStep ? html`<label>Dauer <select .value=${String(s.duration)} @change=${(e:Event)=>s.duration=Number((e.target as HTMLSelectElement).value)}>${[30,60,90,120].map(n=>html`<option value=${String(n)} ?selected=${s.duration===n}>${n} Minuten</option>`)}</select></label>`:nothing}
      <label>Spielabend <select @change=${(e:Event)=>{s.mode=(e.target as HTMLSelectElement).value;this.requestUpdate();}}>${Object.entries({mix:'Partyshow · Mitmachspiele',clips:'Clip-Duell · Musik & Film',music:'Zeitspur · Musikshow',adult:'Party ab 18',family:'Familienparty',nostalgia:'Nostalgieabend',trivia:'Quizabend',free:'Freie Spielauswahl'}).map(([v,n])=>html`<option value=${v} ?selected=${mode===v} ?disabled=${(v==='music'&&!musicReady)||(v==='clips'&&!clipsReady)}>${n}</option>`)}</select></label>
      <label>Wertung <select @change=${(e:Event)=>s.teams=(e.target as HTMLSelectElement).value}>${Object.entries({solo:'Jeder gegen jeden',fixed:'Feste Teams',rotate:'Wechselnde Teams'}).map(([v,n])=>html`<option value=${v} ?selected=${s.teams===v}>${n}</option>`)}</select></label>
      ${mode==='free' ? this.gamePicker('start') : html`<button class="primary" ?disabled=${this.state.players.length<3 || !this.state.available.length} @click=${()=>{this.unlock();this.send('start',{...s,mode});}}>Show starten <span>→</span></button>`}
    </div>`;
  }
  private gamePicker(cmd: string) {
    const options=this.state.available.filter(g=>g in games && g!=='funny');
    return html`<form @submit=${(e:SubmitEvent)=>{e.preventDefault();const d=new FormData(e.target as HTMLFormElement);this.send(cmd,{...this.settings,game:String(d.get('game'))});}}><label>Spiel <select name="game">${options.map(g=>html`<option value=${g}>${games[g][0]}</option>`)}</select></label><button class="primary" ?disabled=${!options.length || this.state.players.length<3}>${cmd==='start'?'Show starten':'Nächste Runde'}</button></form>`;
  }
  private offsetInput(game: string,id: string) {
    const key=game+':'+id;
    return html`<label>Ausschnitt ab Sekunde
      <input type="number" min="0" step="1" value=${this.clipOffsets[key] || 0} @change=${(event: Event)=>{
        const value=(event.target as HTMLInputElement).valueAsNumber;
        this.clipOffsets[key]=Number.isFinite(value) && value>=0 ? value : 0;
      }}>
    </label>`;
  }
  private filmSettings() {
    const tracks=this.films?.tracks || [];
    return html`<details class="tv-tools">
      <summary>Eigene Filme fürs Clip-Duell</summary>
      <p class="muted">Lade MP4-Dateien oder vorbereitete Szenen. Passe bei Bedarf den Titel, weitere gültige Antworten und die Startsekunde an.</p>
      <label>Videodateien auswählen <input type="file" accept="video/*,.mp4,.m4v,.webm,.mov,.mkv" multiple
        @change=${async(event: Event)=>{
          const input=event.target as HTMLInputElement;
          const files=Array.from(input.files || []);
          input.value='';
          if (!files.length || !this.films) return;
          const result=await this.films.importFiles(files);
          this.filmLog=result.added+' Filme geladen, '+result.skipped+' übersprungen.';
          this.refreshAvailable();this.publish();
        }}>
      </label>
      ${tracks.map(track=>html`<details><summary>${track.title}</summary>
        <label>Filmtitel
          <input .value=${track.title} @change=${(event: Event)=>{
            this.films?.update(track.id,{title:(event.target as HTMLInputElement).value});
            this.requestUpdate();
          }}>
        </label>
        <label>Weitere Titel durch Komma trennen
          <input .value=${track.aliases.join(', ')} @change=${(event: Event)=>{
            this.films?.update(track.id,{aliases:(event.target as HTMLInputElement).value.split(',')});
            this.requestUpdate();
          }}>
        </label>
        ${this.offsetInput('clip-film',track.id)}
      </details>`)}
      ${this.filmLog ? html`<p role="status">${this.filmLog}</p>`:nothing}
    </details>`;
  }
  private clipProgress() {
    const index=this.state.clipStage;
    if (index===undefined) return nothing;
    const step=clipSteps[index];
    const hints=this.state.clipHints;
    return html`<div class="clip-ladder" aria-label="${hints?'Hinweis':'Ausschnitt'} ${index+1} von ${clipSteps.length}">
      ${clipSteps.map((item,i)=>html`<span ?data-current=${i===index}>${hints ? 'Hinweis '+(i+1) : item.seconds+' s'}</span>`)}
      <strong>${step.points} Punkte</strong>
    </div>
    ${hints?.length ? html`<ol class="media-hints" aria-label="Aufgedeckte Hinweise">
      ${hints.map(hint=>html`<li>${hint}</li>`)}
    </ol>` : nothing}`;
  }
  private musicSettings() {
    const tracks = this.music?.tracks ?? [];
    const categories = musicCategories.filter(category => tracks.some(track => matchesMusicCategory(track, category)));
    return html`<details class="tv-tools">
      <summary>Ton und eigene Musik</summary>
      <button @click=${() => { this.unlock(); this.voice = true; this.sound?.speak('Willkommen bei SIXPACK!'); }}>
        Ton und Moderation aktivieren
      </button>
      <p class="muted">Für die Zeitspur brauchst du mindestens zwei eigene Audiodateien mit Erscheinungsjahr. Fehlende Jahre kannst du unten ergänzen.</p>
      <label>${this.mobileHost?'Audiodateien auf diesem Handy auswählen':'Audiodateien auf diesem TV auswählen'}
        <input type="file" accept="audio/*,.mp3,.ogg,.flac,.m4a,.wav" multiple
          @click=${() => this.unlock()} @change=${(event: Event) => this.importMusic(event)}>
      </label>
      ${tracks.length ? html`
        <label>Musikkategorie
          <select .value=${this.musicCategory} @change=${(event: Event) => {
            this.musicCategory = (event.target as HTMLSelectElement).value;
            this.refreshAvailable();
            this.publish();
          }}>
            <option value="">Alle Titel</option>
            ${categories.map(category => html`<option value=${category}>${category}</option>`)}
          </select>
        </label>
        <details><summary>${tracks.length} Titel bearbeiten</summary>
          ${tracks.map(track => html`<details>
            <summary>${track.title} · ${track.artist || 'Unbekannt'}</summary>
            ${this.offsetInput('clip-song',track.id)}
            ${(['title', 'artist', 'genre', 'year'] as const).map(field => html`
              <label>${{title: 'Titel', artist: 'Interpret', genre: 'Genre', year: 'Erscheinungsjahr'}[field]}
                <input type=${field === 'year' ? 'number' : 'text'} min="1800" max="2099"
                  .value=${String(track[field] ?? '')} @change=${(event: Event) => {
                    const input = event.target as HTMLInputElement;
                    if (!input.reportValidity()) return;
                    const value = input.value.trim();
                    this.music?.update(track.id, field === 'year'
                      ? {year: value ? Number(value) : undefined}
                      : {[field]: value});
                    const selected = this.musicCategory;
                    if (selected && !this.music?.tracks.some(item => matchesMusicCategory(item, selected))) {
                      this.musicCategory = '';
                    }
                    this.refreshAvailable();
                    this.publish();
                  }}>
              </label>`)}
          </details>`)}
        </details>` : nothing}
      ${this.musicLog ? html`<p role="status">${this.musicLog}</p>` : nothing}
    </details>`;
  }
  private async importMusic(event: Event) {
    if (!this.music) return;
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;
    input.value = '';
    this.musicLog = 'Metadaten werden gelesen …';
    this.requestUpdate();
    const result = await this.music.importFiles(files);
    this.musicLog = `${result.added} Titel geladen, ${result.skipped} übersprungen.`;
    this.refreshAvailable();
    this.publish();
  }

  private timelineBoard() {
    const tracks=this.state.timeline || [];
    if (!tracks.length) return nothing;
    const visible=tracks.length<=7 ? tracks : Array.from({length:7},(_,i)=>tracks[Math.round(i*(tracks.length-1)/6)]);
    return html`<section class="time-board" aria-label="Aufgedeckte Songs">
      <div class="time-label"><span class="kicker">ZEITSPUR</span><span>${tracks.length} aufgedeckt · ${this.state.musicCount || 0} weitere Songs</span></div>
      <ol>${visible.map(track=>html`<li data-year=${track.year}><b>${track.year}</b><strong>${track.title}</strong><small>${track.artist}</small></li>`)}</ol>
    </section>`;
  }
  private timelineInput(answer: (value:string)=>void) {
    const tracks=this.state.timeline || [];
    const years=[...new Set(tracks.map(track=>track.year))];
    const slots=this.state.card?.options || [];
    return html`<div class="time-input">
      ${slots.map((label,i)=>html`
        <button @click=${()=>answer(String(i))}><span aria-hidden="true">＋</span> ${label}</button>
        ${years[i]===undefined ? nothing : html`<div class="time-anchor"><b>${years[i]}</b><span>${tracks.filter(track=>track.year===years[i]).map(track=>track.title).join(' · ')}</span></div>`}
      `)}
    </div>`;
  }
  private mediaSearchLinks() {
    const terms=this.state.reveal?.mediaSearchTerms;
    if (!terms?.length) return nothing;
    return html`<div class="media-search-links">
      ${terms.map((term,index)=>{
        const link=new URL('https://www.youtube.com/results');
        link.searchParams.set('search_query',term);
        return html`<a class="secondary" href=${link.href} target="_blank" rel="noopener noreferrer"
          aria-label=${terms.length===1 ? 'Auf YouTube suchen' : 'Titel '+(index+1)+' auf YouTube suchen'}>
          ${terms.length===1 ? 'Auf YouTube suchen' : 'Titel '+(index+1)+' auf YouTube suchen'} <span aria-hidden="true">↗</span>
        </a>`;
      })}
    </div>`;
  }
  private filmFrame() {
    return html`<div class="film-frame"><video class="film-clip" hidden muted playsinline aria-label="Filmausschnitt"></video><span>FILMAUSSCHNITT</span></div>`;
  }
  private pixelDisplay() {
    return html`<canvas class="pixel" width="224" height="224" aria-label="Verpixeltes Rätselbild"></canvas>`;
  }
  private openWithKey(event: SubmitEvent) {
    const key=this.readOrganizer(event);
    if (!key) return;
    this.organizerKey=key;this.message='Verbindung wird aufgebaut …';this.unlock();this.openSession();this.requestUpdate();
  }
  private hostSetup() {
    return html`<main class="phone">${this.header()}<h1>Ohne Fernseher.</h1>
      <p>Dieses Handy zeigt die Runde und spielt eure Ausschnitte ab. Du kannst direkt mitspielen.</p>
      ${this.organizerForm(event=>this.openWithKey(event),'Raum öffnen')}
      <p role="status">${this.message}</p>
    </main>`;
  }
  private hostInvite() {
    return html`<details class="personal host-invite" open>
      <summary>Mitspieler einladen</summary>
      <div class="join-panel">${this.qr?html`<img width="220" height="220" alt="QR-Code zum Beitreten" src=${this.qr}>`:nothing}
        <strong>${this.code}</strong>
        <a href=${urlFor('join',this.code)} target="_blank" rel="noopener">Beitrittslink</a>
        <button @click=${async()=>{
          const link=urlFor('join',this.code);
          try {
            if (navigator.share) await navigator.share({title:'SIXPACK',url:link});
            else { await navigator.clipboard.writeText(link);this.message='Beitrittslink kopiert.';this.requestUpdate(); }
          } catch (error) {
            if (!(error instanceof DOMException) || error.name!=='AbortError') {
              this.message='Halte den Beitrittslink gedrückt, um ihn zu kopieren.';this.requestUpdate();
            }
          }
        }}>Einladung teilen</button>
        ${this.message?html`<p role="status">${this.message}</p>`:nothing}
      </div>
    </details>`;
  }
  private tvView() {
    const s=this.state,c=s.card;
    const remaining=Math.max(0,Math.ceil((s.until-Date.now())/1000));
    const input=games[c?.game || '']?.[1];
    if (this.keyRequired) return html`<main class="stage">${this.header()}
      <div class="lobby">
        <section><h1>TV-Raum <em>freischalten.</em></h1>
          <p>Scanne den QR-Code mit deinem Smartphone und füge dort den Veranstalterschlüssel ein. Danach zeigt der Fernseher den QR-Code für die Gäste.</p>
          <details>
            <summary>Schlüssel an diesem Gerät eingeben</summary>
            ${this.organizerForm(event=>this.openWithKey(event),'Raum öffnen')}
          </details>
          <p role="status">${this.message}</p>
        </section>
        <aside class="join-panel">${this.activationQr ? html`<img width="280" height="280" alt="QR-Code zum Freischalten" src=${this.activationQr}>`:nothing}
          ${this.activationLink ? html`<a href=${this.activationLink}>Freischaltlink</a>`:nothing}
        </aside>
      </div>
    </main>`;
    return html`<main class="stage ${this.bots ? 'sim-stage' : ''}">${this.header()}
    ${s.phase==='lobby' ? html`<div class="lobby">
      <section><span class="kicker"><i></i> DIE SHOW BEGINNT GLEICH</span><h1>Rein in<br> die <em>Runde.</em></h1><p>${this.bots?'Starte die Show mit sechs Bots.':'Scanne den QR-Code mit deinem Smartphone.'}</p><div class="roster">${s.players.map(p=>this.badge(p))}</div><p class="muted">${s.players.length===1 ? '1 von 12 Plätzen · Solo am Handy starten' : s.players.length+' von 12 Plätzen · mindestens 3 Spieler'}</p>
        ${this.bots ? this.settingsForm() : html`<p class="muted">${s.lead?'Die Spielleitung startet die Show am Smartphone.':'Die erste Person übernimmt die Spielleitung.'}</p>`}
        ${this.message ? html`<p role="status">${this.message}</p>`:nothing}
      </section><aside class="join-panel">${this.qr?html`<img width="220" height="220" alt="QR-Code zum Beitreten" src=${this.qr}>`:nothing}
      <strong>${this.code}</strong><a href=${urlFor('join',this.code)} target="_blank" rel="noopener">Beitrittslink</a></aside></div>
      <p class="music-status"><b>Zeitspur</b> · ${(s.musicCount || 0)>=2 ? (s.musicCount+' Songs mit Jahr bereit') : 'Eigene Musikdateien unter „Ton und eigene Musik“ laden'}</p>
      ${this.musicSettings()}
      ${this.filmSettings()}
    ` : s.phase==='final' ? this.podium() : html`
    <section class="question"><div class="roundhead"><span class="kicker">RUNDE ${String(s.round).padStart(2,'0')} · ${games[c?.game || '']?.[0]}</span>${this.stepByStep && s.phase!=='ready' ? html`<span class="status">MANUELL</span>` : html`<b class="timer" aria-label="Sekunden verbleibend">${remaining}</b>`}</div>
    ${s.phase==='ready' ? html`<h1>${games[c?.game || '']?.[0]}</h1><p>${games[c?.game || '']?.[2]}</p>` :
      s.phase==='reveal' ? html`${this.bots && c && input!=='stage' && c.game!=='undercover' ? html`<p class="sim-prompt">${c.prompt}</p>`:nothing}<span class="kicker">AUFLÖSUNG</span><h1>${s.reveal?.answer || 'Eure Ergebnisse'}</h1><p>${s.reveal?.explanation}</p>${this.mediaSearchLinks()}<div class="options">${s.players.filter(p=>s.reveal?.responses[p.id] || s.reveal?.awards[p.id]).map(p=>html`<div><b>${p.avatar} ${p.name}</b> ${s.reveal?.responses[p.id]} <strong>${s.reveal?.awards[p.id] ? (s.reveal.awards[p.id]>0?'+':'')+s.reveal.awards[p.id]:''}</strong></div>`)}</div>` :
      html`<h1 style=${c?.game==='stroop'?'color:'+c.ink:''}>${s.phase==='vote'?'Stimmt jetzt ab':input==='reflex'?(Date.now()>=s.starts?'LOS!':'Warten …'):input==='memory'&&Date.now()-s.starts>4000?'Ziffernfolge eingeben':c?.prompt}</h1>
      ${this.clipProgress()}
      ${c?.game==='clip-film' && !s.clipHints ? this.filmFrame():nothing}
      ${this.clipError && c?.game.startsWith('clip-') ? html`<p role="status">${this.clipError}</p>`:nothing}
      ${c?.game==='image' ? this.pixelDisplay():nothing}
      ${s.actor && input==='stage' ? html`<p>${s.players.find(p=>p.id===s.actor)?.name} ist dran. Der Begriff steht auf dem Smartphone.</p>`:nothing}
      <div class="options">${(s.phase==='vote'?s.choices:c?.game==='music-line'?[]:c?.options || []).map((opt,i)=>html`<div><b>${String.fromCharCode(65+i)}</b> ${opt}</div>`)}</div><p class="muted">${s.submitted.length} / ${s.players.length} Antworten</p>
      ${c?.game.startsWith('music-') && this.musicLog ? html`<p role="status">${this.musicLog}</p>` : nothing}`}
    ${c?.game==='music-line'?this.timelineBoard():nothing}
    <div class="roster standings">${[...s.players].sort((a,b)=>b.points-a.points).map(p=>this.badge(p,true))}</div>
    ${s.teams==='solo'?nothing:html`<p class="muted">Team Neon ${s.teamPoints?.[0] || 0} · Team Orbit ${s.teamPoints?.[1] || 0}</p>`}
    ${this.stepByStep && (s.phase==='play' || s.phase==='vote') ? html`<button class="primary" @click=${()=>this.advanceSimulation()}>${s.phase==='vote'?'Bots abstimmen lassen':'Bots antworten lassen'}</button>`:nothing}
    ${this.bots && s.phase==='reveal' ? html`<div class="actions">${s.mode==='free'?this.gamePicker('next'):html`<button @click=${()=>this.send('next')}>Weiter</button>`}<button @click=${()=>this.send('finish')}>Finale anzeigen</button></div>`:nothing}
    </section>`}
    ${this.bots ? html`<details class="sim-phones" open><summary>Sechs Smartphone-Ansichten · Bots</summary><div class="phone-grid">${s.players.map(p=>html`<div class="mini-phone">${this.badge(p,true)}<strong>${s.phase==='lobby'?'Im Raum':s.phase==='ready'?'Bereit':s.phase==='final'?'Show beendet':s.submitted.includes(p.id)?'Antwort gespeichert':games[s.card?.game||'']?.[0]}</strong><small>${s.lead===p.id?'Spielleitung':'Spieler'}${s.phase==='play'&&!this.stepByStep?' · '+remaining+' s':''}</small>
      ${s.phase==='play'&&!s.submitted.includes(p.id) ? html`<small>${s.card?.game==='memory'&&Date.now()-s.starts>4000?'Ziffernfolge eingeben':s.card?.prompt}</small>
      ${s.card?.options?.map(opt=>html`<span class="mini-option">${opt}</span>`) || nothing}`:nothing}
      ${s.phase==='reveal'?html`<small>${s.reveal?.awards[p.id]||0} Punkte in dieser Runde</small>`:nothing}</div>`)}</div></details>`:nothing}
    </main>`;
  }
  private favorites() {
    const votes=new Map<string,number>();
    for (const p of this.state.players) if (p.favorite) votes.set(p.favorite,(votes.get(p.favorite) || 0)+1);
    const highest=Math.max(0,...votes.values());
    return [...votes].filter(([,n])=>n===highest).map(([game])=>games[game]?.[0]).filter(Boolean).join(' · ');
  }
  private podium() {
    const ranked=[...this.state.players].sort((a,b)=>b.points-a.points);
    const top=ranked.filter(p=>p.points===ranked[0]?.points);
    return html`<section class="question podium"><div aria-hidden="true" class="confetti">${Array.from({length:36},(_,i)=>html`<i style="--x:${i*37%100}%;--delay:${i%9*.23}s;--color:${colors[i%colors.length]}"></i>`)}</div><span class="kicker">SIEGEREHRUNG</span><h1>${top.map(p=>p.name).join(' & ')}</h1><p>${ranked[0]?.points || 0} Punkte · ${this.state.round} Runden</p><div class="roster">${ranked.map(p=>this.badge(p,true))}</div>
    ${this.state.teams!=='solo'?html`<p>Team Neon ${this.state.teamPoints?.[0] || 0} · Team Orbit ${this.state.teamPoints?.[1] || 0}</p>`:nothing}
    ${this.favorites()?html`<p>Lieblingsspiele · ${this.favorites()}</p>`:nothing}
    ${this.bots?html`<button @click=${()=>this.send('replay')}>Neue Show</button>`:nothing}</section>`;
  }
  private saveProfile(event: SubmitEvent) {
    event.preventDefault();
    const name=this.name.trim().slice(0,24);
    if (!name) return;
    this.message='';
    localStorage.setItem('six-profile',JSON.stringify({name,avatar:this.avatar,color:this.color}));
    if (this.mobileHost) {
      if (!this.connected || this.state.phase!=='lobby' || this.state.players.length>=12) return;
      this.state.players.unshift(playerFrom(this.playerId,name,this.avatar,this.color));
      this.state.lead=this.playerId;
      this.publish();
      return;
    }
    this.wantsJoin=true;
    sessionStorage.setItem('six-joined-'+this.code,'1');
    this.hello();this.requestUpdate();
  }
  private profile() {
    return html`<form class="profile" @submit=${(event: SubmitEvent)=>this.saveProfile(event)}>
      <span class="kicker">RAUM ${this.code}</span><h1>${this.mobileHost?'Du hostest die Runde.':'Du bist dran.'}</h1>
      <label>Dein Name <input required maxlength="24" autocomplete="nickname" .value=${this.name} @input=${(e:Event)=>this.name=(e.target as HTMLInputElement).value} placeholder="z. B. Toni"></label>
      <fieldset><legend>Avatar</legend><div class="chips">${avatars.map(a=>html`<button type="button" aria-pressed=${String(this.avatar===a)} @click=${()=>{this.avatar=a;this.requestUpdate();}}>${a}</button>`)}</div></fieldset>
      <fieldset><legend>Farbe</legend><div class="chips">${colors.map((c,i)=>html`<button type="button" class="swatch" aria-label=${['Rosa','Lila','Mint','Gelb','Blau','Koralle'][i]} aria-pressed=${String(this.color===c)} style="--swatch:${c}" @click=${()=>{this.color=c;this.requestUpdate();}}></button>`)}</div></fieldset>
      <button class="primary">${this.mobileHost?'Runde vorbereiten':'Raum beitreten'} <span>→</span></button>
      <p role="status">${this.message || (this.wantsJoin?'Warte auf die Verbindung zum Raum …':'')}</p></form>`;
  }
  private personalForm() {
    return html`<details class="personal"><summary>Persönliche Runden vorbereiten</summary>
      <form @submit=${(e:SubmitEvent)=>{e.preventDefault();const form=e.target as HTMLFormElement;this.send('personal',Object.fromEntries(new FormData(form)));const status=form.querySelector('output');if(status)status.textContent='Eingaben an den Raum gesendet.';}}>
        <label>Ein lustiger Satz von dir <input name="quote" maxlength="120" placeholder="Optional für „Wer hat das gesagt?“"></label>
        <label>Erste Wahrheit <input name="truth1" maxlength="120"></label>
        <label>Zweite Wahrheit <input name="truth2" maxlength="120"></label>
        <label>Eine glaubwürdige Lüge <input name="lie" maxlength="120"></label>
        <button>Beiträge speichern</button><output role="status"></output>
      </form></details>`;
  }
  private phoneView() {
    const s=this.state,p=s.players.find(p=>p.id===this.playerId);
    const c=s.card,input=games[c?.game||'']?.[1],lead=s.lead===this.playerId;
    if (!p) return html`<main class="phone">${this.header()}${this.profile()}</main>`;
    return html`<main class="phone">${this.header()}<div class="playerline">${this.badge(p,true)}${lead?html`<span class="kicker">SPIELLEITUNG</span>`:nothing}</div>
    ${!this.connected?html`<p role="status">Verbindung unterbrochen. Der Raum wird erneut verbunden.</p>`:nothing}
    ${s.phase==='lobby' ? html`<h1>${this.soloDevice?'Solo spielen':'In der Runde.'}</h1>
    <p>${this.soloDevice?'Acht kurze Runden mit Zieljagd, Reaktion und Geschick. Eigene Musik- und Filmclips können dazukommen.':s.players.length+' von 12 Plätzen besetzt.'}</p><div class="roster">${s.players.map(p=>this.badge(p))}</div>
    ${this.mobileHost ? html`
      ${this.soloDevice ? nothing : html`<p class="muted">Lass dieses Handy während der Show offen. Bei Filmrunden schaut die Gruppe auf dieses Display.</p>${this.hostInvite()}`}
      ${this.musicSettings()}${this.filmSettings()}`:nothing}${lead?this.settingsForm():html`<p>Die Spielleitung startet gleich.</p>`}${this.soloDevice?nothing:this.personalForm()}`:
    s.phase==='final' ? html`${s.mode==='solo'?html`<h1>Solo beendet.</h1>`:this.mobileHost ? this.podium() : html`<h1>Show vorbei!</h1>`}<p>Du hast ${p.points} Punkte gesammelt.</p>${s.mode==='solo'?nothing:p.favorite ? html`<p>Deine Stimme ist gespeichert.</p>` : html`<form @submit=${(e:SubmitEvent)=>{e.preventDefault();this.send('favorite',{value:new FormData(e.target as HTMLFormElement).get('favorite')});}}><label>Lieblingsspiel <select name="favorite">${s.available.map(g=>html`<option value=${g}>${games[g]?.[0]}</option>`)}</select></label><button>Abstimmen</button></form>`}${lead?html`<button @click=${()=>this.send('replay')}>Neue Show</button>`:nothing}`:
    html`<div class="roundhead"><span class="kicker">RUNDE ${s.round} · ${games[c?.game||'']?.[0]}</span><b class="timer">${Math.max(0,Math.ceil((s.until-Date.now())/1000))}</b></div>
    ${s.phase==='ready'?html`<h1>Mach dich bereit.</h1><p>${games[c?.game||'']?.[2]}</p>`:
    s.phase==='reveal'?html`<h1>${s.reveal?.answer || 'Ausgewertet'}</h1><p>${s.reveal?.explanation}</p>${this.mediaSearchLinks()}<p>${s.reveal?.awards[this.playerId] || 0} Punkte in dieser Runde</p>
      ${s.mode==='solo' && s.reveal?.responses[this.playerId] ? html`<p>${s.reveal.responses[this.playerId]}</p>`:nothing}
      ${lead?html`<div class="setup">${s.mode==='free'?this.gamePicker('next'):html`<button class="primary" @click=${()=>this.send('next')}>Nächste Runde</button>`}<button @click=${()=>this.send('finish')}>Show beenden</button></div>`:nothing}`:
    html`<h1 style=${c?.game==='stroop'?'color:'+c.ink:''}>${s.phase==='vote'?'Deine Stimme':input==='reflex'?(Date.now()>=s.starts?'LOS!':'Warten …'):input==='memory'&&Date.now()-s.starts>4000?'Ziffernfolge eingeben':c?.prompt}</h1>
    ${this.clipProgress()}
    ${this.mobileHost && c?.game==='clip-film' && !s.clipHints ? this.filmFrame() : nothing}
    ${this.mobileHost && c?.game==='image' ? this.pixelDisplay() : nothing}
    ${!this.mobileHost && s.hostOnPhone && (c?.game==='image' || (c?.game==='clip-film' && !s.clipHints)) ? html`<p class="muted">Schaut auf das Gastgeber-Handy.</p>` : nothing}
    ${this.mobileHost && (this.clipError || (c?.game.startsWith('music-') && this.musicLog)) ? html`<p role="status">${this.clipError || this.musicLog}</p>` : nothing}
    ${lead && c?.game.startsWith('clip-') ? s.mode==='solo'
      ? html`<button @click=${()=>this.send('next-solo-clue',{stage:s.clipStage})}>${s.clipStage===clipSteps.length-1?'Auflösen':s.clipHints?'Nächster Hinweis':'Nächster Ausschnitt'}</button>`
      : html`<button @click=${()=>this.send('skip-clip')}>${s.clipHints?'Rätsel auflösen':'Ausschnitt auflösen'}</button>` : nothing}
    ${this.privateWord?html`<aside class="secret"><span class="kicker">NUR FÜR DICH</span><strong>${this.privateWord}</strong></aside>`:nothing}
    ${s.submitted.includes(this.playerId)?html`<p class="done">✓ Eingabe gespeichert</p>`:this.inputView(input)}
    ${lead && s.replayClip && c?.game==='music-line' ? html`<button @click=${()=>this.send('repeat-clip')}>Song noch einmal abspielen</button>` : nothing}
    ${p.joker && !s.submitted.includes(this.playerId) && input!=='stage' && !c?.game.startsWith('clip-') ? html`<label class="joker"><input type="checkbox" .checked=${this.boost} @change=${(e:Event)=>this.boost=(e.target as HTMLInputElement).checked}> Joker einsetzen · doppelte positive Punkte</label>`:nothing}
    ${lead&&input==='stage'?html`<form @submit=${(e:SubmitEvent)=>{e.preventDefault();this.send('judge',{value:new FormData(e.target as HTMLFormElement).get('player')});}}><label>Wer hat richtig geraten? <select name="player"><option value="">Niemand</option>${s.players.map(p=>html`<option value=${p.id}>${p.name}</option>`)}</select></label><button>Runde werten</button></form>`:nothing}`}`}
    </main>`;
  }
  private targetView() {
    const round=this.state.round;
    const run=this.targets?.round===round ? this.targets : undefined;
    if (!run) return html`<button class="primary buzz" @click=${()=>{
      clearTimeout(this.targetTimer);
      const active={round,until:performance.now()+targetSeconds*1000,index:Math.floor(Math.random()*9),hits:0};
      this.targets=active;
      this.targetTimer=window.setTimeout(()=>{
        if (this.targets!==active || this.state.round!==round || this.state.phase!=='play') return;
        this.send('answer',{value:String(active.hits),boost:this.boost});
      },targetSeconds*1000);
      this.requestUpdate();
    }}>Zieljagd starten</button>`;
    const seconds=Math.max(0,Math.ceil((run.until-performance.now())/1000));
    return html`<div class="target-game">
      <p><b>${run.hits} Treffer</b> <span>${seconds} s</span></p>
      <div class="target-grid">${Array.from({length:9},(_,index)=>html`
        <button type="button" aria-label=${index===run.index?'Leuchtendes Feld':'Feld '+(index+1)}
          ?data-target=${index===run.index} ?disabled=${!seconds}
          @click=${()=>{
            if (index!==run.index || performance.now()>=run.until || run.hits>=maxTargetHits) return;
            run.hits++;
            run.index=(index+1+Math.floor(Math.random()*8))%9;
            this.requestUpdate();
          }}>${index===run.index?'✦':'·'}</button>
      `)}</div>
    </div>`;
  }
  private inputView(input?: string) {
    const s=this.state,c=s.card;
    const answer=(value:string)=>this.send('answer',{value,boost:this.boost,stake:this.stake,stage:s.clipStage});
    const buttons=(options:string[],values?:string[])=>html`<div class="answerlist">${options.map((opt,i)=>html`<button ?disabled=${s.phase==='vote' && this.ownBallot===i} @click=${()=>answer(values?.[i] ?? String(i))}>${opt}</button>`)}</div>`;
    if (s.phase==='vote') return buttons(s.choices);
    if (c?.game==='music-line') return this.timelineInput(answer);
    if (input==='person') return buttons(s.players.map(p=>p.avatar+' '+p.name),s.players.map(p=>p.id));
    if (input==='choice' && c?.game==='risk') {
      const points=s.players.find(p=>p.id===this.playerId)?.points || 0;
      return html`<label>Einsatz <select @change=${(e:Event)=>{this.stake=Number((e.target as HTMLSelectElement).value);}}>${[25,50,100].map(n=>html`<option value=${n} ?disabled=${points<n && n!==25}>${Math.min(n,points)} Punkte</option>`)}</select></label>${buttons(c.options || [])}`;
    }
    if (input==='choice') return buttons(c?.options || []);
    if (input==='sort') return html`<div class="answerlist">${c?.options?.map((opt,i)=>html`<button ?disabled=${this.selected.includes(i)} @click=${()=>{this.selected.push(i);this.requestUpdate();}}>${this.selected.includes(i)?(this.selected.indexOf(i)+1)+'. ':''}${opt}</button>`)}<button @click=${()=>{this.selected=[];this.requestUpdate();}}>Reihenfolge zurücksetzen</button><button class="primary" ?disabled=${this.selected.length!==c?.options?.length} @click=${()=>answer(this.selected.join(','))}>Einreichen</button></div>`;
    if (input==='stage') return html`<p>Spielt diese Runde laut im Raum. Die Spielleitung wertet sie am Handy.</p>`;
    if (input==='target') return this.targetView();
    if (input==='reflex') return html`<button class="primary buzz" @click=${()=>answer('go')}>BUZZ!</button>`;
    if (input==='stop') return html`<button class="primary buzz" @click=${()=>{if(this.stopAt)answer(String(Math.round(performance.now()-this.stopAt)));else {this.stopAt=performance.now();this.requestUpdate();}}}>${this.stopAt?'STOPP':'START'}</button>`;
    return html`<form @submit=${(e:SubmitEvent)=>{e.preventDefault();answer(String(new FormData(e.target as HTMLFormElement).get('response')));}}><label>${input==='number'?'Deine Schätzung':'Deine Antwort'} <input name="response" required maxlength="180" type=${input==='number'?'number':'text'} step="any" inputmode=${input==='number'?'decimal':input==='memory'?'numeric':'text'} autocomplete="off"></label><button class="primary">Einreichen</button></form>`;
  }
  protected updated() {
    const canvas=this.querySelector<HTMLCanvasElement>('canvas.pixel');
    const symbol=this.current?.image;
    if (!canvas || !symbol) return;
    const context=canvas.getContext('2d');
    if (!context) return;
    const remaining=Math.max(0,Math.ceil((this.state.until-Date.now())/1000));
    const size=Math.round(Math.max(8,112*Math.pow(1-Math.min(1,remaining/(this.current?.duration || 40)),3)));
    const thumbnail=document.createElement('canvas');
    thumbnail.width=size;thumbnail.height=size;
    const small=thumbnail.getContext('2d');
    if (!small) return;
    small.font=Math.round(size*.76)+'px system-ui, sans-serif';
    small.textAlign='center';small.textBaseline='middle';
    small.fillText(symbol,size*.5,size*.55,size*.95);
    context.clearRect(0,0,canvas.width,canvas.height);
    context.imageSmoothingEnabled=false;
    context.drawImage(thumbnail,0,0,canvas.width,canvas.height);
  }
  private organizerForm(submit: (event: SubmitEvent)=>void, label: string) {
    return html`<form @submit=${submit} novalidate>
      <label>Veranstalterschlüssel <input type="password" name="organizer" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <button class="primary" ?disabled=${this.activating}>${label}</button>
    </form>`;
  }
  private activateView() {
    const active=this.message.startsWith('TV-Raum freigeschaltet');
    return html`<main class="phone">${this.header()}<h1>TV-Raum öffnen.</h1>
      <p>Raum ${this.code}</p>
      ${active ? html`<a class="primary" href=${urlFor('join',this.code)}>Selbst mitspielen</a>`
        : this.organizerForm(event=>void this.activateFromPhone(event),'TV freischalten')}
      <p role="status">${this.message}</p>
    </main>`;
  }
  render() {
    if (this.screen==='activate') return this.activateView();
    if (this.mobileHost) return this.keyRequired ? this.hostSetup() : this.phoneView();
    if (this.tv) return this.tvView();
    return this.screen==='phone' ? this.phoneView() : this.home();
  }
}
customElements.define('sixpack-app',Sixpack);
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register('./sw.js').catch(() => undefined);
}
