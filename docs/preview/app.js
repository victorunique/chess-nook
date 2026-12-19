const root=document.querySelector('#app')
const I=k=>`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${k==='more'?4:1.9}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
const A=(page,label,icon='',cls='')=>`<a href="#${page}" class="${cls}" aria-label="${label}">${icon?I(icon):''}<span>${label}</span></a>`
const B=(id,label,icon='',cls='')=>`<button data-act="${id}" class="${cls}" aria-label="${label}">${icon?I(icon):''}<span>${label}</span></button>`
const pieceNames={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'}
const isWhite=c=>!!c&&c.toUpperCase()===c
const name=c=>(isWhite(c)?'White':'Black')+' '+pieceNames[c.toLowerCase()]
const pc=c=>`<img draggable="false" alt="" src="../assets/pieces/${name(c).toLowerCase().replace(' ','-')}.svg">`
const logo=`<a class="logo" href="#home"><img src="../assets/brand/mark.svg" alt="">Chess Nook</a>`
const nav=()=>`<header class="top">${logo}<nav class="nav">${A('help','How to Play','book')+A('history','History','history')}<a href="#settings" aria-label="Settings">${I('settings')}</a></nav></header>`
const art='<img class="art" alt="" src="../assets/art/window-seat.webp">'
const foot='<div aria-hidden="true" class="foot">'+I('star')+I('star')+I('star')+'</div>'
const choice=(to,k,title,sub,active)=>`<a class="choice ${active?'primary':''}" href="#${to}">${I(k)}<span>${title}${sub?'<small>'+sub+'</small>':''}</span>${I('right')}</a>`
const localInfo='Take turns on this device.'
let level=0,colour=0,auto=false,sound=false,flip=false,sel='',page='',step=6,lastPage='',filter='All',mode='cpu',demo='',black=false
const start='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR'
const normal=[['e2','e4','e4'],['e7','e5','e5'],['g1','f3','Nf3'],['b8','c6','Nc6'],['f1','c4','Bc4'],['f8','c5','Bc5'],['c2','c3','c3'],['g8','f6','Nf6']]
const mate=[['f2','f3','f3'],['e7','e5','e5'],['g2','g4','g4'],['d8','h4','Qh4#']]
const levels=['Easy','Medium','Hard'],coloursList=['White','Black','Random']
const helpText=['Learn the moves at your own pace.','Watch out for simple tactics.','Plan a few moves ahead.']

function home(resume){
return `<main class="shell"><div class="welcome"><h1>A little time <br>for <span>chess.</span></h1><p>${resume?'Your game is right where you left it.':'Play on your own or with a friend.'}</p><div class="playlist">${(resume?choice('board','history','Resume Game','Easy · Move 4 · Your turn',true):'')+choice('setup','cpu','Play Computer','',!resume)+choice('local','people','Two Players','',false)}</div></div>${art}</main>${foot}`}
function options(label,labels,val,id){
return `<fieldset><legend>${label}</legend><div class="opts">${labels.map((n,i)=>`<button data-act="${id}${i}" aria-pressed="${i===val}" class="${i===val?'on':''}">${id==='side'?'<i class="sw '+['','b','r'][i]+'"></i>':i===val?I('tick'):''}${n}</button>`).join('')}</div></fieldset>`}
const toggle=(key,val,label)=>`<button data-act="${key}" role="switch" aria-checked="${val}" aria-label="${label}" class="switch ${val?'on':''}">${val?'On':'Off'}</button>`
function setup(local){
return `<main class="shell setup"><section class="panel stack"><div class="spread"><h1>${local?'Two Players':'Play Computer'}</h1>${A('home','Back','left')}</div><p>${local?localInfo:'Choose how you’d like to play.'}</p>${local?'':`<div>${options('Difficulty',levels,level,'level')}<p class="note">${helpText[level]}</p></div>`}<div>${options(local?'Player 1’s colour':'Your colour',coloursList,colour,'side')}<p class="note">White moves first.${colour===1?(local?' Player 2 starts.':' The computer moves first.'):colour===2?' We’ll choose a side for you.':''}</p></div>${local?`<div class="spread"><div><strong>Auto-flip board</strong><p class="note">Turn the board after each move.</p></div>${toggle('auto',auto,'Auto-flip board')}</div>`:''}${B('start','Start Game','next','primary')}</section>${art}</main>`}
function pos(fen,line,n){
const board={}
fen.split('/').forEach((row,i)=>{let j=0;for(let p of row){if(Number(p))j+=Number(p);else board['abcdefgh'[j++]+(8-i)]=p}})
for(let [f,t] of line.slice(0,n)){board[t]=board[f];delete board[f]}
return board}
const special={promote:'7k/P7/8/8/8/8/8/7K',check:'4k3/8/8/8/8/8/4r3/4K3',draw:'7k/5Q2/6K1/8/8/8/8/8'}
const historyData=[['Two Players','Player 2 won','0–1','Today'],['Computer · Easy','You won','1–0','Yesterday'],['Computer · Medium','Stalemate','½–½','12 Dec'],['Computer · Hard','Computer won','0–1','10 Dec']]
function lineFor(){return ['result','replay','final'].includes(page)?mate:normal}
const firsts={a2:'a3 a4',b2:'b3 b4',c2:'c3 c4',d2:'d3 d4',e2:'e3 e4',f2:'f3 f4',g2:'g3 g4',h2:'h3 h4',b1:'a3 c3',g1:'f3 h3'}
const demoMoves={...firsts,c2:'c3',c4:'a6 b5 b3 d3 e2 f1 d5 e6 f7',e2:'',e4:'',f2:'',f3:'g1 h4 g5 e5 d4',g1:'',d1:'e2',e1:'e2 f1 g1',h1:'g1'}
function targets(s){
if(!s)return []
if(page==='check')return s==='e1'?['d1','f1','e2']:[]
if(step===0)return (firsts[s]||'').split(' ')
if(step===6)return (demoMoves[s]||'').split(' ')
if(step===1)return (firsts[s[0]+(9-Number(s[1]))]||'').split(' ').filter(Boolean).map(t=>t[0]+(9-Number(t[1])))
return lineFor()[step]?.[0]===s?[lineFor()[step][1]]:[]}
function board(){
let line=lineFor(),custom=special[page],p=pos(custom||start,line,custom?0:step),last=custom?[]:line[step-1]?.slice(0,2)||[]
const check=page==='check'||(line===mate&&step===4),tag=page==='hint'?'c3':''
let out=''
for(let i=0;i<64;i++){
const r=i>>3,c=i%8,key='abcdefgh'[flip?7-c:c]+(flip?1+r:8-r),ch=p[key]
let cl=[(r+c)%2?'dark':'',last.includes(key)?'last':'',check&&key==='e1'?'check':'',sel===key?'sel':'',targets(sel).includes(key)?ch?'capture':'dest':'',tag===key?'hinted':''].join(' ')
out+=`<button data-sq="${key}" tabindex="${key===(sel||'e2')?0:-1}" aria-label="${ch?name(ch):'Empty'} on ${key}" class="sq ${cl}">${ch?pc(ch):''}${!c?'<b>'+key[1]+'</b>':''}${r===7?'<i>'+key[0]+'</i>':''}</button>`}
return `<div class="board" role="group" aria-label="Chessboard">${out}</div>`}
function plies(){
let rows='',line=lineFor()
for(let i=0;i<step;i+=2)rows+=`<div class="ply"><i>${i/2+1}.</i><b class="${i===step-1?'now':''}">${line[i][2]}</b><b class="${i+1===step-1?'now':''}">${i+1<step?line[i+1][2]:''}</b></div>`
return rows||'<p>White moves first.</p>'}
function seat(w,bottom,label,local){
let active=(step%2===0)===w&&!['replay','result','final','draw'].includes(page)
return `<div class="seat ${active?'active':''} ${bottom?'bottom':''}"><span class="avatar">${pc(w?'K':'k')}</span><div class="who"><b>${label}</b><small>${w?'White':'Black'}</small></div><b class="points" aria-label="Current score">${page==='replay'?(w?'0':'1'):local?label==='Player 1'?'1.5':['result','final'].includes(page)?'2.5':'0.5':label==='You'?page==='draw'?'2.5':'2':page==='draw'?'1.5':'1'}</b></div>`}
const strip=(s,t)=>`<div class="alert">${s} ${B('retry',t||'Retry')}</div>`
function game(){
const replay=page==='replay',local=mode==='local',end=['result','final','draw'].includes(page)
const who=w=>local?(w!==black?'Player 1':'Player 2'):(w!==black?'You':'Computer')
let current=who(step%2===0),turn=local?current+'’s turn':current==='You'?'Your turn':'Computer is thinking…',sub=(step%2?'Black':'White')+' · Move '+(1+Math.floor(step/2))
if(replay){turn='Replay';sub='Move '+step+' of 4'}
if(end){turn=page==='draw'?'Stalemate':'Checkmate';sub=page==='draw'?'½–½':'Black wins · 0–1'}
if(page==='hint')sub='White · Move 4'
if(page==='check'){turn='Check!';sub='White to move'}
if(page==='draw'){turn='Stalemate';sub='½–½'}
if(page==='error'){turn='Computer paused';sub='Black · Move 1'}
let controls=replay?B('first','Start')+B('prev','Back','left')+B('next','Next','right')+B('last','End'):end?A(page==='draw'?'draw':'result','Result','cup')+A('history','History','history')+A('home','Home','home'):(local?B('request','Undo','undo')+B('flip','Flip','flip'):B('hint','Hint','hint')+B('undo','Undo','undo'))+B('moves','Moves','list','compact')+B('more','More','more')
return `<main class="game">${board()}<aside class="rail"><section class="box scores"><div class="spread"><div class="tag">${I(local?'people':'cpu')}${local?'Two Players':levels[level]}</div><small>${replay?'Result':'Current score'}</small></div>${seat(flip,false,who(flip),local)}<div class="rule"></div>${seat(!flip,true,who(!flip),local)}</section><div class="turn ${page==='check'?'warn':''}" aria-live="polite"><h2>${turn}</h2><small>${sub}</small></div>${page==='hint'?'<div class="tip">Try moving your pawn from c2 to c3.</div>':page==='storage'?strip('Playing without saving. Keep this tab open.'):page==='error'?strip('The computer couldn’t move. Your game is safe.'):''}<section class="moves box"><div class="spread"><h3>Moves</h3>${I('list')}</div><div class="scroll">${special[page]?'<p>Position preview</p>':plies()}</div></section><div class="tools">${controls}</div></aside></main>`}

const wrap=(title,s,cls='')=>`<main class="page stack ${cls}"><div class="spread"><h1>${title}</h1>${A('home','Home','home')}</div>${s}</main>`
function historyPage(){
let data=historyData.filter(row=>filter==='All'||row[0].includes(filter))
return wrap('History',`<p>Games are saved only in this browser on this device. Clearing site data removes them.</p><div class="filters">${['All','Two Players',...levels].map(f=>B('f:'+f,f,'',filter===f?'on':'')).join('')}</div>
<div class="spread"><h3>All games · ${data.length}</h3>${B('reset','Reset Score','','link')}</div>
${data.map(([label,win,res,time])=>`<a class="gamecard" href="#${label==='Two Players'?'replay':win==='Stalemate'?'draw':'history'}" ${label!=='Two Players'&&win!=='Stalemate'?'data-sample="true"':''}><div>${label}<small>${win} · ${time}</small></div><b>${res}</b>${I('right')}</a>`).join('')||'<p>No games yet. Finished games will appear here.</p>'}${B('clear','Clear Game Data','trash','danger')}`)}
function settings(){
return wrap('Settings',`<div class="panel stack"><div class="spread"><b>Game sounds</b>${toggle('sound',sound,'Game sounds')}</div><div class="rule"></div><div class="spread"><div><b>Auto-flip board</b><p>Two Players only</p></div>${toggle('auto',auto,'Auto-flip board')}</div></div><div class="panel stack"><h3>On this device</h3><p>Anyone using this browser can see your saved games.</p>${A('history','History','history','secondary')}${B('clear','Clear Game Data','trash','danger')}</div>`)}
function help(){
const moves=['Move one square forwards or two on your first move. Capture diagonally.','Move along a row or column.','Move two squares one way and one across. You can jump over pieces.','Move diagonally.','Move straight or diagonally.','Move one square in any direction. Stay out of check.']
return wrap('How to Play',`<section class="panel stack"><h2>White moves first.</h2><p>Tap a piece, then a marked square. Trap the other king in check with no legal escape to win.</p>${[...'PRNBQK'].map((k,i)=>`<div class="bookrow">${pc(k)}<div><b>${name(k).split(' ')[1].replace(/^./,x=>x.toUpperCase())}</b><p>${moves[i]}</p></div></div>`).join('')}</section><section class="panel stack"><h3>Special moves</h3><p>Move your king two squares towards a rook to castle when it’s legal. An en passant capture is available only on the next move. A pawn on the last rank becomes a queen, rook, bishop or knight.</p><h3>When nobody wins</h3><p>Stalemate means you have no legal moves and your king is safe. We also call a draw after three identical positions or 50 moves each without a pawn move or capture.</p></section>${A(lastPage||'home','Back','left','secondary')}`)}
const close=()=>'<button class="close" aria-label="Close" data-act="cancel">'+I('close')+'</button>'
function modal(title,body,action=''){
document.querySelector('dialog')?.remove()
root.insertAdjacentHTML('beforeend',`<dialog aria-labelledby="dialogTitle"><div class="stack"><div class="spread"><h2 id="dialogTitle">${title}</h2>${close()}</div>${body}${action?'<div class="actions">'+action+'</div>':''}</div></dialog>`)
const d=document.querySelector('dialog');d.addEventListener('cancel',e=>{e.preventDefault();cancel()});d.showModal();(d.querySelector('.actions button')||d.querySelector('.promos button')||d.querySelector('button'))?.focus({preventScroll:true})}
function cancel(){document.querySelector('dialog')?.close();if(['undo','promote','result','clear','replace','draw'].includes(page))go(({undo:'duo',promote:'board',result:'final',clear:'history',replace:'resume',draw:'history'})[page])}
function show(k){
const cancelBtn=B('cancel','Cancel','','secondary')
switch(k){
case 'undo':case 'request':modal('Take back a move?',`<p>${black?'Player 2':'Player 1'}, allow ${black?'Player 1':'Player 2'} to take back their move?</p>`,B('cancel','Decline','','secondary')+B('take','Allow','','primary'));break
case 'promote':modal('Choose a piece','<p>Your pawn is ready to change.</p><div class="promos">'+[...'QRBN'].map(c=>`<button data-act="done">${pc(c)}${name(c).split(' ')[1].replace(/^./,x=>x.toUpperCase())}</button>`).join('')+'</div>');break
case 'result':case 'draw':{
const win=k==='result'
modal(win?'Checkmate':'Stalemate',`<div class="stack centre"><div class="cup">${I(win?'cup':'people')}</div><div><h2>${win?'Player 2 wins!':'It’s a draw.'}</h2><p>${win?'White is in check and can’t escape.':'Black has no legal move and isn’t in check.'}</p></div><div class="result">${win?'0–1':'½–½'}</div><p>Current score · ${win?'Player 1  1.5 · 2.5  Player 2':'You  2.5 · 1.5  Computer'}</p>${B('again','Play Again','','primary')+B('swap','Swap Colours & Play','flip','secondary')+A('home','Home','home')}</div>`);break}
case 'clear':modal('Clear game data?',`<p>This will delete ${historyData.length} finished games, your unfinished game and all scores from this browser. You can’t undo this.</p><p>Sound and board preferences will stay.</p>`,cancelBtn+B('delete','Delete All Games','','delete'));break
case 'reset':modal('Reset this score?','<p>Start a new series at zero. Your finished games will stay in History.</p>',cancelBtn+B('done','Reset Score','','primary'));break
case 'replace':modal('Replace your unfinished game?','<p>The earlier game will be lost. Neither side gets a point.</p>',A('board','Keep Playing','','secondary')+B('start','Discard & Start','','delete'));break
case 'offer':modal('Draw this game?','<p>Would you both like to finish with half a point each?</p>',B('cancel','Decline','','secondary')+B('done','Accept','','primary'));break
case 'resign':modal('Resign this game?','<p>This ends the game. Your opponent wins if they can still give checkmate.</p>',cancelBtn+B('done','Resign','','delete'));break
case 'more':modal('Game options',`<div class="menu">${A('home','Home','home')+A('help','How to Play','book')+A('replace','New Game','next')+(mode==='local'?B('offer','Offer Draw','people'):'')+B('resign','Resign','flag','danger')}</div>`);break
case 'moves':modal('Moves','<div>'+plies()+'</div>');break
case 'sample':modal('Design preview','<p>This sample follows a short opening. Use the highlighted move or browse the other screens.</p>',B('cancel','Back','','secondary')+A('catalogue','Screens','','primary'));break
case 'done':modal('Preview complete','<p>This example ends here. No saved game or score has changed.</p>',A('catalogue','Screens','','secondary')+A('home','Home','','primary'));break}}
const routes={home:'Home',resume:'Resume',setup:'Play Computer',local:'Two Players',board:'Computer game',black:'Black view',selected:'Bishop selected',hint:'Hint',duo:'Local game',undo:'Undo consent',check:'Check',promote:'Promotion',result:'Checkmate',draw:'Stalemate',history:'History',replay:'Replay',help:'How to Play',settings:'Settings',clear:'Clear data',replace:'Replace game',storage:'Save failed',error:'Engine paused',palette:'Design kit'}
function catalogue(){
return wrap('Screen guide',`<p>Chess Nook · Interactive design preview. All scores and positions are examples. No data is saved.</p><section class="panel stack"><h3>Try the opening</h3><p>Choose Play Computer, then Start Game. Select e2, then e4. Follow the sample line with Nf3, Bc4 and c3. For a capture, open Bishop selected. Other moves and the result scenes are illustrative. Reload to restore the examples.</p></section><div class="grid">${Object.entries(routes).map(([k,v])=>A(k,v,'right','secondary')).join('')}</div>`,'gallery')}
function palettePage(){return wrap('Design kit',`<h2>Colour</h2><div class="grid">${Object.entries(colours).map(([k,v])=>`<div class="colour"><div style="background:${v}"></div><span><b>${k}</b>${v}</span></div>`).join('')}</div><h2>Pieces</h2><div class="samples">${[...'KQRBNPkqrbnpkqrbnpKQRBNP'].map((p,i)=>`<div class="${(i%2+(i>=12?1:0))%2?'dark':''}">${pc(p)}</div>`).join('')}</div><h2>Actions</h2><div class="row">${Object.keys(paths).map(I).join('')}</div>${A('catalogue','Screen guide','left')}</main>`,'gallery')}
function go(k){if(location.hash==='#'+k)route();else location.hash=k}
function route(){
let p=location.hash.slice(1)||'home';if(![...Object.keys(routes),'catalogue','start','final'].includes(p))p='home'
lastPage=page==='help'?'home':page;page=p
sel=p==='selected'?'c4':p==='hint'?'c2':p==='check'?'e1':''
if(p!=='start'){mode=['duo','undo','local','replay','result','final'].includes(p)?'local':'cpu';black=p==='black';flip=black;step=({result:4,final:4,replay:3,error:1,black:1,promote:0,draw:0,check:0})[page]??6}
if(['local','setup'].includes(page)){colour=0;level=0}
render();window.scrollTo(0,0)}
function render(){
let body=({home:()=>home(false),resume:()=>home(true),replace:()=>home(true),setup:()=>setup(false),local:()=>setup(true),settings,history:historyPage,clear:historyPage,help,catalogue,palette:palettePage})[page]?.()??game()
root.innerHTML=nav()+body
if(['result','promote','undo','clear','replace','draw'].includes(page))show(page)
if(step<=(black?1:0))root.querySelector('[data-act="undo"]')?.setAttribute('disabled','')
if(page==='error')root.querySelector('[data-act="hint"]')?.setAttribute('disabled','')
if(auto&&mode==='local'&&page!=='replay')root.querySelector('[data-act="flip"]')?.setAttribute('disabled','')
document.title=(routes[page]||'Preview')+' · Chess Nook'}
function action(k){
if(!k)return
if(k==='undo'&&step<=(black?1:0))return
if(page==='error'&&k==='hint')return show('sample')
if(k.startsWith('level'))level=Number(k.at(-1))
else if(k.startsWith('side'))colour=Number(k.at(-1))
else if(k.startsWith('f:'))filter=k.slice(2)
else if(k==='auto')auto=!auto
else if(k==='sound')sound=!sound
else if(k==='start'||k==='again'||k==='swap'){
if(k==='start'){mode=page==='local'?'local':'cpu';black=colour===1||colour===2&&Math.random()<.5}else if(k==='swap')black=!black
flip=mode==='cpu'&&black;step=flip?1:0;sel='';go('start');return}
else if(k==='cancel')return cancel()
else if(k==='delete'){historyData.length=0;filter='All';if(page==='history'){render()}else go('history');return}
else if(k==='retry'){go('board');return}
else if(k==='flip')flip=!flip
else if(k==='undo'||k==='take'){
step=Math.max(mode==='cpu'&&black?1:0,step-(mode==='local'?1:2));sel='';page='start';if(mode==='local'&&auto)flip=!!(step%2)}
else if(k==='hint'){if(page==='check'){sel='e1'}else{sel=normal[step]?.[0]||'';if(step===6)page='hint';if(!sel)return show('sample')}}
else if(['first','prev','next','last'].includes(k))step=k==='first'?0:k==='last'?4:Math.max(0,Math.min(4,step+(k==='prev'?-1:1)))
else return show(k)
render();root.querySelector('[data-act="'+k+'"]')?.focus({preventScroll:true})}
function square(s){
if(['result','replay','final','draw','storage','error'].includes(page))return
if(page==='hint')page='start'
if(s===sel)sel=''
else if(targets(sel).includes(s)){
if(normal[step]?.[0]!==sel||normal[step]?.[1]!==s||special[page])return show('sample')
step=Math.min(8,step+(mode==='cpu'?2:1));sel='';page='start';if(mode==='local'&&auto)flip=!!(step%2)
}else if(targets(s).filter(Boolean).length)sel=s
else return show('sample')
render();root.querySelector('[data-sq="'+s+'"]')?.focus({preventScroll:true})}
document.addEventListener('click',e=>{if(e.target.closest('[data-sample]')){e.preventDefault();return show('sample')}let b=e.target.closest('button');if(b)b.dataset.sq?square(b.dataset.sq):action(b.dataset.act)})
document.addEventListener('keydown',e=>{if(document.querySelector('dialog'))return
if(e.key==='Escape'){if(sel){sel='';render()}else go('catalogue');return}
let sq=e.target.dataset.sq;if(!sq)return
const keys=['ArrowLeft','ArrowUp','ArrowRight','ArrowDown'],i=keys.indexOf(e.key);if(i<0)return;e.preventDefault()
let list=[...document.querySelectorAll('.sq')],idx=list.indexOf(e.target)
if((i===0&&idx%8===0)||(i===2&&idx%8===7))return
let dest=list[idx+[-1,-8,1,8][i]];if(dest){e.target.tabIndex=-1;dest.tabIndex=0;dest.focus()}})
window.addEventListener('hashchange',route);route()
