import {el,button,block,titleOf} from '/shared/dom.js';
const $=s=>document.querySelector(s),panel=$('#panel'),status=t=>$('#status').textContent=t;
async function api(path,method='GET',data){
 const r=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',...(data===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})});
 if(!r.ok){const msg=(await r.json().catch(()=>({}))).error;if(r.status===401)login();throw Error(msg||'Falha no serviço');}return r.status===204||r.headers.get('content-type')?.includes('text/plain')?null:r.json();
}
const run=fn=>async(...args)=>{try{await fn(...args);}catch(e){status(e.message);}};
const act=(name,fn)=>button(name,run(fn)),bar=(...items)=>{const n=el('div',null,{class:'toolbar'});n.append(...items);return n;};
let space,doc=null,tab='',timer,dirty=false,queue=Promise.resolve(),conflict=false,undo=[],redo=[];
const copy=structuredClone,types=['Texto','Título','Imagem','Galeria','Link','Diagrama','Nota','Experimento'];
function input(value,type='text'){const n=el('input',null,{type});n.value=value??'';return n;}
function select(values,value){const n=el('select');for(const v of values)n.append(el('option',v,{value:v}));n.value=value;return n;}
function field(label,node){const l=el('label',label,{class:'field'});l.append(node);return l;}
function download(name,text,type='application/json'){const a=el('a',null,{href:URL.createObjectURL(new Blob([text],{type})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);}
async function login(){
 $('#workspace').hidden=true;$('#login').hidden=false;const o=await api('auth/options');$('#github').hidden=!o.github;$('#login form').hidden=!o.password;if(!o.github&&!o.password)status('Configure a conta do proprietário no servidor.');
}
$('#login form').onsubmit=run(async e=>{e.preventDefault();await api('auth/login','POST',Object.fromEntries(new FormData(e.target)));e.target.reset();await init();});
async function reload(){space=await api('private/workspace');}
async function init(){await reload();$('#login').hidden=true;$('#workspace').hidden=false;status('Sessão privada ativa.');await navigate('Escritos');}
function mark(change){
 if(conflict)return;undo.push(copy(doc.data));if(undo.length>80)undo.shift();redo=[];change();schedule();
}
function schedule(){dirty=true;status('Salvamento pendente…');clearTimeout(timer);timer=setTimeout(()=>run(save)(),500);}
async function save(){
 clearTimeout(timer);
 const job=queue.then(async()=>{if(conflict)throw Error('Conflito de revisão. Exporte sua cópia e reabra a página.');if(!doc||!dirty)return;
  const item=doc,data=copy(item.data);dirty=false;
  try{const r=await api('private/docs/'+item.id,'PUT',{rev:item.rev,data});item.rev=r.rev;status('Revisão '+r.rev+' salva.');}catch(e){dirty=true;if(e.message.includes('Outra sessão'))conflict=true;throw e;}
 });queue=job.catch(()=>{});return job;
}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
const views={'Escritos':library,'Design':design,'Mídia':media,'Calendário':calendar,'Comunidade':community,'Assistente':assistant};
async function navigate(name){await save();doc=null;await reload();tab=name;panel.replaceChildren();const tabs=$('#tabs');tabs.replaceChildren();for(const k of Object.keys(views)){const b=act(k,()=>navigate(k));b.setAttribute('aria-current',String(k===name));tabs.append(b);}tabs.append(act('Encerrar sessões',async()=>{await save();await api('private/logout','POST',{});location.reload();}));views[name]();}
function library(){panel.replaceChildren(el('h2','Escritos'));const query=input('','search'),templates=select(['Em branco',...space.templates.map(t=>t.id)],'Em branco');[...templates.options].slice(1).forEach((o,i)=>o.textContent=space.templates[i].name);
 const list=el('div',null,{class:'editor-list'}),render=()=>{list.replaceChildren();for(const item of space.docs.filter(d=>JSON.stringify(d.data).toLocaleLowerCase().includes(query.value.toLocaleLowerCase())))list.append(act(titleOf(item.data)+' · '+item.data.kind+' · '+(item.published?'Publicado (r'+item.published+')':'Privado'),()=>openDoc(item.id)));};
 panel.append(bar(field('Buscar no acervo privado',query),field('Modelo',templates),act('Criar escrito',async()=>{const r=await api('private/docs','POST',templates.value==='Em branco'?{}:{template:templates.value});await openDoc(r.id);})),list);query.oninput=render;render();}
async function openDoc(id){await save();await reload();doc=space.docs.find(x=>x.id===id);dirty=false;conflict=false;undo=[];redo=[];editor();}
function bind(label,node,key){node.oninput=()=>mark(()=>doc.data[key]=node.type==='checkbox'?node.checked:node.value);return field(label,node);}
function editor(){
 const d=doc.data;panel.replaceChildren(el('h2','Mesa de escrita'));const g=el('div',null,{class:'grid'}),comments=input('','checkbox');comments.checked=d.comments;
 g.append(bind('Título',input(d.title),'title'),bind('Forma',select(['Ensaio','Fragmento','Galeria','Resenha','Projeto'],d.kind),'kind'),bind('Data de escrita',input(d.date,'date'),'date'),bind('Assunto',input(d.topic),'topic'),bind('Estado',select(['Em andamento','Concluído','Abandonado'],d.state),'state'),bind('Paleta',select(['herdar','ultramarino','oliva','vinho'],d.theme),'theme'),bind('Comentários abertos',comments,'comments'));
 const links=el('select',null,{multiple:''});for(const item of space.docs.filter(x=>x.id!==doc.id)){const o=el('option',titleOf(item.data)+(item.published?'':' (privado)'),{value:item.id});o.selected=d.links.includes(item.id);links.append(o);}links.onchange=()=>mark(()=>d.links=[...links.selectedOptions].map(o=>o.value));g.append(field('Responde a',links));panel.append(g);
 if(d.links.some(id=>!space.docs.some(x=>x.id===id)))panel.append(el('p','Há uma referência a um escrito removido.'));
 for(const [i,b] of d.blocks.entries()){
  const wrap=el('section',null,{class:'block'}),remove=act('Remover bloco',()=>{mark(()=>d.blocks.splice(i,1));editor();});
  const move=dir=>{if(i+dir>=0&&i+dir<d.blocks.length){mark(()=>[d.blocks[i],d.blocks[i+dir]]=[d.blocks[i+dir],d.blocks[i]]);editor();}};
  wrap.append(bar(el('b',b.type),act('Subir',()=>move(-1)),act('Descer',()=>move(1)),remove));
  const text=el('div',b.text,{contenteditable:'plaintext-only',role:'textbox','aria-multiline':'true','aria-label':b.type==='Experimento'?'HTML do componente':b.type,class:'bodytext'});text.oninput=()=>mark(()=>b.text=text.innerText);wrap.append(text);
  if(b.type==='Experimento'){
   const imported=input('','file');imported.accept='.html,.htm,.txt';
   imported.onchange=run(async()=>{const f=imported.files[0];if(!f)return;if(f.size>24000)throw Error('Use um componente de até 24 KB');
    const source=await f.text();if(confirm('Importar este arquivo para revisão privada? Somente marcação declarativa é exibida.')){mark(()=>b.text=source);editor();}});
   wrap.append(field('Importar HTML revisado (inclusive arquivo do GitHub)',imported));
  }
  if(b.type==='Link'){const u=input(b.href,'url');u.oninput=()=>mark(()=>b.href=u.value);wrap.append(field('Endereço',u));}
  if(['Imagem','Galeria'].includes(b.type)){
   const s=el('select',null, b.type==='Galeria'?{multiple:''}:{});if(b.type==='Imagem')s.append(el('option','Escolher imagem',{value:''}));
   for(const m of space.media){const o=el('option',m.id,{value:m.id});o.selected=b.media.includes(m.id);s.append(o);}
   const thumbs=el('div');const render=()=>{thumbs.replaceChildren();for(const id of b.media)thumbs.append(el('img',null,{src:'/api/private/media/'+id,class:'thumb',alt:b.text}));};
   s.onchange=()=>{mark(()=>b.media=[...s.selectedOptions].map(o=>o.value).filter(Boolean));render();};wrap.append(field('Mídia privada',s),thumbs);render();
  }panel.append(wrap);
 }
 const type=select(types,'Texto');panel.append(bar(field('Bloco',type),act('Adicionar bloco',()=>{mark(()=>d.blocks.push({id:crypto.randomUUID(),type:type.value,text:'',href:'',media:[]}));editor();})));
 const hist=(from,to)=>{if(from.length){to.push(copy(doc.data));doc.data=from.pop();schedule();editor();}};
 const area=el('div');
 panel.append(bar(act('Desfazer',()=>hist(undo,redo)),act('Refazer',()=>hist(redo,undo)),act('Prévia',()=>{area.replaceChildren(preview(d));}),act('Prévia celular',()=>{area.replaceChildren(preview(d,true));}),act('Revisões',async()=>{await save();const revisions=await api('private/docs/'+doc.id+'/history');area.replaceChildren(el('h3','Revisões privadas'));for(const r of revisions)area.append(act('Restaurar r'+r.rev+' · '+r.at,()=>{mark(()=>doc.data=copy(r.data));editor();}));})),area);
 panel.append(bar(act('Salvar como modelo',async()=>{const name=prompt('Nome do modelo');if(name){await api('private/templates','POST',{name,data:d});status('Modelo salvo.');}}),act('Exportar JSON',()=>download(doc.id+'.json',JSON.stringify(d,null,2))),act('Exportar Markdown',()=>download(doc.id+'.md',toMarkdown(d),'text/markdown')),act('Exportar HTML',()=>download(doc.id+'.html','<!doctype html><meta charset="utf-8">'+preview(d).outerHTML,'text/html'))));
 panel.append(bar(act('Publicar esta revisão',async()=>{await save();if(!confirm('Publicar esta revisão, incluindo as imagens, para qualquer pessoa?'))return;await api('private/docs/'+doc.id+'/publish','POST',{confirm:true,rev:doc.rev});doc.published=doc.rev;status('Revisão publicada.');editor();}),...(doc.published?[act('Retirar publicação',async()=>{if(confirm('Retirar o texto e os comentários públicos?')){await api('private/docs/'+doc.id+'/publish','DELETE');doc.published=null;status('Publicação retirada.');editor();}})]:[]),act('Excluir escrito',async()=>{if(confirm('Excluir escrito, publicação, comentários e revisões deste banco?')){await save();await api('private/docs/'+doc.id,'DELETE');await navigate('Escritos');}})));
}
function preview(d,small=false){const n=el('article',null,{class:'preview'+(small?' small':'')});n.dataset.theme=d.theme==='herdar'?space.design.data.theme:d.theme;n.append(el('small',d.kind+' · '+d.date),el('h2',titleOf(d)));for(const b of d.blocks)n.append(block(b,id=>'/api/private/media/'+id));return n;}
function toMarkdown(d){return '# '+titleOf(d)+'\n\n'+d.blocks.map(b=>({'Título':'## '+b.text,'Nota':'> '+b.text,'Link':'['+b.text+']('+b.href+')','Imagem':b.media.map(id=>'!['+b.text+'](media/'+id+'.webp)').join('\n'),'Galeria':b.media.map(id=>'!['+b.text+'](media/'+id+'.webp)').join('\n')})[b.type]||b.text).join('\n\n');}
function design(){
 let draft=copy(space.design.data);panel.replaceChildren(el('h2','Design do arquivo'));const fields=el('div',null,{class:'grid'}),pre=el('div',null,{class:'compare'});
 const thumbnail=(d,label)=>{const n=el('article',null,{class:'preview','data-theme':d.theme});n.style.fontFamily=d.font;n.style.backgroundColor=d.texture==='papel'?'#efe9d9':'white';n.style.maxWidth=d.width==='larga'?'':'29rem';n.append(el('small',label),el('h3',d.name));const hero=el('div',d.intro),archive=el('h3','O arquivo');hero.style.padding='2rem 1rem';hero.style.background='linear-gradient(#17263166,#17263199),url(/shared/horizonte.webp) center / cover';hero.style.color='white';n.append(...(d.layout==='arquivo'?[archive,hero]:[hero,archive]),el('small',d.footer));return n;};
 const versions=select(space.designs.map(v=>String(v.rev)),String(space.design.rev));const paint=()=>pre.replaceChildren(thumbnail(draft,'Em edição'),thumbnail(space.designs.find(v=>v.rev===Number(versions.value)).data,'Revisão '+versions.value));versions.onchange=paint;
 const options={theme:['ultramarino','oliva','vinho'],texture:['papel','lisa'],layout:['paisagem','arquivo'],font:['serif','sans-serif'],width:['normal','larga']};
 for(const [key,label] of Object.entries({name:'Cabeçalho',intro:'Apresentação',footer:'Rodapé',theme:'Paleta',texture:'Textura',layout:'Primeira seção',font:'Tipografia',width:'Largura da leitura'})){const n=options[key]?select(options[key],draft[key]):input(draft[key]);n.oninput=()=>{draft[key]=n.value;paint();};fields.append(field(label,n));}
 const persist=async()=>{const v=await api('private/design','POST',{rev:space.design.rev,data:draft});space.design=v;return v;};
 panel.append(fields,bar(field('Comparar com revisão',versions),act('Restaurar como cópia',async()=>{draft=space.designs.find(v=>v.rev===Number(versions.value)).data;await persist();await navigate('Design');}),act('Salvar cópia privada',async()=>{await persist();await navigate('Design');}),act('Publicar design',async()=>{if(confirm('Aplicar este design ao site público?')){const v=await persist();await api('private/design/publish','POST',{rev:v.rev,confirm:true});await navigate('Design');status('Design publicado.');}})),pre);paint();}
function media(){panel.replaceChildren(el('h2','Mídia privada'));const file=input('','file');file.accept='image/jpeg,image/png,image/webp';panel.append(field('Adicionar imagem (até 8 MB)',file));file.onchange=run(async()=>{const f=file.files[0];if(!f)return;const r=await fetch('/api/private/media',{method:'POST',headers:{'Content-Type':f.type},body:f});if(!r.ok)throw Error((await r.json()).error);await navigate('Mídia');status('Imagem convertida em WebP sem metadados de origem.');});const g=el('div',null,{class:'media-grid'});for(const m of space.media){const fig=el('figure');fig.append(el('img',null,{class:'thumb',src:'/api/private/media/'+m.id,alt:'Imagem privada '+m.id}),el('figcaption',m.id),act('Excluir imagem',async()=>{if(confirm('Excluir esta imagem do banco?')){await api('private/media/'+m.id,'DELETE');await navigate('Mídia');}}));g.append(fig);}panel.append(g);}
function calendar(){panel.replaceChildren(el('h2','Calendário de escrita'));for(const d of [...space.docs].sort((a,b)=>a.data.date.localeCompare(b.data.date)))panel.append(bar(el('time',d.data.date),act(titleOf(d.data),()=>openDoc(d.id))));}
function community(){panel.replaceChildren(el('h2','Comunidade'),el('h3','Moderação'));for(const c of space.comments)panel.append(bar(el('span',(c.reported?'Denunciado · ':'')+c.body),...['Remover','Bloquear e remover'].map((s,i)=>act(s,async()=>{if(confirm(s+' esta contribuição?')){await api('private/comments/'+c.id+'?block='+i,'DELETE');await navigate('Comunidade');}}))));
 panel.append(el('h3','Leitura agregada'));for(const e of space.events)panel.append(el('p',[e.day,e.kind,space.docs.find(d=>d.id===e.post)?.data.title||e.post,e.target,e.n].filter(Boolean).join(' · ')));
 panel.append(el('h3','Newsletter'),el('p',space.readers+' inscrições confirmadas'));if(!space.mail){panel.append(el('p','Envio depende de SMTP configurado.'));return;}const subject=input(''),body=el('textarea');panel.append(field('Assunto',subject),field('Carta',body),act('Enviar newsletter',async()=>{if(confirm('Enviar aos inscritos confirmados?')){const r=await api('private/newsletter','POST',{confirm:true,subject:subject.value,text:body.value});status(r.sent+' mensagens aceitas pelo SMTP.');}}));}
function assistant(){panel.replaceChildren(el('h2','Assistente privado'));const text=el('textarea'),out=el('pre');panel.append(field('Trecho autorizado e instruções',text),act('Exportar trecho para Codex',()=>download('trecho-autorizado.txt',text.value,'text/plain')));if(space.ai)panel.append(act('Consultar provedor',async()=>{if(confirm('Enviar somente este campo ao provedor configurado?'))out.textContent=(await api('private/ai','POST',{text:text.value,consent:true})).text;}));else panel.append(el('p','Integração remota desativada.'));panel.append(out);}
run(init)();
