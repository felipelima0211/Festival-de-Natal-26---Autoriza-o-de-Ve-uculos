import './style.css';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const CONFIG_OK = /^https:\/\/\S+$/.test(SUPABASE_URL || "") && !/SEU-PROJETO/.test(SUPABASE_URL) && !!SUPABASE_ANON_KEY && !/cole-aqui/.test(SUPABASE_ANON_KEY);
const sb = CONFIG_OK ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } }) : null;

// Funções do servidor (Supabase)
const api = {
  async listarLojas() {
    const { data, error } = await sb.rpc('listar_lojas');
    if (error) throw error;
    return data.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  },
  async cadastrar(d) {
    const { data, error } = await sb.rpc('solicitar_autorizacao', {
      p_loja: d.loja, p_modelo: d.modelo, p_placa: d.placa,
      p_aceite: !!d.aceite, p_site: d.site || '', p_tempo: Math.round(d.tempo || 0)
    });
    if (error) throw error;
    return data;
  },
  async verificar(codigo) {
    const { data, error } = await sb.rpc('verificar_autorizacao', { p_codigo: codigo });
    if (error) throw error;
    return data;
  }
};

// Encadeamento simples: servidor().withSuccessHandler(fn).withFailureHandler(fn).nomeDaFuncao(args)
function servidor() {
  let ok = () => {}, falha = () => {};
  const cadeia = {
    withSuccessHandler(f) { ok = f; return cadeia; },
    withFailureHandler(f) { falha = f; return cadeia; }
  };
  Object.keys(api).forEach(nome => {
    cadeia[nome] = (...args) => {
      if (!sb) { falha(new Error('Chaves do Supabase não configuradas (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY).')); return; }
      api[nome](...args).then(ok, e => { console.error(e); falha(e); });
    };
  });
  return cadeia;
}

(function(){
  var Q = new URLSearchParams(location.search);
  var CODIGO = (Q.get('c') || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  var PORTARIA = Q.get('p') ? '1' : '';
  var URL_APP = location.origin + location.pathname;
  var EVENTO = 'Festival de Natal 26', MAX = '3';
  var app = document.getElementById('app');
  var abertoEm = Date.now();

  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}

  // ---------------- PORTARIA: digitar o código ----------------
  if (PORTARIA && !CODIGO) {
    document.getElementById('subtitulo').textContent = 'Portaria · conferência de autorização';
    telaPortaria();
    return;
  }
  function telaPortaria(){
    app.innerHTML = '<form class="card" id="fp" autocomplete="off">' +
      '<label for="cod">Código da autorização</label>' +
      '<input id="cod" placeholder="FN26-XXXX-XXXX" style="text-transform:uppercase;letter-spacing:.1em;font-weight:700;text-align:center;font-size:20px">' +
      '<button type="submit">Conferir</button></form>';
    var cod=document.getElementById('cod');
    cod.addEventListener('input', function(){
      var v=cod.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,12);
      cod.value=[v.slice(0,4),v.slice(4,8),v.slice(8,12)].filter(Boolean).join('-');
    });
    document.getElementById('fp').addEventListener('submit', function(ev){
      ev.preventDefault();
      app.innerHTML='<div class="card carregando">Consultando…</div>';
      servidor().withSuccessHandler(function(r){ mostrarVerificacao(r); voltarPortaria(); })
        .withFailureHandler(function(){ app.innerHTML='<div class="card verif invalido"><h2>Erro na consulta</h2></div>'; voltarPortaria(); })
        .verificar(cod.value);
    });
    cod.focus();
  }
  function voltarPortaria(){
    var b=document.createElement('button'); b.textContent='Conferir outro código'; b.onclick=telaPortaria;
    app.insertBefore(b, app.children[1] || null);
  }

  // ---------------- TELA DE VERIFICAÇÃO (link do código) ----------------
  if (CODIGO) {
    document.getElementById('subtitulo').textContent = 'Conferência de autorização';
    servidor().withSuccessHandler(mostrarVerificacao)
      .withFailureHandler(function(){ app.innerHTML = '<div class="card verif invalido"><h2>Erro na consulta</h2><p>Tente novamente.</p></div>'; })
      .verificar(CODIGO);
    return;
  }

  function mostrarVerificacao(r){
    if (r.status === 'ATIVO') {
      app.innerHTML =
        '<div class="card verif valido"><div class="icone">✓</div><h2>Veículo autorizado</h2>' +
        '<div class="dados"><span class="lojaV">'+esc(r.loja)+'</span><b>'+esc(r.modelo)+'</b></div>' +
        '<div class="placaBR"><div class="faixa">BRASIL</div><div class="num">'+esc(formatarPlaca(r.placa))+'</div></div>' +
        '<div class="dados">Código: <b style="color:#e6bb3f">'+esc(r.codigo)+'</b><br><span style="font-size:13px">Cadastrado em '+esc(r.data)+'</span></div>' +
        '<div class="relogio">Consulta ao vivo · <b id="hora"></b></div></div>' + regrasHTML(true);
      relogio();
    } else {
      var titulo = r.status === 'REVOGADO' ? 'Autorização revogada' : 'Código não encontrado';
      app.innerHTML =
        '<div class="card verif invalido"><div class="icone">✕</div><h2>'+titulo+'</h2>' +
        '<p style="color:#6b6b66">Este veículo <b>não</b> está autorizado a entrar.</p>' +
        '<div class="relogio">Consulta ao vivo · <b id="hora"></b></div></div>';
      relogio();
    }
  }

  function relogio(){
    var el = document.getElementById('hora');
    function t(){ if(el) el.textContent = new Date().toLocaleString('pt-BR'); }
    t(); setInterval(t, 1000);
  }

  // ---------------- FORMULÁRIO ----------------
  function regrasHTML(curto){
    return '<div class="card regras"><h2>Regras de acesso</h2><ul>' +
      '<li>Serão autorizados <strong>somente '+esc(MAX)+' carros por loja</strong>, exclusivamente para descarregamento de itens.</li>' +
      '<li>O veículo deve ser <strong>retirado logo após o descarregamento</strong>.</li>' +
      '<li><strong>Não é permitido</strong> o uso de Uber nem de outros aplicativos de transporte ou entrega.</li>' +
      (curto ? '' : '<li>Por gentileza, programe-se com antecedência.</li>') +
      '</ul></div>';
  }

  function renderForm(lojas){
    var opts = '<option value="">Selecione a loja</option>' + lojas.map(function(l){
      return l.lotada
        ? '<option value="'+esc(l.nome)+'" data-lotada="1">'+esc(l.nome)+' (completa)</option>'
        : '<option value="'+esc(l.nome)+'">'+esc(l.nome)+'</option>';
    }).join('');
    app.innerHTML = regrasHTML(false) +
      '<form class="card" id="f" autocomplete="off" novalidate>' +
        '<label for="loja">Loja</label><select id="loja" required>'+opts+'</select>' +
        '<label for="modelo">Modelo do veículo</label>' +
        '<input id="modelo" maxlength="40" placeholder="Ex.: Fiat Fiorino branca" required>' +
        '<label for="placa">Placa do veículo</label>' +
        '<input id="placa" maxlength="8" placeholder="ABC1D23" required>' +
        '<div class="hp" aria-hidden="true"><label>Site<input id="site" tabindex="-1" autocomplete="off"></label></div>' +
        '<label class="aceite"><input type="checkbox" id="aceite"><span>Li e concordo com as regras: retirarei o veículo logo após o descarregamento e não usarei Uber ou apps de entrega.</span></label>' +
        '<div class="erro" id="erro"></div>' +
        '<button type="submit" id="btn">Solicitar autorização</button>' +
      '</form>' +
      '<div class="rodape">Cada autorização gera um código único, conferido na portaria.</div>';

    var placa = document.getElementById('placa');
    placa.addEventListener('input', function(){
      var v = placa.value.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,7);
      placa.value = v.length > 3 ? v.slice(0,3)+'-'+v.slice(3) : v;
    });
    var selLoja = document.getElementById('loja');
    selLoja.addEventListener('change', function(){
      var op = selLoja.options[selLoja.selectedIndex];
      var btn = document.getElementById('btn');
      if (op && op.dataset.lotada) {
        mostrarErro('Para a loja ' + op.value + ', os ' + MAX + ' veículos já foram cadastrados.');
        btn.disabled = true;
      } else {
        document.getElementById('erro').style.display = 'none';
        btn.disabled = false;
      }
    });
    document.getElementById('f').addEventListener('submit', enviar);
  }

  function mostrarErro(msg){ var e=document.getElementById('erro'); e.textContent=msg; e.style.display='block'; }

  function enviar(ev){
    ev.preventDefault();
    var g = function(id){return document.getElementById(id);};
    g('erro').style.display='none';
    var dados = {
      loja: g('loja').value, placa: g('placa').value,
      modelo: g('modelo').value, aceite: g('aceite').checked, site: g('site').value,
      tempo: Date.now() - abertoEm
    };
    if (!dados.loja) return mostrarErro('Selecione a loja.');
    if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(dados.placa.replace(/-/g,''))) return mostrarErro('Placa inválida. Use ABC1234 ou ABC1D23.');
    if (dados.modelo.trim().length < 2) return mostrarErro('Informe o modelo do veículo.');
    if (!dados.aceite) return mostrarErro('Confirme que leu as regras.');
    var btn = g('btn'); btn.disabled = true; btn.textContent = 'Solicitando…';
    servidor()
      .withSuccessHandler(function(r){
        if (r && r.ok) return sucesso(r);
        btn.disabled=false; btn.textContent='Solicitar autorização'; mostrarErro((r && r.erro) || 'Não foi possível concluir.');
      })
      .withFailureHandler(function(){ btn.disabled=false; btn.textContent='Solicitar autorização'; mostrarErro('Falha de conexão. Tente novamente.'); })
      .cadastrar(dados);
  }

  // ---------------- SUCESSO + IMAGEM ----------------
  function sucesso(r){
    var link = URL_APP + '?c=' + encodeURIComponent(r.codigo);
    faixa(false);
    app.innerHTML =
      '<div class="card"><div class="ok-topo"><h2>Veículo autorizado com sucesso!</h2>' +
      '<div class="ok-loja">'+esc(r.loja)+'</div>' +
      '<div class="placaBR"><div class="faixa">BRASIL</div><div class="num">'+esc(formatarPlaca(r.placa))+'</div></div>' +
      '<div class="ok-cod"><span>Código</span>'+esc(r.codigo)+'</div></div>' +
      '<button id="baixar">Salvar imagem na galeria</button>' +
      '<button class="sec" id="copiar">Copiar link da autorização</button>' +
      '<button class="sec" id="nova">Cadastrar outro veículo</button></div>';
    var url = gerarImagem(r, link), nome = 'autorizacao-' + r.placa + '.png';
    document.getElementById('baixar').onclick = function(){
      var baixar = function(){
        var a = document.createElement('a'); a.href = url; a.download = nome;
        document.body.appendChild(a); a.click(); a.remove();
      };
      // No celular, abre o menu de compartilhar, que tem a opção "Salvar imagem" na galeria
      fetch(url).then(function(res){ return res.blob(); }).then(function(blob){
        var arq = new File([blob], nome, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [arq] })) {
          return navigator.share({ files: [arq], title: 'Autorização ' + r.codigo }).catch(function(e){ if (e && e.name !== 'AbortError') baixar(); });
        }
        baixar();
      }).catch(baixar);
    };
    document.getElementById('copiar').onclick = function(){
      var b = this;
      var ok = function(){ b.textContent = 'Link copiado ✓'; };
      if (navigator.clipboard) navigator.clipboard.writeText(link).then(ok, function(){ prompt('Copie o link:', link); });
      else prompt('Copie o link:', link);
    };
    document.getElementById('nova').onclick = function(){ abertoEm = Date.now(); faixa(true); carregarForm(); };
    window.scrollTo(0,0);
  }

  function faixa(mostrar){ var f = document.querySelector('.faixa-sub'); if (f) f.style.display = mostrar ? '' : 'none'; }

  function formatarPlaca(p){ return p.slice(0,3)+'-'+p.slice(3); }

  function gerarImagem(r, link){
    // 9:16 (1080x1920) — a moldura da arte do Festival envolve toda a autorização
    var W=1080, H=1920, c=document.createElement('canvas'); c.width=W; c.height=H;
    var x=c.getContext('2d'), VERDE='#163e1f', OURO='#e6bb3f', CREME='#fbf6ec';
    var bn=document.getElementById('banner');
    var nw=bn.naturalWidth||1400, nh=bn.naturalHeight||790, k=nw/W, AH=Math.round(H*0+W*nh/nw); // altura da arte em 1080
    x.fillStyle=VERDE; x.fillRect(0,0,W,H);
    var CORTE=Math.round(AH*0.72);         // linha onde a arte é dividida (abaixo do título)
    var BASE=AH-CORTE;                      // altura da parte de baixo da arte
    var MEIO=H-CORTE-BASE;                  // altura a preencher com as laterais
    var LAT=Math.round(W*0.2);              // largura das laterais de folhagem
    var T=MEIO/4;                           // 4 blocos espelhados = emendas contínuas
    function pedaco(sx,sy,sw,sh,dx,dy,dw,dh,flip){
      x.save();
      if (flip){ x.translate(0,dy+dh); x.scale(1,-1); dy=0; }
      x.drawImage(bn,sx*k,sy*k,sw*k,sh*k,dx,dy,dw,dh);
      x.restore();
    }
    try {
      pedaco(0,0,W,CORTE,0,0,W,CORTE,false);                       // topo com o título
      pedaco(0,CORTE,W,BASE,0,H-BASE,W,BASE,false);                 // base com folhagens
      for (var i=0;i<4;i++){
        var dy=CORTE+i*T, flip=(i%2===0);
        pedaco(0,CORTE-T,LAT,T,0,dy,LAT,T,flip);                    // lateral esquerda
        pedaco(W-LAT,CORTE-T,LAT,T,W-LAT,dy,LAT,T,flip);            // lateral direita
      }
      // desce o logotipo central (título + logos) para ficar simétrico na moldura
      var DESCE=90, areas=[[376,182,334,256],[226,290,144,38],[736,288,72,40]]; // título, porumlegado, Zion
      x.fillStyle=VERDE;
      areas.forEach(function(a){ x.fillRect(a[0],a[1],a[2],a[3]); });
      areas.forEach(function(a){ pedaco(a[0],a[1],a[2],a[3],a[0],a[1]+DESCE,a[2],a[3],false); });
      // suaviza a borda interna das laterais
      var gE=x.createLinearGradient(LAT-70,0,LAT,0); gE.addColorStop(0,'rgba(22,62,31,0)'); gE.addColorStop(1,VERDE);
      x.fillStyle=gE; x.fillRect(LAT-70,CORTE,72,MEIO);
      var gD=x.createLinearGradient(W-LAT+70,0,W-LAT,0); gD.addColorStop(0,'rgba(22,62,31,0)'); gD.addColorStop(1,VERDE);
      x.fillStyle=gD; x.fillRect(W-LAT-2,CORTE,72,MEIO);
    } catch(e) {}

    x.textAlign='center';
    var CX=W/2, LARG=W-2*LAT-40, y=CORTE+270;
    // rótulo
    x.fillStyle=OURO; x.font='700 28px Inter, sans-serif';
    x.fillText('A U T O R I Z A Ç Ã O   D E   A C E S S O', CX, y);
    // LOJA — maior destaque
    y+=120;
    var tam=92, linhas;
    for (; tam>=50; tam-=4){
      linhas=quebrar(x, r.loja, '800 '+tam+'px Inter, sans-serif', LARG, 2);
      if (linhas.every(function(l){ return x.measureText(l).width<=LARG; })) break;
    }
    x.fillStyle='#fff'; x.font='800 '+tam+'px Inter, sans-serif';
    linhas.forEach(function(l,i){ x.fillText(l, CX, y+i*(tam+8), LARG); });
    y+=(linhas.length-1)*(tam+8);
    // ornamento
    y+=60; x.fillStyle=OURO; x.font='400 34px serif'; x.fillText('✦', CX, y);
    x.fillRect(CX-170,y-12,120,2); x.fillRect(CX+50,y-12,120,2);
    // MODELO
    y+=95; x.fillStyle=CREME; x.font='600 54px Inter, sans-serif'; x.fillText(r.modelo, CX, y, LARG);
    // PLACA (50% menor)
    var pw=360, ph=110, px=CX-pw/2, py=y+40;
    x.fillStyle='#fff'; arred(x,px,py,pw,ph,12); x.fill();
    x.lineWidth=5; x.strokeStyle='#111'; arred(x,px,py,pw,ph,12); x.stroke();
    x.save(); arred(x,px+3,py+3,pw-6,27,9); x.clip(); x.fillStyle='#1b3f9a'; x.fillRect(px,py,pw,30); x.restore();
    x.fillStyle='#fff'; x.font='700 16px Inter, sans-serif'; x.fillText('B R A S I L', CX, py+22);
    x.fillStyle='#111'; x.font='800 62px Inter, sans-serif'; x.fillText(formatarPlaca(r.placa), CX, py+94);
    // CÓDIGO
    y=py+ph+100;
    x.fillStyle='rgba(255,255,255,.7)'; x.font='600 26px Inter, sans-serif'; x.fillText('CÓDIGO DE AUTORIZAÇÃO', CX, y);
    x.fillStyle=OURO; x.font='800 70px Inter, sans-serif'; x.fillText(r.codigo, CX, y+80, LARG);
    // regras
    y+=170;
    x.fillStyle='#ff3b3b'; x.font='700 30px Inter, sans-serif';
    x.fillText('Retirar o veículo logo após descarregar', CX, y, LARG);
    x.fillText('Proibido Uber e apps de entrega', CX, y+44, LARG);
    x.fillStyle='rgba(255,255,255,.6)'; x.font='500 24px Inter, sans-serif';
    x.fillText('Emitido em ' + r.data, CX, y+100, LARG);
    return c.toDataURL('image/png');
  }

  function quebrar(x, texto, fonte, max, maxLinhas){
    x.font=fonte; var pal=String(texto).split(' '), linhas=[], atual='';
    pal.forEach(function(p){ var t=atual?atual+' '+p:p; if (x.measureText(t).width>max && atual){ linhas.push(atual); atual=p; } else atual=t; });
    if (atual) linhas.push(atual);
    if (linhas.length>maxLinhas){ linhas=linhas.slice(0,maxLinhas-1).concat([linhas.slice(maxLinhas-1).join(' ')]); }
    return linhas;
  }

  function arred(x,a,b,w,h,r){ x.beginPath(); x.moveTo(a+r,b); x.arcTo(a+w,b,a+w,b+h,r); x.arcTo(a+w,b+h,a,b+h,r); x.arcTo(a,b+h,a,b,r); x.arcTo(a,b,a+w,b,r); x.closePath(); }

  function carregarForm(){
    app.innerHTML = '<div class="card carregando">Carregando…</div>';
    servidor().withSuccessHandler(renderForm)
      .withFailureHandler(function(e){ app.innerHTML='<div class="card">Não foi possível carregar as lojas. Atualize a página.<div style="margin-top:8px;font-size:12px;color:#fbf6ecb3">Detalhe: '+esc((e && (e.message || e.hint)) || 'erro de conexão')+'</div></div>'; })
      .listarLojas();
  }

  // Garante que as fontes estejam prontas antes de desenhar a imagem
  if (document.fonts && document.fonts.load) { document.fonts.load('800 40px Fraunces'); document.fonts.load('800 40px Inter'); }
  carregarForm();
})();
