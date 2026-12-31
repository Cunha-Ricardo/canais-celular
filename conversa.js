// SPDX-License-Identifier: LicenseRef-PolyForm-Shield-1.0.0
// Projeto Canais · Vinicius Freitas · github.com/VincFreitas/projeto-canais
// Conversa com o Diretor Carlos (darkops/conversa.py), em tela cheia. O celular só grava o que o dono escreveu em
// controle/conversa-dono.json; o conversa.yml da nuvem responde em controle/conversa.json e muda a equipe. Texto da
// conversa entra na página só por textContent, como no resto do app.
"use strict";

const conversa = {enviando: [], desfazendo: new Set(), relogio: 0, desde: 0, falhou: ""};
const DEMOROU_S = 240;
const COMECOS = ["Como foi hoje?", "O que eu faço agora?", "Por que os vídeos caíram?", "Cobra o roteirista"];
const temCarlos = () => !!(estado.perfil && estado.perfil.diretor);
const doCarlos = () => (estado.conversa && estado.conversa.mensagens) || [];
const ordensDoDono = (agente) => ((estado.conversa && estado.conversa.ordens) || []).filter((o) => o.texto && !o.cancelada &&
  (!o.ate || o.ate >= agoraNoFuso(fuso(estado.perfil)).slice(0, 10)) && (!agente || o.agente === agente));

// o que já está na conversa, mais o que o dono mandou e a nuvem ainda não leu, mais a última cobrança dele
function mensagensDaConversa() {
  const vistas = new Set(doCarlos().map((m) => m.id));
  const lidas = new Set((estado.conversa && estado.conversa.lidas) || []);
  const minhas = [...((estado.conversaDono && estado.conversaDono.mensagens) || []), ...conversa.enviando]
    .filter((m, i, t) => !vistas.has(m.id) && !lidas.has(m.id) && t.findIndex((x) => x.id === m.id) === i)
    .map((m) => ({...m, de: "dono", esperando: true}));
  const ed = (estado.diretor && estado.diretor.ultima) || {};
  const cobranca = ed.chave && ed.feito_em ? [{id: "cobranca-" + ed.chave, de: "diretor", quando: ed.feito_em, cobranca: ed, texto: ed.abertura || ""}] : [];
  const hora = (m) => Date.parse(m.quando) || 0;
  return [...cobranca, ...doCarlos()].sort((a, b) => hora(a) - hora(b)).concat(minhas);
}
function esperandoResposta() {
  const ultima = doCarlos()[doCarlos().length - 1];
  return mensagensDaConversa().some((m) => m.esperando) || !!(ultima && ultima.de === "dono");
}
function ultimaDoCarlos() {
  const dele = mensagensDaConversa().filter((m) => m.de === "diretor");
  return dele[dele.length - 1] || null;
}
const CHAVE_LIDA = () => "canais-conversa-lida-" + estado.canal;
function conversaNova() {  // resposta que o dono ainda não abriu (a cobrança já tem o aviso dela)
  const u = doCarlos().filter((m) => m.de === "diretor").pop();
  return !!u && localStorage.getItem(CHAVE_LIDA()) !== u.id;
}

// ---------- desenho
function diaLegivel(quando) {
  const dia = (d) => d.toLocaleDateString("pt-BR"), d = new Date(quando), ontem = new Date(Date.now() - 864e5);
  if (isNaN(d)) return "";
  return dia(d) === dia(new Date()) ? "Hoje" : dia(d) === dia(ontem) ? "Ontem" :
    d.toLocaleDateString("pt-BR", {weekday: "long", day: "numeric", month: "long"});
}
function feitoPeloCarlos(a) {
  const volta = a.ok && !a.desfeita && ["ordem", "cancelar", "mudar"].includes(a.tipo), indo = conversa.desfazendo.has(a.id);
  const [titulo, ...resto] = a.texto.split(": ");  // "Ordem para o Roteirista: a Bia entra..."
  return el("div", {classe: "feito" + (a.desfeita ? " desfeito" : a.ok ? "" : " negado")},
    icone(a.ok ? "certo" : "x"), resto.length ? el("span", {classe: "feito-texto"}, el("b", {texto: titulo}), resto.join(": ")) :
      el("span", {classe: "feito-texto", texto: a.texto}),
    volta ? el("button", {type: "button", classe: "feito-volta", texto: indo ? "Desfazendo…" : "Desfazer",
      ...(indo ? {disabled: ""} : {}), onclick: () => desfazerNaConversa(a.id)}) :
      a.desfeita ? el("span", {classe: "feito-volta", texto: "Desfeito"}) : null);
}
function balao(m) {
  const minha = m.de === "dono", d = new Date(m.quando);
  const hora = isNaN(d) ? "" : d.toLocaleTimeString("pt-BR", {hour: "2-digit", minute: "2-digit"});
  const corpo = [el("p", {classe: "msg-texto", texto: m.texto})];
  if (m.cobranca) {
    for (const c of (m.cobranca.cobrancas || []).slice(0, 3))
      corpo.push(el("p", {classe: "msg-cobranca"}, el("b", {texto: (c.agente === "dono" ? "Você" : NOME_AGENTE[c.agente] || c.agente) + ": "}), c.texto));
    corpo.push(el("button", {type: "button", classe: "feito-volta", texto: "Ver a cobrança inteira", onclick: () => fecharConversa("diretor")}));
  }
  corpo.push(el("span", {classe: "msg-hora hora", texto: m.esperando ? (m.falhou ? "não enviada" : "enviando") : hora}));
  return el("div", {classe: "msg-linha" + (minha ? " minha" : "")},
    el("div", {classe: "msg"}, ...corpo),
    (m.acoes || []).length ? el("div", {classe: "feitos"}, ...m.acoes.map(feitoPeloCarlos)) : null,
    m.falhou ? el("button", {type: "button", classe: "feito-volta", texto: "Tentar de novo", onclick: () => reenviar(m.id)}) : null);
}
function situacaoDaConversa() {
  if (!esperandoResposta()) {
    const ed = (estado.diretor && estado.diretor.ultima) || {};
    return ed.chave ? `Diretor da equipe · nota ${ed.nota}/10` : "Diretor da equipe";
  }
  const s = (Date.now() - conversa.desde) / 1000;
  if (((estado.conversa || {}).estado || {}).situacao === "pensando") return "Escrevendo…";
  return s < 100 ? "Responde em cerca de 1 minuto" : s < DEMOROU_S ? "Demorando mais que o normal" : "Ainda sem resposta";
}
function desenharConversa() {
  if ($("tela-conversa").hidden) return;
  const corpo = $("conversa-corpo"), noFim = corpo.scrollHeight - corpo.scrollTop - corpo.clientHeight < 80;
  const lista = mensagensDaConversa(), blocos = [];
  let dia = "";
  if (!lista.some((m) => !m.cobranca))
    blocos.push(balao({de: "diretor", quando: "", texto: "Fala, chefe. Pergunta, reclama ou manda. O que é da equipe eu resolvo na hora: dou ordem, " +
      "mudo a produção, peço vídeo. Aprovar, publicar e responder comentário continua com você."}));
  for (const m of lista) {
    const d = m.quando ? diaLegivel(m.quando) : "";
    if (d && d !== dia) blocos.push(el("div", {classe: "msg-dia", texto: dia = d}));
    blocos.push(balao(m));
  }
  const pensando = esperandoResposta() && !conversa.falhou;
  if (pensando) blocos.push(el("div", {classe: "msg-linha"}, el("div", {classe: "msg pensando", "aria-label": "O Carlos está escrevendo"},
    el("i"), el("i"), el("i"))));
  corpo.replaceChildren(...blocos);
  if (noFim || conversa.rolar) corpo.scrollTop = corpo.scrollHeight;
  conversa.rolar = false;
  $("conversa-situacao").textContent = situacaoDaConversa();
  $("conversa-chamar").hidden = !(pensando && (Date.now() - conversa.desde) / 1000 >= DEMOROU_S);
  const ultima = doCarlos()[doCarlos().length - 1];
  const chips = pensando ? [] : ultima && (ultima.sugestoes || []).length ? ultima.sugestoes : COMECOS;
  $("conversa-sugestoes").replaceChildren(...chips.map((t) => el("button", {type: "button", classe: "chip", texto: t, onclick: () => mandar(t)})));
  $("conversa-sugestoes").hidden = !chips.length;
  if (ultima && ultima.de === "diretor") localStorage.setItem(CHAVE_LIDA(), ultima.id);
}

// ---------- abrir, fechar e o teclado do celular
function ajustarAoTeclado() {  // no iPhone o teclado cobre a tela sem encolher a página: a conversa segue a parte visível
  const v = window.visualViewport, t = $("tela-conversa");
  if (!v || t.hidden) return;
  t.style.height = v.height + "px"; t.style.transform = `translateY(${v.offsetTop}px)`;
  $("conversa-corpo").scrollTop = $("conversa-corpo").scrollHeight;
}
function abrirConversa(texto = "") {
  const t = $("tela-conversa");
  if (t.hidden) {
    t.hidden = false;
    document.body.classList.add("em-conversa");
    for (const n of document.querySelectorAll(".topo, main, #abas")) n.inert = true;
    if (location.hash !== "#conversa") history.pushState({conversa: true}, "", "#conversa");
  }
  conversa.rolar = true; conversa.desde = conversa.desde || Date.now();
  const campo = $("conversa-texto");
  if (texto) { campo.value = texto; crescer(); }
  desenharConversa(); ajustarAoTeclado();
  if (texto || matchMedia("(pointer: fine)").matches) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
  lerConversa().then(() => { desenharConversa(); acompanhar(); }).catch(() => {});
}
function fecharConversa(agente = "", peloVoltar = false) {
  const t = $("tela-conversa");
  if (t.hidden) return;
  t.hidden = true; t.style.height = t.style.transform = "";
  clearTimeout(conversa.relogio);
  document.body.classList.remove("em-conversa");
  for (const n of document.querySelectorAll(".topo, main, #abas")) n.inert = false;
  if (!peloVoltar && location.hash === "#conversa") {
    if (agente) history.replaceState(null, "", location.pathname + location.search); else history.back();
  }
  if (agente) abrirAgente(agente); else if (estado.aba === "monitor") desenharMonitor();
}

// ---------- ler e gravar
async function lerConversa() {
  const de = estado.canal, [c, d, dir] = await Promise.all([lerJson(`${base()}/controle/conversa.json`),
    lerJson(`${base()}/controle/conversa-dono.json`), lerJson(`${base()}/controle/diretor.json`)]);
  if (de !== estado.canal) return;
  estado.conversa = c || estado.conversa || {}; estado.conversaDono = d || estado.conversaDono || {}; estado.diretor = dir || estado.diretor;
  const acoes = doCarlos().flatMap((m) => m.acoes || []);
  for (const id of [...conversa.desfazendo]) {
    const a = acoes.find((x) => x.id === id), o = (estado.conversa.ordens || []).find((x) => x.id === id);
    if ((a && a.desfeita) || (o && o.cancelada) || ((estado.conversa.desfeitos || []).includes(id))) conversa.desfazendo.delete(id);
  }
  const chegou = new Set([...doCarlos().map((m) => m.id), ...((estado.conversaDono.mensagens || []).map((m) => m.id))]);
  conversa.enviando = conversa.enviando.filter((m) => !chegou.has(m.id));
}
function acompanhar() {  // a resposta leva de 20 s a 1 min: olha a cada 4 s, e devagar se demorar
  clearTimeout(conversa.relogio);
  if ($("tela-conversa").hidden || (!esperandoResposta() && !conversa.desfazendo.size)) return;
  conversa.relogio = setTimeout(async () => {
    if (!document.hidden) { await lerConversa().catch(() => {}); desenharConversa(); }
    acompanhar();
  }, Date.now() - conversa.desde < 24e4 ? 4000 : 20000);
}
async function gravarDono(mudar, mensagem) {
  const caminho = `${base()}/controle/conversa-dono.json`, d = await lerJson(caminho) || {};
  mudar(d);
  d.mensagens = (d.mensagens || []).slice(-20); d.desfazer = (d.desfazer || []).slice(-40);
  await gravar([{caminho, conteudo: json(d)}], mensagem);
  estado.conversaDono = d;
}
async function mandar(texto) {
  texto = String(texto || "").trim().slice(0, 600);
  if (!texto) return;
  const m = {id: "m-" + new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "") + "-" + Math.random().toString(36).slice(2, 6),
    texto, quando: new Date().toISOString()};
  conversa.enviando.push(m); conversa.rolar = true;
  $("conversa-texto").value = ""; crescer();
  await enviarMensagem(m);
}
async function enviarMensagem(m) {
  m.falhou = false; conversa.falhou = ""; conversa.desde = Date.now();
  desenharConversa();
  try {
    await gravarDono((d) => { d.mensagens = [...(d.mensagens || []).filter((x) => x.id !== m.id), {id: m.id, texto: m.texto, quando: m.quando}]; },
      "celular: mensagem para o Diretor Carlos");
  } catch (e) {
    m.falhou = true; conversa.falhou = String(e.message || e);
  }
  desenharConversa(); acompanhar();
}
async function chamarDeNovo() {  // a nuvem não respondeu: gravar o arquivo de novo acorda outra rodada
  conversa.desde = Date.now(); desenharConversa();
  await gravarDono((d) => { d.chamar = new Date().toISOString(); }, "celular: chamar o Diretor de novo").catch((e) => aviso(String(e.message || e), true));
  acompanhar();
}
const reenviar = (id) => { const m = conversa.enviando.find((x) => x.id === id); if (m) enviarMensagem(m); };
async function desfazerNaConversa(id) {
  conversa.desfazendo.add(id); conversa.desde = Date.now(); desenharConversa();
  try {
    await gravarDono((d) => { d.desfazer = [...(d.desfazer || []).filter((x) => x !== id), id]; }, "celular: desfazer na conversa com o Diretor");
  } catch (e) { conversa.desfazendo.delete(id); aviso("Não deu para desfazer: " + (e.message || e), true); }
  desenharConversa(); acompanhar();
}
function crescer() {
  const c = $("conversa-texto");
  c.style.height = "auto"; c.style.height = Math.min(c.scrollHeight, 132) + "px";
  $("conversa-enviar").disabled = !c.value.trim();
}

document.addEventListener("DOMContentLoaded", () => {
  $("conversa-voltar").append(icone("esquerda")); $("conversa-rosto").append(icone("carlos")); $("conversa-enviar").append(icone("cima"));
  $("conversa-voltar").addEventListener("click", () => fecharConversa());
  $("conversa-chamar").addEventListener("click", chamarDeNovo);
  $("conversa-form").addEventListener("submit", (e) => { e.preventDefault(); mandar($("conversa-texto").value); });
  $("conversa-texto").addEventListener("input", crescer);
  $("conversa-texto").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && matchMedia("(pointer: fine)").matches) { e.preventDefault(); mandar(e.target.value); }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") fecharConversa(); });
  window.addEventListener("popstate", () => { if (location.hash !== "#conversa") fecharConversa("", true); else if (temCarlos()) abrirConversa(); });
  if (window.visualViewport) for (const ev of ["resize", "scroll"]) window.visualViewport.addEventListener(ev, ajustarAoTeclado);
  crescer();
});
